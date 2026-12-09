import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/workspace/app-1/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const scan = await loadImage(new URL('scan.jpg', import.meta.url));
const canvas = createCanvas(scan.width, scan.height);
const ctx = canvas.getContext('2d');
ctx.drawImage(scan, 0, 0);
const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
const draft = JSON.parse(fs.readFileSync(new URL('draft.json', import.meta.url), 'utf8'));
function lum(x, y) {
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return 255;
  const o = (Math.round(y) * canvas.width + Math.round(x)) * 4;
  return (px[o] * 77 + px[o+1] * 150 + px[o+2] * 29) >> 8;
}
function coverage(w, dx, dy) {
  const x1 = w.from.x + dx, y1 = w.from.y + dy, x2 = w.to.x + dx, y2 = w.to.y + dy;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
  let dark = 0, total = 0;
  for (const f of [-0.4, 0, 0.4]) {
    for (let i = 0; i <= 60; i++) {
      const t = 0.1 + 0.8 * i / 60;
      if (lum(x1 + (x2 - x1) * t + nx * w.thickness * f, y1 + (y2 - y1) * t + ny * w.thickness * f) < 180) dark++;
      total++;
    }
  }
  return dark / total;
}
let ink = 0;
for (let i = 0; i < px.length; i += 4) if ((px[i] * 77 + px[i+1] * 150 + px[i+2] * 29) >> 8 < 180) ink++;
console.log('ink share', (ink / (canvas.width * canvas.height)).toFixed(3));
const sample = draft.walls.filter((w) => w.id === 'candidate-27' || w.id === 'candidate-75' || w.id === 'candidate-9' || w.id === 'added-0' || w.id === 'added-6');
for (const w of sample) {
  let best = { c: -1 };
  for (let dy = -80; dy <= 80; dy += 4) for (let dx = -80; dx <= 80; dx += 4) {
    const c = coverage(w, dx, dy);
    if (c > best.c) best = { c, dx, dy };
  }
  console.log(w.id, 'zero-shift', coverage(w, 0, 0).toFixed(2), 'best', best.c.toFixed(2), 'at', best.dx, best.dy);
}
