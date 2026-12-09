import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/workspace/app-1/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const scan = await loadImage(new URL('scan.jpg', import.meta.url));
const canvas = createCanvas(scan.width, scan.height);
const ctx = canvas.getContext('2d');
ctx.drawImage(scan, 0, 0);
const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
function lum(x, y) {
  const xi = Math.round(x), yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= canvas.width || yi >= canvas.height) return 255;
  const o = (yi * canvas.width + xi) * 4;
  return (px[o] * 77 + px[o+1] * 150 + px[o+2] * 29) >> 8;
}
function darkNear(x, y, nx, ny) {
  for (let k = -2; k <= 2; k++) if (lum(x + nx * k, y + ny * k) <= 205) return true;
  return false;
}
function edges(wall) {
  const dx = wall.to.x - wall.from.x, dy = wall.to.y - wall.from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len, half = wall.thickness / 2;
  let dark = 0, total = 0;
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const x = wall.from.x + dx * t, y = wall.from.y + dy * t;
    const a = darkNear(x + nx * half, y + ny * half, nx, ny);
    const b = darkNear(x - nx * half, y - ny * half, nx, ny);
    if (a || b) dark++;
    total++;
  }
  return dark / total;
}
const draft = JSON.parse(fs.readFileSync(new URL('draft.json', import.meta.url), 'utf8'));
const candidates = JSON.parse(fs.readFileSync(new URL('walls.json', import.meta.url), 'utf8'));
const rows = draft.walls.map((w) => ({ id: w.id, e: edges(w), len: Math.round(Math.hypot(w.to.x - w.from.x, w.to.y - w.from.y)), th: w.thickness, openings: w.openings.length }));
const cand = candidates.map((w) => edges(w));
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
console.log(JSON.stringify({
  draft: { n: rows.length, mean: Number(mean(rows.map((r) => r.e)).toFixed(2)), under70: rows.filter((r) => r.e < 0.7).length, under40: rows.filter((r) => r.e < 0.4).length },
  candidates: { n: cand.length, mean: Number(mean(cand).toFixed(2)) },
  worst: rows.sort((a, b) => a.e - b.e).slice(0, 12).map((r) => ({ id: r.id, e: Number(r.e.toFixed(2)), len: r.len, th: r.th })),
  short: rows.filter((r) => r.len < 80).map((r) => ({ id: r.id, e: Number(r.e.toFixed(2)), len: r.len })),
}, null, 2));
