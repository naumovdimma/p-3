import polygonClipping, { type Polygon } from "polygon-clipping";
import {
  distance,
  pointOnWall,
  wallStrokes,
  type Point,
  type Stroke,
  type Wall,
} from "./bti-plan";

export type WallConcern = { point: Point; kind: "gap" | "blocked-opening" };
export const MAX_WALL_CONCERNS = 100;

/** Union only overlapping wall bands: never bridge a gap on geometric guesswork. */
export function joinedWallStrokes(walls: Wall[]): Stroke[] {
  const pieces = walls.flatMap(wallStrokes);
  const bands = pieces.filter(
    (stroke) => stroke.layer === "WALLS" && stroke.points.length >= 3,
  );
  if (!bands.length) return pieces;
  const polygons: Polygon[] = bands.map(({ points }) => [
    points.map(({ x, y }) => [x, y]),
  ]);
  const contours = polygonClipping.union(polygons[0], ...polygons.slice(1));
  const joined: Stroke[] = contours.flatMap((polygon) =>
    polygon.map((ring) => ({
      layer: "WALLS" as const,
      closed: true,
      points: ring.slice(0, -1).map(([x, y]) => ({ x, y })),
    })),
  );
  return [...joined, ...pieces.filter((stroke) => stroke.layer !== "WALLS")];
}

function distanceToSegment(point: Point, from: Point, to: Point) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return distance(point, from);
  const t = Math.max(
    0,
    Math.min(
      1,
      ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared,
    ),
  );
  return distance(point, { x: from.x + t * dx, y: from.y + t * dy });
}

/** Heuristic warnings, not evidence of an error or permission to change geometry. */
export function wallConcerns(walls: Wall[]): WallConcern[] {
  const concerns: WallConcern[] = [];
  const add = (concern: WallConcern) => {
    if (
      concerns.length < MAX_WALL_CONCERNS &&
      !concerns.some(
        (other) =>
          other.kind === concern.kind &&
          distance(other.point, concern.point) < 4,
      )
    )
      concerns.push(concern);
  };
  for (let i = 0; i < walls.length; i++) {
    if (concerns.length >= MAX_WALL_CONCERNS) break;
    const wall = walls[i];
    for (const opening of wall.openings) {
      const middle = pointOnWall(wall, (opening.start + opening.end) / 2);
      const blocked = walls.some((other, index) => {
        if (index === i) return false;
        return wallStrokes(other).some(
          (stroke) =>
            stroke.layer === "WALLS" &&
            stroke.points.length === 4 &&
            distanceToSegment(
              middle,
              {
                x: (stroke.points[0].x + stroke.points[3].x) / 2,
                y: (stroke.points[0].y + stroke.points[3].y) / 2,
              },
              {
                x: (stroke.points[1].x + stroke.points[2].x) / 2,
                y: (stroke.points[1].y + stroke.points[2].y) / 2,
              },
            ) <
              other.thickness / 2,
        );
      });
      if (blocked) add({ point: middle, kind: "blocked-opening" });
    }
    for (let j = i + 1; j < walls.length; j++) {
      const other = walls[j];
      const threshold = Math.min(
        30,
        Math.max(4, (wall.thickness + other.thickness) / 2),
      );
      for (const a of [wall.from, wall.to])
        for (const b of [other.from, other.to]) {
          const gap = distance(a, b);
          if (gap > 1 && gap <= threshold)
            add({
              point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
              kind: "gap",
            });
        }
    }
  }
  return concerns;
}
