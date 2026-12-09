import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/workspace/app-1/package.json');
const { getDocument } = await import(require.resolve('pdfjs-dist/legacy/build/pdf.mjs'));
const { createCanvas } = require('@napi-rs/canvas');
const { detectPlanWalls } = await import('./bti-vectorize.mjs');
const data = new Uint8Array(fs.readFileSync(process.argv[2]));
const pdf = await getDocument({ data, isEvalSupported: false, useWasm: false, enableXfa: false, maxImageSize: 64000000 }).promise;
const page = await pdf.getPage(1);
const base = page.getViewport({ scale: 2.5 });
const factor = Math.min(1, 2000 / Math.max(base.width, base.height));
const viewport = page.getViewport({ scale: 2.5 * factor });
const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
const context = canvas.getContext('2d');
context.fillStyle = 'white';
context.fillRect(0, 0, canvas.width, canvas.height);
await page.render({ canvas, canvasContext: context, viewport, background: 'white' }).promise;
const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
const walls = detectPlanWalls(imageData);
function lumAt(x, y) {
  const px = Math.round(x), py = Math.round(y);
  if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return 255;
  const o = (py * canvas.width + px) * 4;
  return (imageData.data[o] * 77 + imageData.data[o+1] * 150 + imageData.data[o+2] * 29) >> 8;
}
function cov(w) {
  const dx = w.to.x - w.from.x, dy = w.to.y - w.from.y, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  let dark = 0, total = 0;
  for (const f of [-0.4, 0, 0.4]) for (let i = 0; i <= 50; i++) {
    const t = 0.1 + 0.8 * i / 50;
    if (lumAt(w.from.x + dx * t + nx * w.thickness * f, w.from.y + dy * t + ny * w.thickness * f) <= 205) dark++;
    total++;
  }
  return dark / total;
}
const covs = walls.map(cov).sort((a, b) => a - b);
console.log(JSON.stringify({
  size: [canvas.width, canvas.height], walls: walls.length,
  mean: covs.reduce((s, c) => s + c, 0) / covs.length,
  min: covs[0], p10: covs[Math.floor(covs.length * 0.1)], median: covs[Math.floor(covs.length / 2)], max: covs[covs.length - 1],
  bad: walls.map((w, i) => ({ id: w.id, c: Number(covs[i]?.toFixed?.(2)) })).slice(0, 0),
}));
const low = walls.map((w) => ({ id: w.id, from: w.from, to: w.to, thickness: w.thickness, c: Number(cov(w).toFixed(2)) })).filter((w) => w.c < 0.3);
console.log('low', JSON.stringify(low.slice(0, 12)));
fs.writeFileSync('.amazi-artifacts/bti/selfcheck-scan.jpg', canvas.toBuffer('image/jpeg', 82));
