import fs from 'node:fs';
import { makePlanDxf } from './bti-plan.mjs';

const id = process.argv[2];
const status = JSON.parse(fs.readFileSync(`/workspace/app-2/backend/runtime/bti-jobs/${id}.status.json`, 'utf8'));
const draft = status.draft;
const [a, b] = draft.calibration.points;
const scale = draft.calibration.millimeters / Math.hypot(a.x - b.x, a.y - b.y);
const routes = [{
  id: 'route-1',
  points: [
    { x: 471.9930956631314, y: 759.2090902726732 },
    { x: 1119.0048916657915, y: 828.5317827015296 },
    { x: 934.1443785221744, y: 1221.3603731317162 },
  ],
}];
const text = makePlanDxf({ walls: draft.walls, routes }, scale, 2000);
let hash = 2166136261;
for (let i = 0; i < text.length; i++) {
  hash ^= text.charCodeAt(i);
  hash = Math.imul(hash, 16777619) >>> 0;
}
const count = (layer) => (text.match(new RegExp('\\r\\n8\\r\\n' + layer + '\\r\\n', 'g')) || []).length;
const insunits = text.includes('\r\n$INSUNITS\r\n70\r\n4\r\n') ? 4 : text.includes('\r\n$INSUNITS\r\n70\r\n0\r\n') ? 0 : null;
const lines = text.split('\r\n');
const routeStart = text.lastIndexOf('\r\n8\r\nCABLE_ROUTE\r\n');
const routeBody = text.slice(routeStart);
const routeSlice = routeBody.slice(routeBody.indexOf('\r\n10\r\n'), routeBody.indexOf('\r\n0\r\n'));
const routePoints = [...routeSlice.matchAll(/\r\n10\r\n([-0-9.]+)\r\n20\r\n([-0-9.]+)/g)]
  .map((m) => [Number(m[1]), Number(m[2])]);
fs.writeFileSync('.amazi-artifacts/bti/Plan-BTI-Sviblovo.dxf', text);
console.log(JSON.stringify({
  size: text.length, hash, scale: Number(scale.toFixed(6)), insunits,
  walls: count('WALLS'), openings: count('OPENINGS'), routes: count('CABLE_ROUTE'),
  noScale: text.includes('NO SCALE - SET SCALE IN CAD'),
  calibration: draft.calibration, routePoints,
  header: lines.slice(0, 24),
}));
