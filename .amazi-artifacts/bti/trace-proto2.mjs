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
const tAt = (a, b) => Math.max(0, Math.min(1, (threshold - a) / (b - a || 1)));
const coords = new Map();
const edge = (kind, x, y) => {
  const key = `${kind}:${x}:${y}`;
  if (!coords.has(key)) {
    if (kind === 'h') coords.set(key, [x + tAt(gray[y * width + x], gray[y * width + x + 1]), y]);
    else coords.set(key, [x, y + tAt(gray[y * width + x], gray[(y + 1) * width + x])]);
  }
  return key;
};
const E = (x, y, which) => which === 'T' ? edge('h', x, y) : which === 'B' ? edge('h', x, y + 1) : which === 'L' ? edge('v', x, y) : edge('v', x + 1, y);
const segs = [];
const push = (k1, k2) => segs.push([k1, k2]);
for (let y = 0; y < height - 1; y++) {
  for (let x = 0; x < width - 1; x++) {
    const a = dark(x, y), b = dark(x + 1, y), c = dark(x + 1, y + 1), d = dark(x, y + 1);
    const index = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (!index || index === 15) continue;
    const T = () => E(x, y, 'T'), R = () => E(x, y, 'R'), B = () => E(x, y, 'B'), L = () => E(x, y, 'L');
    switch (index) {
      case 1: push(L(), T()); break;
      case 2: push(T(), R()); break;
      case 3: push(L(), R()); break;
      case 4: push(R(), B()); break;
      case 5: { const center = (gray[y * width + x] + gray[y * width + x + 1] + gray[(y + 1) * width + x] + gray[(y + 1) * width + x + 1]) / 4; if (center < threshold) { push(L(), T()); push(R(), B()); } else { push(L(), B()); push(T(), R()); } break; }
      case 6: push(T(), B()); break;
      case 7: push(L(), B()); break;
      case 8: push(B(), L()); break;
      case 9: push(T(), B()); break;
      case 10: { const center = (gray[y * width + x] + gray[y * width + x + 1] + gray[(y + 1) * width + x] + gray[(y + 1) * width + x + 1]) / 4; if (center < threshold) { push(T(), R()); push(B(), L()); } else { push(T(), B()); push(R(), L()); } break; }
      case 11: push(R(), B()); break;
      case 12: push(R(), L()); break;
      case 13: push(T(), R()); break;
      case 14: push(L(), T()); break;
    }
  }
}
const map = new Map();
segs.forEach((s, i) => { for (const k of s) { if (!map.has(k)) map.set(k, []); map.get(k).push(i); } });
const used = new Uint8Array(segs.length);
const paths = []; let open = 0;
for (let i = 0; i < segs.length; i++) {
  if (used[i]) continue;
  used[i] = 1;
  const keys = [segs[i][0], segs[i][1]];
  let closed = false;
  for (let guard = 0; guard < 2_000_000; guard++) {
    const current = keys[keys.length - 1];
    if (current === keys[0] && keys.length > 2) { closed = true; break; }
    const candidates = map.get(current) || [];
    let next = -1;
    for (const index of candidates) if (!used[index]) { next = index; break; }
    if (next < 0) break;
    used[next] = 1;
    const s = segs[next];
    keys.push(s[0] === current ? s[1] : s[0]);
  }
  if (closed) paths.push(keys.slice(0, -1)); else open++;
}
function rdp(points, epsilon) {
  if (points.length < 3) return points;
  const first = points[0], last = points[points.length - 1];
  const dx = last[0] - first[0], dy = last[1] - first[1];
  const norm = Math.hypot(dx, dy) || 1;
  let index = -1, max = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const dist = Math.abs(dy * points[i][0] - dx * points[i][1] + last[0] * first[1] - last[1] * first[0]) / norm;
    if (dist > max) { max = dist; index = i; }
  }
  if (max <= epsilon) return [first, last];
  const left = rdp(points.slice(0, index + 1), epsilon);
  const right = rdp(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}
const area = (pts) => { let sum = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; sum += x1 * y2 - x2 * y1; } return Math.abs(sum) / 2; };
const epsilon = Number(process.argv[3] ?? 0.45);
const polys = paths.map((keys) => keys.map((k) => coords.get(k)));
const simplified = polys.map((p) => rdp(p, epsilon)).filter((p) => p.length > 2 && area(p) >= 1.5);
const vertices = simplified.reduce((n, p) => n + p.length, 0);
const render = createCanvas(width, height);
const rctx = render.getContext('2d');
rctx.drawImage(image, 0, 0);
rctx.strokeStyle = 'rgba(220,38,38,0.9)';
rctx.lineWidth = 0.7;
for (const p of simplified) { rctx.beginPath(); p.forEach(([x, y], i) => (i ? rctx.lineTo(x, y) : rctx.moveTo(x, y))); rctx.closePath(); rctx.stroke(); }
fs.writeFileSync(path.join(root, 'trace-proto.png'), render.toBuffer('image/png'));
console.log(JSON.stringify({ threshold, epsilon, segs: segs.length, loops: paths.length, open, paths: simplified.length, vertices, largest: Math.max(0, ...simplified.map((p) => p.length)) }));
