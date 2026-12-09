import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire('/workspace/app-1/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const scan = await loadImage(fs.readFileSync(new URL('scan.jpg', import.meta.url)));
const canvas = createCanvas(scan.width, scan.height);
const context = canvas.getContext('2d');
context.drawImage(scan, 0, 0);
const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
const draft = JSON.parse(fs.readFileSync(new URL('draft.json', import.meta.url), 'utf8'));
const candidates = JSON.parse(fs.readFileSync(new URL('walls.json', import.meta.url), 'utf8'));

function luminance(x, y) {
  const px = Math.max(0, Math.min(canvas.width - 1, Math.round(x)));
  const py = Math.max(0, Math.min(canvas.height - 1, Math.round(y)));
  const offset = (py * canvas.width + px) * 4;
  return (pixels[offset] * 77 + pixels[offset + 1] * 150 + pixels[offset + 2] * 29) >> 8;
}

function sampleWall(wall, from = 0.08, to = 0.92) {
  const dx = wall.to.x - wall.from.x;
  const dy = wall.to.y - wall.from.y;
  const length = Math.hypot(dx, dy);
  const nx = -dy / length;
  const ny = dx / length;
  let dark = 0;
  let total = 0;
  for (let step = 0; step <= 80; step++) {
    const t = from + (to - from) * step / 80;
    for (let across = -0.5; across <= 0.5; across += 0.25) {
      const x = wall.from.x + dx * t + nx * wall.thickness * across;
      const y = wall.from.y + dy * t + ny * wall.thickness * across;
      if (luminance(x, y) < 180) dark++;
      total++;
    }
  }
  return { length, coverage: dark / total };
}

const draftWalls = draft.walls.map((wall) => ({ ...wall, ...sampleWall(wall) }));
const candidateWalls = candidates.map((wall) => ({ ...wall, ...sampleWall(wall) }));
const byCoverage = [...draftWalls].sort((a, b) => a.coverage - b.coverage);
const openings = draftWalls.flatMap((wall) => wall.openings.map((opening) => {
  const gap = sampleWall(wall, opening.start + 0.01, opening.end - 0.01);
  const before = sampleWall(wall, Math.max(0, opening.start - 0.08), Math.max(0.01, opening.start - 0.01));
  const after = sampleWall(wall, Math.min(0.99, opening.end + 0.01), Math.min(1, opening.end + 0.08));
  return { wall: wall.id, kind: opening.kind, width: (opening.end - opening.start) * wall.length, gap: gap.coverage, before: before.coverage, after: after.coverage };
}));

console.log(JSON.stringify({
  image: { width: canvas.width, height: canvas.height },
  walls: draftWalls.length,
  candidateWalls: candidateWalls.length,
  draftMeanCoverage: draftWalls.reduce((sum, wall) => sum + wall.coverage, 0) / draftWalls.length,
  candidateMeanCoverage: candidateWalls.reduce((sum, wall) => sum + wall.coverage, 0) / candidateWalls.length,
  lowCoverage: byCoverage.slice(0, 12).map(({ id, length, thickness, coverage }) => ({ id, length: Math.round(length), thickness, coverage: Number(coverage.toFixed(3)) })),
  highCoverageWalls: [...draftWalls].sort((a, b) => b.coverage - a.coverage).slice(0, 5).map(({ id, coverage }) => ({ id, coverage: Number(coverage.toFixed(3)) })),
  openings: {
    count: openings.length,
    byKind: openings.reduce((acc, opening) => ({ ...acc, [opening.kind]: (acc[opening.kind] || 0) + 1 }), {}),
    meanGap: openings.reduce((sum, opening) => sum + opening.gap, 0) / Math.max(1, openings.length),
    weak: openings.filter((opening) => opening.gap > 0.35).slice(0, 12).map((opening) => ({ ...opening, gap: Number(opening.gap.toFixed(3)), before: Number(opening.before.toFixed(3)), after: Number(opening.after.toFixed(3)) })),
  },
  calibration: draft.calibration,
}, null, 2));
