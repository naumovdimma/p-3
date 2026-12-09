import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/workspace/app-1/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const status = JSON.parse(fs.readFileSync(`/workspace/app-2/backend/runtime/bti-jobs/${process.argv[2]}.status.json`, 'utf8'));
const draft = JSON.parse(JSON.stringify(status.draft));
const scan = await loadImage(new URL('scan.jpg', import.meta.url));
const canvas = createCanvas(scan.width, scan.height);
const context = canvas.getContext('2d');
context.drawImage(scan, 0, 0);
const px = context.getImageData(0, 0, canvas.width, canvas.height).data;
const lum = (x, y) => {
  const xi = Math.round(x), yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= canvas.width || yi >= canvas.height) return 255;
  const o = (yi * canvas.width + xi) * 4;
  return (px[o] * 77 + px[o + 1] * 150 + px[o + 2] * 29) >> 8;
};
const darkNear = (x, y, nx, ny) => {
  for (let k = -2; k <= 2; k++) if (lum(x + nx * k, y + ny * k) <= 205) return true;
  return false;
};
const coverage = (wall) => {
  const dx = wall.to.x - wall.from.x, dy = wall.to.y - wall.from.y;
  const len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, half = wall.thickness / 2;
  let dark = 0;
  for (let i = 0; i <= 80; i++) {
    const t = i / 80, x = wall.from.x + dx * t, y = wall.from.y + dy * t;
    if (darkNear(x + nx * half, y + ny * half, nx, ny) || darkNear(x - nx * half, y - ny * half, nx, ny)) dark++;
  }
  return dark / 81;
};
const candidates = draft.walls.filter((w) => w.id.startsWith('candidate-'));
for (const wall of draft.walls) {
  if (!wall.id.startsWith('added-')) continue;
  const dx = Math.abs(wall.to.x - wall.from.x), dy = Math.abs(wall.to.y - wall.from.y);
  let best = null, bestGap = Infinity;
  for (const c of candidates) {
    const cdx = Math.abs(c.to.x - c.from.x), cdy = Math.abs(c.to.y - c.from.y);
    const horizontal = dy <= 2 && cdy <= 2;
    if (!horizontal && !(dx <= 2 && cdx <= 2)) continue;
    const axis = horizontal ? 'y' : 'x', along = horizontal ? 'x' : 'y';
    const offset = Math.abs(wall.from[axis] - c.from[axis]);
    if (offset > Math.max(8, 0.6 * Math.max(wall.thickness, c.thickness))) continue;
    const start = Math.max(Math.min(wall.from[along], wall.to[along]), Math.min(c.from[along], c.to[along]));
    const end = Math.min(Math.max(wall.from[along], wall.to[along]), Math.max(c.from[along], c.to[along]));
    const gap = start - end;
    if (gap > Math.max(24, 1.2 * c.thickness)) continue;
    if (gap < bestGap) { bestGap = gap; best = [c, axis]; }
  }
  const before = coverage(wall);
  if (!best) { console.log(wall.id, 'no snap', before.toFixed(2)); continue; }
  const [c, axis] = best;
  const original = wall.from[axis];
  wall.thickness = c.thickness;
  wall.from[axis] = c.from[axis];
  wall.to[axis] = c.to[axis];
  console.log(wall.id, 'axis', axis, original, '->', c.from[axis], 'coverage', before.toFixed(2), '->', coverage(wall).toFixed(2));
}
