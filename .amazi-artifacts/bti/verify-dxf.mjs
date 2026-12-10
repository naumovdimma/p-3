import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const root = path.resolve(process.cwd(), '../.amazi-artifacts/bti');
const text = fs.readFileSync(path.join(root, 'Plan-BTI-Sviblovo.dxf'), 'latin1');
const lines = text.split(/\r?\n/);
const entities = [];
let current = null;
for (let i = 0; i < lines.length - 1; i += 2) {
  const code = lines[i].trim(), value = lines[i + 1].trim();
  if (code === '0') { if (current) entities.push(current); current = { type: value, layer: null, points: [] }; }
  else if (current && code === '8') current.layer = value;
  else if (current && code === '10') current.points.push([Number(value), null]);
  else if (current && code === '20' && current.points.length) current.points[current.points.length - 1][1] = Number(value);
}
if (current) entities.push(current);
const plan = entities.filter((e) => e.layer === 'PLAN' && e.type === 'LWPOLYLINE');
const route = entities.find((e) => e.layer === 'CABLE_ROUTE');
const xs = plan.flatMap((e) => e.points.map((p) => p[0]));
const ys = plan.flatMap((e) => e.points.map((p) => p[1]));
const scale = 8980 / 315;
const image = await loadImage(path.join(root, 'scan.jpg'));
const canvas = createCanvas(image.width, image.height);
const context = canvas.getContext('2d');
context.drawImage(image, 0, 0);
context.strokeStyle = 'rgba(220,38,38,0.85)';
context.lineWidth = 0.6;
for (const entity of plan) {
  context.beginPath();
  entity.points.forEach(([x, y], index) => {
    const px = x / scale, py = canvas.height - y / scale;
    if (index) context.lineTo(px, py); else context.moveTo(px, py);
  });
  context.closePath();
  context.stroke();
}
context.strokeStyle = 'rgba(37,99,235,0.95)';
context.lineWidth = 4;
context.beginPath();
route.points.forEach(([x, y], index) => {
  const px = x / scale, py = canvas.height - y / scale;
  if (index) context.lineTo(px, py); else context.moveTo(px, py);
});
context.stroke();
fs.writeFileSync(path.join(root, 'dxf-render.jpg'), canvas.toBuffer('image/jpeg', 85));
console.log(JSON.stringify({
  size: text.length,
  polylines: plan.length,
  vertices: xs.length,
  bboxMm: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((n) => Math.round(n)),
  sizeM: [((Math.max(...xs) - Math.min(...xs)) / 1000).toFixed(2), ((Math.max(...ys) - Math.min(...ys)) / 1000).toFixed(2)],
  unitsMm: text.includes('$INSUNITS\r\n70\r\n4'),
  noScale: text.includes('NO SCALE'),
  routePoints: route.points,
  layers: [...new Set(entities.filter((e) => e.layer).map((e) => e.layer))],
}));
