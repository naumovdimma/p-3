import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/workspace/app-1/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const scan = await loadImage(new URL('scan.jpg', import.meta.url));
const canvas = createCanvas(scan.width, scan.height);
const context = canvas.getContext('2d');
context.drawImage(scan, 0, 0);
const px = context.getImageData(0, 0, canvas.width, canvas.height).data;
function lum(x, y) {
  const xi = Math.round(x), yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= canvas.width || yi >= canvas.height) return 255;
  const o = (yi * canvas.width + xi) * 4;
  return (px[o] * 77 + px[o + 1] * 150 + px[o + 2] * 29) >> 8;
}
function darkNear(x, y, nx, ny) {
  for (let k = -2; k <= 2; k++) if (lum(x + nx * k, y + ny * k) <= 205) return true;
  return false;
}
function edgeAt(wall, t) {
  const dx = wall.to.x - wall.from.x, dy = wall.to.y - wall.from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len, half = wall.thickness / 2;
  const x = wall.from.x + dx * t, y = wall.from.y + dy * t;
  return darkNear(x + nx * half, y + ny * half, nx, ny) || darkNear(x - nx * half, y - ny * half, nx, ny);
}
const draft = JSON.parse(fs.readFileSync(new URL('draft.json', import.meta.url), 'utf8'));
const problems = [];
const missing = [];
let openings = 0, weak = 0;
for (const wall of draft.walls) {
  const len = Math.hypot(wall.to.x - wall.from.x, wall.to.y - wall.from.y);
  for (const o of wall.openings) {
    openings++;
    let white = 0, n = 0;
    for (let i = 1; i < 20; i++) {
      const t = o.start + (o.end - o.start) * i / 20;
      if (!edgeAt(wall, t)) white++;
      n++;
    }
    const outside = [edgeAt(wall, Math.max(0, o.start - 0.02)), edgeAt(wall, Math.min(1, o.end + 0.02))].filter(Boolean).length;
    const score = white / n;
    if (score < 0.8) weak++;
    if (score < 0.8 || outside < 1) problems.push({ id: wall.id, kind: o.kind, score: Number(score.toFixed(2)), outside, px: Math.round((o.end - o.start) * len) });
  }
  if (!wall.openings.length) {
    let run = 0, best = 0, bestStart = 0;
    for (let i = 0; i <= 100; i++) {
      const t = 0.04 + 0.92 * i / 100;
      if (!edgeAt(wall, t)) { run++; if (run > best) { best = run; bestStart = t; } } else run = 0;
    }
    const gapPx = Math.round(best / 100 * 0.92 * len);
    if (best >= 4 && gapPx > 15) missing.push({ id: wall.id, len: Math.round(len), gapPx, at: Number(bestStart.toFixed(2)) });
  }
}
console.log(JSON.stringify({ openings, weak, problems: problems.slice(0, 20), missing: missing.slice(0, 20) }, null, 2));
