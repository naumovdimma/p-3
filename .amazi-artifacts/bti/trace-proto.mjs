import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const root = path.resolve(process.cwd(), '../.amazi-artifacts/bti');
const image = await loadImage(path.join(root, 'scan.jpg'));
const canvas = createCanvas(image.width, image.height);
const ctx = canvas.getContext('2d');
ctx.drawImage(image, 0, 0);
const { data, width, height } = ctx.getImageData(0, 0, image.width, image.height);
const threshold = Number(process.argv[2] ?? 165);
const gray = new Uint8Array(width * height);
for (let i = 0, p = 0; i < data.length; i += 4, p++) gray[p] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
const dark = (x, y) => x >= 0 && y >= 0 && x < width && y < height && gray[y * width + x] < threshold;
const lerp = (v1, v2) => { const t = (threshold - v1) / (v2 - v1 || 1); return Math.max(0, Math.min(1, t)); };
const segs = [];
const push = (ax, ay, bx, by) => segs.push([ax, ay, bx, by]);
for (let y = 0; y < height - 1; y++) {
  for (let x = 0; x < width - 1; x++) {
    const a = dark(x, y), b = dark(x + 1, y), c = dark(x + 1, y + 1), d = dark(x, y + 1);
    const index = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (index === 0 || index === 15) continue;
    const T = () => [x + lerp(gray[y * width + x], gray[y * width + x + 1]), y];
    const R = () => [x + 1, y + lerp(gray[y * width + x + 1], gray[(y + 1) * width + x + 1])];
    const B = () => [x + lerp(gray[(y + 1) * width + x], gray[(y + 1) * width + x + 1]), y + 1];
    const L = () => [x, y + lerp(gray[y * width + x], gray[(y + 1) * width + x])];
    const edge = (e) => (e === 'T' ? T() : e === 'R' ? R() : e === 'B' ? B() : L());
    const add = (e1, e2) => { const p = edge(e1), q = edge(e2); push(p[0], p[1], q[0], q[1]); };
    switch (index) {
      case 1: add('L', 'T'); break;
      case 2: add('T', 'R'); break;
      case 3: add('L', 'R'); break;
      case 4: add('R', 'B'); break;
      case 6: add('T', 'B'); break;
      case 7: add('L', 'B'); break;
      case 8: add('B', 'L'); break;
      case 9: add('T', 'B'); break;
      case 12: add('R', 'L'); break;
      case 13: add('T', 'R'); break;
      case 14: add('L', 'T'); break;
      case 5: {
        const center = gray[y * width + x] + gray[y * width + x + 1] + gray[(y + 1) * width + x] + gray[(y + 1) * width + x + 1];
        if (center / 4 < threshold) { add('L', 'T'); add('R', 'B'); } else { add('L', 'B'); add('T', 'R'); }
        break;
      }
      case 10: {
        const center = gray[y * width + x] + gray[y * width + x + 1] + gray[(y + 1) * width + x] + gray[(y + 1) * width + x + 1];
        if (center / 4 < threshold) { add('T', 'R'); add('B', 'L'); } else { add('T', 'B'); add('R', 'L'); }
        break;
      }
      case 11: add('R', 'B'); break;
      case 15: break;
    }
  }
}
const key = (x, y) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
const map = new Map();
segs.forEach((s, i) => {
  for (const end of [0, 1]) {
    const k = key(end ? s[2] : s[0], end ? s[3] : s[1]);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(i);
  }
});
const used = new Uint8Array(segs.length);
const paths = [];
for (let i = 0; i < segs.length; i++) {
  if (used[i]) continue;
  used[i] = 1;
  const pts = [[segs[i][0], segs[i][1]], [segs[i][2], segs[i][3]]];
  let currentKey = key(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  let closed = false;
  for (let guard = 0; guard < 1_000_000; guard++) {
    const candidates = map.get(currentKey) || [];
    let next = -1;
    for (const index of candidates) if (!used[index]) { next = index; break; }
    if (next < 0) break;
    used[next] = 1;
    const s = segs[next];
    const ends = [[s[0], s[1]], [s[2], s[3]]];
    const last = pts[pts.length - 1];
    let nextPoint;
    if (Math.hypot(ends[0][0] - last[0], ends[0][1] - last[1]) < Math.hypot(ends[1][0] - last[0], ends[1][1] - last[1])) nextPoint = ends[1];
    else nextPoint = ends[0];
    pts.push(nextPoint);
    currentKey = key(nextPoint[0], nextPoint[1]);
    if (Math.hypot(nextPoint[0] - pts[0][0], nextPoint[1] - pts[0][1]) < 0.01) { closed = true; break; }
  }
  if (closed && pts.length > 3) paths.push(pts.slice(0, -1));
}
function rdp(points, epsilon) {
  if (points.length < 3) return points;
  const [first] = points;
  const last = points[points.length - 1];
  const dx = last[0] - first[0], dy = last[1] - first[1];
  const norm = Math.hypot(dx, dy) || 1;
  let index = -1, max = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = Math.abs(dy * points[i][0] - dx * points[i][1] + last[0] * first[1] - last[1] * first[0]) / norm;
    if (d > max) { max = d; index = i; }
  }
  if (max <= epsilon) return [first, last];
  const left = rdp(points.slice(0, index + 1), epsilon);
  const right = rdp(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; };
const epsilon = Number(process.argv[3] ?? 0.45);
const simplified = paths.map((p) => rdp([...p, p[0]], epsilon).slice(0, -1)).filter((p) => p.length > 2 && area(p) >= 1.5);
const vertices = simplified.reduce((n, p) => n + p.length, 0);
const render = createCanvas(width, height);
const rctx = render.getContext('2d');
rctx.drawImage(image, 0, 0);
rctx.strokeStyle = 'rgba(220,38,38,0.9)';
rctx.lineWidth = 0.7;
for (const p of simplified) { rctx.beginPath(); p.forEach(([x, y], i) => (i ? rctx.lineTo(x, y) : rctx.moveTo(x, y))); rctx.closePath(); rctx.stroke(); }
fs.writeFileSync(path.join(root, 'trace-proto.png'), render.toBuffer('image/png'));
fs.writeFileSync(path.join(root, 'trace-proto.json'), JSON.stringify({ threshold, epsilon, paths: simplified.length, vertices, segs: segs.length }));
console.log(JSON.stringify({ threshold, epsilon, paths: simplified.length, vertices, segs: segs.length, largest: Math.max(...simplified.map((p) => p.length)) }));
