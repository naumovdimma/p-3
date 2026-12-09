import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/workspace/app-1/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const scan = await loadImage(new URL('scan.jpg', import.meta.url));
const canvas = createCanvas(scan.width, scan.height);
const context = canvas.getContext('2d');
context.drawImage(scan, 0, 0);
const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
const draft = JSON.parse(fs.readFileSync(new URL('draft.json', import.meta.url), 'utf8'));
const candidates = JSON.parse(fs.readFileSync(new URL('walls.json', import.meta.url), 'utf8'));
function lum(x, y) {
  const px = Math.max(0, Math.min(canvas.width - 1, Math.round(x)));
  const py = Math.max(0, Math.min(canvas.height - 1, Math.round(y)));
  const o = (py * canvas.width + px) * 4;
  return (pixels[o] * 77 + pixels[o+1] * 150 + pixels[o+2] * 29) >> 8;
}
function lineCoverage(wall, offsetFactor, from = 0.08, to = 0.92) {
  const dx = wall.to.x - wall.from.x, dy = wall.to.y - wall.from.y;
  const len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
  let dark = 0, total = 0;
  for (let i = 0; i <= 120; i++) {
    const t = from + (to - from) * i / 120;
    const x = wall.from.x + dx * t + nx * wall.thickness * offsetFactor;
    const y = wall.from.y + dy * t + ny * wall.thickness * offsetFactor;
    if (lum(x, y) < 180) dark++;
    total++;
  }
  return dark / total;
}
function wallCoverage(wall) {
  const lines = [-0.45, 0, 0.45].map((f) => lineCoverage(wall, f));
  return { best: Math.max(...lines), center: lines[1], edges: Math.max(lines[0], lines[2]) };
}
const dw = draft.walls.map((w) => ({ ...w, ...wallCoverage(w) }));
const cw = candidates.map((w) => ({ ...w, ...wallCoverage(w) }));
const sorted = [...dw].sort((a,b) => a.best - b.best);
console.log(JSON.stringify({
  draft: { count: dw.length, meanBest: dw.reduce((s,w)=>s+w.best,0)/dw.length, meanEdges: dw.reduce((s,w)=>s+w.edges,0)/dw.length, meanCenter: dw.reduce((s,w)=>s+w.center,0)/dw.length },
  candidates: { count: cw.length, meanBest: cw.reduce((s,w)=>s+w.best,0)/cw.length, meanEdges: cw.reduce((s,w)=>s+w.edges,0)/cw.length },
  low: sorted.slice(0, 15).map(({id,length,thickness,best,edges}) => ({id,length:Math.round(length),thickness,best:Number(best.toFixed(2)),edges:Number(edges.toFixed(2))})),
  high: [...dw].sort((a,b)=>b.best-a.best).slice(0, 5).map(({id,best,edges}) => ({id,best:Number(best.toFixed(2)),edges:Number(edges.toFixed(2))})),
  shortAdditions: dw.filter(w=>w.id.startsWith('added') && w.length < 80).map(({id,length,best}) => ({id,length:Math.round(length),best:Number(best.toFixed(2))})),
}, null, 2));
