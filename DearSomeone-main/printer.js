let printerPort = null;
let printerWriter = null;
let printerReader = null;
let printing = false;
let printQueue = [];
let connectingPrinter = false;

function makePrintImage() {
  const w = 384;
  const h = 240;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  // Same L-system and square lattice as the physical crystal.
  drawCrystalMosaic(ctx, w, h, "black", CRYSTAL_FLIP_Y);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const packet = new Uint8Array(1 + w * h / 8);
  packet[0] = 112;
  for (let i = 0; i < w * h; i++) {
    if (pixels[i * 4] < 160) {
      packet[1 + (i >> 3)] |= 128 >> (i & 7);
    }
  }
  return packet;
}

async function connectPrinter() {
  if (printerWriter || connectingPrinter) return;
  connectingPrinter = true;
  try {
    printerPort = await navigator.serial.requestPort();
    if (typeof crystalLink !== "undefined" && printerPort === crystalLink?.port) {
      throw new Error("Select the printer ESP32.");
    }
    await printerPort.open({baudRate:115200, bufferSize:16384});
    printerWriter = printerPort.writable.getWriter();
    printerReader = printerPort.readable.getReader();
    await new Promise(r => setTimeout(r, 2000));
    console.log("Printer connected");
    answerInput.elt.focus();
  } catch (error) {
    console.error(error);
    await disconnectPrinter();
  } finally {
    connectingPrinter = false;
  }
  processPrintQueue();
}
async function disconnectPrinter() {
  if (printerReader) {
    await printerReader.cancel().catch(() => {});
    printerReader.releaseLock();
  }
  if (printerWriter) printerWriter.releaseLock();
  if (printerPort) await printerPort.close().catch(() => {});
  printerPort = null;
  printerWriter = null;
  printerReader = null;
}
function printCrystal() {
  printQueue.push(makePrintImage());
  processPrintQueue();
}
async function processPrintQueue() {
  if (printing || connectingPrinter || !printerWriter || printQueue.length === 0) return;
  printing = true;
  while (printQueue.length > 0 && printerWriter) {
    let timer;
    try {
      await printerWriter.write(printQueue[0]);
      timer = setTimeout(() => {printerReader?.cancel().catch(() => {});}, 45000);
      let confirmed = false;
      while (!confirmed) {
        const result = await printerReader.read();
        if (result.done) throw new Error("Printer response timeout");
        if (result.value.includes(69)) throw new Error("Incomplete image");
        if (result.value.includes(75)) confirmed = true;
      }
      printQueue.shift();
      console.log("Printing completed");
    } catch (error) {
      console.error(error);
      // Avoid printing the same image twice
      printQueue.shift();
      await disconnectPrinter();
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  printing = false;
}
window.addEventListener("keydown", event => {
  if (event.shiftKey && event.code === "KeyP" && !event.repeat) {
    event.preventDefault();
    if (!printerWriter) connectPrinter();
    else printCrystal();
    answerInput.elt.focus();
  }
});
