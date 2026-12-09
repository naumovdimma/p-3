import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(process.cwd() + '/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const root = path.resolve(process.cwd(), '../.amazi-artifacts/bti');
const status = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), '../app-2/backend/runtime/bti-jobs/956d8e5735c7bf8f43f47978ddcca2f6.status.json'), 'utf8'));
const [a, b] = status.draft.calibration.points;
const scale = status.draft.calibration.millimeters / Math.hypot(a.x - b.x, a.y - b.y);
const text = fs.readFileSync(path.join(root, 'ui-download.dxf'), 'latin1');
const lines = text.split(/\r?\n/);
const entities = [];
let cur = null;
for (let i = 0; i + 1 < lines.length; i += 2) {
  const code = lines[i].trim();
  const val = lines[i + 1] !== undefined ? lines[i + 1].trim() : '';
  if (code === '0') {
    if (cur) entities.push(cur);
    cur = { type: val, layer: null, pts: [] };
  } else if (!cur) {
    continue;
  } else if (code === '8') {
    cur.layer = val;
  } else if (code === '10') {
    cur.pts.push([Number(val), null]);
  } else if (code === '20' && cur.pts.length) {
    cur.pts[cur.pts.length - 1][1] = Number(val);
  }
}
if (cur) entities.push(cur);
const image = await loadImage(path.join(root, 'scan.jpg'));
const canvas = createCanvas(image.width, image.height);
const ctx = canvas.getContext('2d');
ctx.drawImage(image, 0, 0);
const toPx = ([x, y]) => [x / scale, image.height - y / scale];
const group = (layer) => entities.filter((e) => e.layer === layer && e.pts.length > 1).map((e) => e.pts.map(toPx));
const walls = group('WALLS');
const openings = group('OPENINGS');
const routes = group('CABLE_ROUTE');
ctx.fillStyle = 'rgba(220,38,38,0.30)';
ctx.strokeStyle = 'rgba(185,28,28,0.95)';
ctx.lineWidth = 1.5;
for (const poly of walls) {
  ctx.beginPath();
  poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
ctx.fillStyle = 'rgba(22,163,74,0.55)';
ctx.strokeStyle = 'rgba(21,128,61,1)';
for (const poly of openings) {
  ctx.beginPath();
  poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
ctx.strokeStyle = 'rgba(37,99,235,0.95)';
ctx.lineWidth = 4;
ctx.lineJoin = 'round';
for (const poly of routes) {
  ctx.beginPath();
  poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}
ctx.fillStyle = 'rgba(37,99,235,1)';
for (const poly of routes) for (const [x, y] of poly) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
fs.writeFileSync(path.join(root, 'final-overlay.jpg'), canvas.toBuffer('image/jpeg', 82));
console.log(JSON.stringify({ scale: Number(scale.toFixed(6)), walls: walls.length, openings: openings.length, routes: routes.length, routePoints: routes[0] }));
