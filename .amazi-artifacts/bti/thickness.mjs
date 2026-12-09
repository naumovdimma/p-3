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
function profile(wall, t) {
  const dx = wall.to.x - wall.from.x, dy = wall.to.y - wall.from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const x = wall.from.x + dx * t, y = wall.from.y + dy * t;
  let dark = 0;
  for (let o = -wall.thickness / 2; o <= wall.thickness / 2; o += 1) if (lum(x + nx * o, y + ny * o) <= 205) dark++;
  return dark / (wall.thickness + 1);
}
const draft = JSON.parse(fs.readFileSync(new URL('draft.json', import.meta.url), 'utf8'));
const rows = [];
for (const wall of draft.walls) {
  const len = Math.hypot(wall.to.x - wall.from.x, wall.to.y - wall.from.y);
  const inside = [], outside = [];
  for (let i = 1; i < 60; i++) {
    const t = i / 60;
    const value = profile(wall, t);
    const opening = wall.openings.some((o) => t >= o.start && t <= o.end);
    (opening ? inside : outside).push(value);
  }
  const avg = (a) => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
  rows.push({ id: wall.id, len: Math.round(len), th: wall.thickness, openingFill: avg(inside), wallFill: avg(outside), openings: wall.openings.length });
}
const withOpen = rows.filter((r) => r.openings);
const suspect = withOpen.filter((r) => r.openingFill !== null && r.wallFill !== null && r.openingFill > r.wallFill - 0.2);
console.log(JSON.stringify({
  walls: rows.length,
  withOpenings: withOpen.length,
  meanWallFill: Number((rows.reduce((s, r) => s + (r.wallFill ?? 0), 0) / rows.filter((r) => r.wallFill !== null).length).toFixed(2)),
  meanOpeningFill: Number((withOpen.reduce((s, r) => s + r.openingFill, 0) / withOpen.length).toFixed(2)),
  suspect: suspect.map((r) => ({ id: r.id, wallFill: Number(r.wallFill.toFixed(2)), openingFill: Number(r.openingFill.toFixed(2)), len: r.len })),
}, null, 2));
