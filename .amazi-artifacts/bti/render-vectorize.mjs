import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(process.cwd() + '/package.json');
const { getDocument } = await import(require.resolve('pdfjs-dist/legacy/build/pdf.mjs'));
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { detectPlanWalls } = await import('./bti-vectorize.mjs');
const { wallStrokes } = await import('./bti-plan.mjs');
const output = path.resolve(process.cwd(), '../.amazi-artifacts/bti');

const pdfPath = process.argv[2];
const data = new Uint8Array(fs.readFileSync(pdfPath));
const pdf = await getDocument({
  data,
  isEvalSupported: false,
  useWasm: false,
  enableXfa: false,
  maxImageSize: 64_000_000,
}).promise;
const page = await pdf.getPage(1);
const base = page.getViewport({ scale: 2.5 });
const factor = Math.min(1, 2000 / Math.max(base.width, base.height));
const viewport = page.getViewport({ scale: 2.5 * factor });
const canvas = createCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
const context = canvas.getContext('2d');
context.fillStyle = 'white';
context.fillRect(0, 0, canvas.width, canvas.height);
await page.render({ canvas, canvasContext: context, viewport, background: 'white' }).promise;

const scanJpeg = canvas.toBuffer('image/jpeg', 82);
fs.writeFileSync(path.join(output, 'scan.jpg'), scanJpeg);
const image = await loadImage(scanJpeg);
const pixels = createCanvas(canvas.width, canvas.height);
const pixelContext = pixels.getContext('2d');
pixelContext.drawImage(image, 0, 0);
const imageData = pixelContext.getImageData(0, 0, canvas.width, canvas.height);
const walls = detectPlanWalls(imageData);

const overlay = createCanvas(canvas.width, canvas.height);
const overlayContext = overlay.getContext('2d');
overlayContext.drawImage(image, 0, 0);
overlayContext.lineWidth = 1;
overlayContext.font = '14px sans-serif';
overlayContext.strokeStyle = '#0e749060';
overlayContext.fillStyle = '#0e7490';
for (let x = 200; x < overlay.width; x += 200) {
  overlayContext.beginPath();
  overlayContext.moveTo(x, 0);
  overlayContext.lineTo(x, overlay.height);
  overlayContext.stroke();
  overlayContext.fillText(String(x), x + 3, 18);
}
for (let y = 200; y < overlay.height; y += 200) {
  overlayContext.beginPath();
  overlayContext.moveTo(0, y);
  overlayContext.lineTo(overlay.width, y);
  overlayContext.stroke();
  overlayContext.fillText(String(y), 3, y - 3);
}
for (const wall of walls) {
  for (const stroke of wallStrokes(wall)) {
    const [first, ...rest] = stroke.points;
    overlayContext.beginPath();
    overlayContext.moveTo(first.x, first.y);
    for (const point of rest) overlayContext.lineTo(point.x, point.y);
    if (stroke.closed) overlayContext.closePath();
    overlayContext.strokeStyle = stroke.layer === 'WALLS' ? '#08796e' : '#2563eb';
    overlayContext.lineWidth = 2;
    overlayContext.stroke();
  }
}
overlayContext.font = 'bold 15px sans-serif';
overlayContext.textAlign = 'center';
overlayContext.textBaseline = 'middle';
walls.forEach(({ from, to }, index) => {
  const x = (from.x + to.x) / 2;
  const y = (from.y + to.y) / 2;
  const label = String(index + 1);
  const width = overlayContext.measureText(label).width + 4;
  overlayContext.fillStyle = '#ffffffe0';
  overlayContext.fillRect(x - width / 2, y - 9, width, 18);
  overlayContext.fillStyle = '#9d174d';
  overlayContext.fillText(label, x, y);
});
const overlayJpeg = overlay.toBuffer('image/jpeg', 82);
fs.writeFileSync(path.join(output, 'overlay.jpg'), overlayJpeg);

function dataUrl(buffer) {
  for (const quality of [0.83, 0.66, 0.48, 0.32, 0.18, 0.08]) {
    const candidate = buffer === scanJpeg ? canvas.toBuffer('image/jpeg', quality) : overlay.toBuffer('image/jpeg', quality);
    const url = 'data:image/jpeg;base64,' + candidate.toString('base64');
    if (url.length <= 410000) return { url, quality, bytes: candidate.length };
  }
  throw new Error('JPEG is too large');
}

const scan = dataUrl(scanJpeg);
const overlayData = dataUrl(overlayJpeg);
const body = {
  width: canvas.width,
  height: canvas.height,
  scan: scan.url,
  overlay: overlayData.url,
  walls: walls.map(({ from, to, thickness, openings }) => ({ from, to, thickness, openings })),
};
fs.writeFileSync(path.join(output, 'request-body.json'), JSON.stringify(body));
fs.writeFileSync(path.join(output, 'walls.json'), JSON.stringify(walls, null, 2));
console.log(JSON.stringify({
  pages: pdf.numPages,
  width: canvas.width,
  height: canvas.height,
  walls: walls.length,
  scan: { bytes: scan.bytes, quality: scan.quality },
  overlay: { bytes: overlayData.bytes, quality: overlayData.quality },
  bodyBytes: fs.statSync(path.join(output, 'request-body.json')).size,
}));
