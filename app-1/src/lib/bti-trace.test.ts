import { describe, expect, it } from "vitest";
import { traceScan } from "./bti-trace";

function bitmap(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const ink = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 4);
  };
  const rect = (left: number, top: number, right: number, bottom: number) => {
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) ink(x, y);
  };
  return { data, width, height, ink, rect };
}

function bounds(points: { x: number; y: number }[]) {
  return [
    Math.min(...points.map(({ x }) => x)),
    Math.min(...points.map(({ y }) => y)),
    Math.max(...points.map(({ x }) => x)),
    Math.max(...points.map(({ y }) => y)),
  ];
}

describe("Векторная обводка листа", () => {
  it("обводит залитый прямоугольник по контуру", () => {
    const image = bitmap(20, 20);
    image.rect(4, 6, 10, 12);
    const paths = traceScan(image);
    expect(paths).toHaveLength(1);
    const box = bounds(paths[0].points);
    expect(box[0]).toBeCloseTo(4, 0);
    expect(box[1]).toBeCloseTo(6, 0);
    expect(box[2]).toBeCloseTo(11, 0);
    expect(box[3]).toBeCloseTo(13, 0);
  });

  it("сохраняет внутренний контур буквы", () => {
    const image = bitmap(24, 24);
    image.rect(4, 4, 18, 18);
    for (let y = 9; y <= 13; y++) for (let x = 9; x <= 13; x++) {
      image.data.fill(255, (y * image.width + x) * 4, (y * image.width + x) * 4 + 4);
    }
    expect(traceScan(image)).toHaveLength(2);
  });

  it("не обводит пустой лист и одиночные точки", () => {
    expect(traceScan(bitmap(20, 20))).toEqual([]);
    const noisy = bitmap(20, 20);
    noisy.ink(5, 5);
    expect(traceScan(noisy)).toEqual([]);
  });
});
