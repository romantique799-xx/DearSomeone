// Dear Someone — direct 3.3V USB-TTL receipt printer (RCPT58).
// Keep crystal.js, sketch.js, and all other files unchanged.
let printerPort = null;
let printerWriter = null;
let printerReader = null;
let printerReadTask = null;
let printing = false;
let printQueue = [];
let connectingPrinter = false;
const printerDelay = ms => new Promise(resolve => setTimeout(resolve, ms));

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
  const packet = new Uint8Array(w * h / 8);
  for (let i = 0; i < w * h; i++) {
    if (pixels[i * 4] < 160) {
      packet[i >> 3] |= 128 >> (i & 7);
    }
  }
  return packet;
}


async function connectPrinter() {
  if (printerWriter || connectingPrinter) return;
  connectingPrinter = true;
  try {
    const chosen = await navigator.serial.requestPort();
    if (typeof crystalLink !== "undefined" && chosen === crystalLink?.port) {
      throw new Error("Select the USB-TTL printer cable, not the crystal.");
    }
    if (chosen.readable || chosen.writable) throw new Error("This serial port is already open. Select the printer cable.");
    await chosen.open({baudRate:9600, dataBits:8, stopBits:1, parity:"none", flowControl:"none", bufferSize:16384});
    printerPort = chosen;
    printerWriter = chosen.writable.getWriter();
    // Drain unsolicited printer status bytes. No ESP32 K/E acknowledgements exist now.
    if (chosen.readable) {
      const reader = chosen.readable.getReader();
      printerReader = reader;
      printerReadTask = (async () => {
        try { while (!(await reader.read()).done) {} }
        catch (error) { console.warn("Printer status stream closed", error); }
      })();
    }
    await printerDelay(300);
    await printerWriter.write(Uint8Array.of(0x1B, 0x40));
    await printerDelay(150);
    console.log("Direct printer serial port opened (9600 8N1)");
    if (typeof answerInput !== "undefined") answerInput?.elt?.focus();
  } catch (error) {
    console.error("Printer connection failed", error);
    await disconnectPrinter();
  } finally {
    connectingPrinter = false;
  }
  processPrintQueue();
}
async function disconnectPrinter() {
  if (printerReader) {
    await printerReader.cancel().catch(() => {});
    if (printerReadTask) await printerReadTask.catch(() => {});
    printerReader.releaseLock();
  }
  if (printerWriter) printerWriter.releaseLock();
  if (printerPort) await printerPort.close().catch(() => {});
  printerPort = null;
  printerWriter = null;
  printerReader = null;
  printerReadTask = null;
}
function printCrystal() {
  printQueue.push(makePrintImage());
  processPrintQueue();
}
async function sendDirectPrint(bitmap, writer) {
  if (bitmap.length !== 48 * 240) throw new Error("Invalid bitmap size");
  // Original MemoryPrinter.ino GS v 0 command, with the exact 384 x 240 raster.
  await writer.write(Uint8Array.of(0x1D, 0x76, 0x30, 0x00, 48, 0, 240, 0));
  await printerDelay(120);
  // 96 bytes take 100ms on 9600 8N1. Original firmware waited 105ms
  // AFTER UART flush; wait 215ms here because Web Serial write can buffer bytes.
  for (let offset=0; offset<bitmap.length; offset+=96) {
    await writer.write(bitmap.subarray(offset, offset+96));
    await printerDelay(215);
  }
  await printerDelay(1500);
  await writer.write(Uint8Array.of(0x0D,0x0A,0x0D,0x0A));
  await printerDelay(150);
}
async function processPrintQueue() {
  if (printing || connectingPrinter || !printerWriter || !printQueue.length) return;
  printing = true;
  try {
    while (printQueue.length && printerWriter) {
      const bitmap = printQueue.shift();
      try {
        await sendDirectPrint(bitmap, printerWriter);
        console.log("Print data sent (physical printing not independently confirmed)");
      } catch (error) {
        console.error("Direct print interrupted", error);
        // Don't automatically resend a potentially partially printed receipt.
        await disconnectPrinter();
        break;
      }
    }
  } finally { printing = false; }
}
window.addEventListener("keydown", event => {
  if (event.shiftKey && event.code === "KeyP" && !event.repeat) {
    event.preventDefault();
    if (!printerWriter) connectPrinter();
    else printCrystal();
    if (typeof answerInput !== "undefined") answerInput?.elt?.focus();
  }
});
