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
  if (code === '0') { if (cur) entities.push(cur); cur = { type: val, layer: null, pts: [] }; }
  else if (!cur) continue;
  else if (code === '8') cur.layer = val;
  else if (code === '10') cur.pts.push([Number(val), null]);
  else if (code === '20' && cur.pts.length) cur.pts[cur.pts.length - 1][1] = Number(val);
}
if (cur) entities.push(cur);
const image = await loadImage(path.join(root, 'scan.jpg'));
const canvas = createCanvas(image.width, image.height);
const ctx = canvas.getContext('2d');
ctx.drawImage(image, 0, 0);
const toPx = ([x, y]) => [x / scale, image.height - y / scale];
const walls = entities.filter((e) => e.layer === 'WALLS' && e.pts.length > 1).map((e) => e.pts.map(toPx));
const suspects = walls.filter((poly) => Math.max(...poly.map((p) => p[0])) > 1150 || Math.min(...poly.map((p) => p[0])) < 300 || Math.max(...poly.map((p) => p[1])) > 1400);
ctx.strokeStyle = 'rgba(120,0,200,0.9)';
ctx.lineWidth = 3;
ctx.fillStyle = 'rgba(120,0,200,0.35)';
for (const poly of suspects) { ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); ctx.stroke(); }
ctx.fillStyle = 'rgba(120,0,200,1)';
ctx.font = '20px sans-serif';
for (const poly of suspects) { const [x, y] = poly[0]; ctx.fillText('X', x - 6, y - 8); }
fs.writeFileSync(path.join(root, 'suspect-overlay.png'), canvas.toBuffer('image/png'));
console.log(JSON.stringify({ suspects: suspects.length, bboxes: suspects.map((p) => [Math.round(Math.min(...p.map((q) => q[0]))), Math.round(Math.min(...p.map((q) => q[1]))), Math.round(Math.max(...p.map((q) => q[0]))), Math.round(Math.max(...p.map((q) => q[1])))]) }));
