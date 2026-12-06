// USB transport: existing AI-assisted V3 protocol, kept compatible with ESP32 firmware.
// Web Serial read loop adapted from MDN Web Serial API examples (CC0 code samples):
// https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API
// Background reference: https://itp.nyu.edu/physcomp/labs/labs-serial-communication/lab-webserial-output-from-p5-js/
let crystalButton;
let crystalLink = null, crystalLastPort = null;
let crystalBusy = false, crystalReady = false, crystalConnecting = false;
let crystalLastFrame = -Infinity;
let crystalActiveUntil = 0, crystalNeedsFrame = true, crystalFinalFrame = false;
let crystalRecoveryCount = 0;
const crystalDelay = ms => new Promise(resolve => setTimeout(resolve, ms));

function initSerial() {
  crystalButton = createButton('Connect Crystal');
  crystalButton.style('position','fixed');
  crystalButton.style('right','20px');
  crystalButton.style('bottom','20px');
  crystalButton.style('z-index','100');
  crystalButton.style('background','#000');
  crystalButton.style('color','#fff');
  crystalButton.style('border','1px solid #777');
  crystalButton.style('padding','10px');
  crystalButton.mousePressed(connectCrystal);
  // First connection is visible. Hide on ACK; Shift+M outside the input toggles it.
  window.addEventListener('keydown', event => {
    if (event.shiftKey && event.code === 'KeyM' &&
        !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      event.preventDefault();
      if (crystalButton.elt.style.display === 'none') crystalButton.show();
      else crystalButton.hide();
    }
  });
  if (!navigator.serial) crystalButton.html('Use Chrome on localhost');
  else navigator.serial.addEventListener('disconnect', event => {
    const link = crystalLink;
    if (link && event.target === link.port && !crystalBusy && !crystalConnecting) {
      crystalReady = false;
      crystalConnecting = true;
      closeCrystalPort(link).finally(() => {
        crystalLastPort = null;
        crystalConnecting = false;
        crystalButton.html('Reconnect Crystal');
        crystalButton.show();
      });
    }
  });
}

function requestCrystalGrowth() {
  crystalActiveUntil = performance.now() + 6000;
  crystalFinalFrame = true;
  crystalNeedsFrame = true;
}

function sendCrystalIfNeeded() {
  if (!crystalReady || crystalBusy || millis()-crystalLastFrame<180) return;
  const active = performance.now() <= crystalActiveUntil;
  if (!active && !crystalNeedsFrame && !crystalFinalFrame) return;
  if (!active) crystalFinalFrame = false;
  crystalNeedsFrame = false;
  crystalLastFrame=millis();
  sendCrystalFrame();
}

async function openCrystalPort(port) {
  const link = {port, reader:null, writer:null, cancelled:false, opened:false};
  try {
    await port.open({baudRate:921600,bufferSize:16384});
    link.opened = true;
    link.writer=port.writable.getWriter();
    link.reader=port.readable.getReader();
    crystalLink=link;
    crystalButton.html('Waiting for crystal...');
    // Allow the firmware's incomplete-frame timeout (2 s) to clear.
    await crystalDelay(2300);
    crystalNeedsFrame=true;
    crystalReady=true;
  } catch(e) {
    await closeCrystalPort(link);
    throw e;
  }
}

async function closeCrystalPort(link) {
  if (!link) return;
  link.cancelled=true;
  if (crystalLink===link) crystalLink=null;
  await Promise.allSettled([
    link.reader ? link.reader.cancel() : Promise.resolve(),
    link.writer ? link.writer.abort() : Promise.resolve()
  ]);
  if (link.reader) { try {link.reader.releaseLock();} catch(_) {} }
  if (link.writer) { try {link.writer.releaseLock();} catch(_) {} }
  if (link.opened) { try {await link.port.close();} catch(_) {} }
}

async function connectCrystal() {
  if (crystalConnecting || crystalReady || crystalBusy) return;
  if (!navigator.serial) { crystalButton.html('Use Chrome on localhost'); return; }
  crystalConnecting=true;
  crystalRecoveryCount=0;
  try {
    // Reuse the previously granted port if possible, otherwise show picker.
    let port = crystalLastPort;
    if (!port || !((await navigator.serial.getPorts()).includes(port))) {
      port=await navigator.serial.requestPort();
    }
    crystalLastPort=port;
    await openCrystalPort(port);
  } catch(e) {
    console.error(e);
    crystalLastPort=null;
    crystalButton.html('Connect Crystal (retry)');
  } finally {crystalConnecting=false;}
}

async function recoverCrystal(link) {
  crystalReady=false;
  crystalConnecting=true;
  crystalButton.html('Reconnecting crystal...');
  try {
    await closeCrystalPort(link);
    // Limit consecutive failed recovery attempts; never reload the artwork.
    if (++crystalRecoveryCount > 2) throw new Error('Repeated serial failure');
    await crystalDelay(500);
    await openCrystalPort(link.port);
  } catch(e) {
    console.warn(e);
    crystalLastPort=null;
    crystalButton.html('Reconnect Crystal');
    crystalButton.show();
  } finally {crystalConnecting=false;}
}

async function waitCrystalAck(link) {
  // MDN's stream read loop, adapted to stop at the firmware ACK byte (6).
  while (!link.cancelled && link.port.readable) {
    const { value, done } = await link.reader.read();
    if (done) break;
    if (value && value.includes(6)) return;
  }
  throw new Error('Serial cancelled');
}

async function sendCrystalFrame() {
  const link=crystalLink;
  if (!link || link.cancelled) return;
  crystalBusy=true;
  let timer;
  try {
    const packet=makeCrystalPacket();
    const transfer=(async()=>{
      // Slow down the USB bursts to leave room in the ESP32 RX buffer.
      for (let i=0;i<packet.length;i+=128) {
        if (link.cancelled) throw new Error('Serial cancelled');
        await link.writer.write(packet.subarray(i,i+128));
        await crystalDelay(4);
      }
      await waitCrystalAck(link);
    })();
    await Promise.race([transfer,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error('No ACK from ESP32')),6000);
    })]);
    crystalRecoveryCount=0;
    if (crystalButton.html() !== 'Crystal Connected') {
      crystalButton.html('Crystal Connected');
      crystalButton.hide();
    }
  } catch(e) {
    console.warn(e);
    await recoverCrystal(link);
  } finally {clearTimeout(timer); crystalBusy=false;}
}
