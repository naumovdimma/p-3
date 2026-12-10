import { describe, expect, it } from "vitest";
import { redrawScan } from "./bti-redraw";
import type { PlanText } from "./bti-plan";

function sheet(width: number, height: number, draw: (ink: (x: number, y: number) => void) => void) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const ink = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    data.fill(0, offset, offset + 3);
    data[offset + 3] = 255;
  };
  draw(ink);
  return { width, height, data } as unknown as ImageData;
}

describe("Векторная перерисовка скана", () => {
  it("превращает тонкую рамку в четыре прямые линии", () => {
    const scan = sheet(200, 150, (ink) => {
      for (let x = 20; x <= 120; x++) { ink(x, 20); ink(x, 80); }
      for (let y = 20; y <= 80; y++) { ink(20, y); ink(120, y); }
    });
    const { lines } = redrawScan(scan);
    expect(lines).toHaveLength(4);
    expect(lines.every(({ x1, y1, x2, y2 }) => x1 === x2 || y1 === y2)).toBe(true);
    const horizontal = lines.map(({ y1 }) => y1).filter((_, index) => lines[index].y1 === lines[index].y2);
    expect(horizontal.sort((a, b) => a - b)).toEqual([20, 80]);
    const vertical = lines.filter(({ x1, x2 }) => x1 === x2).map(({ x1 }) => x1).sort((a, b) => a - b);
    expect(vertical).toEqual([20, 120]);
  });

  it("сохраняет толщину стены как две отдельные грани", () => {
    const scan = sheet(220, 100, (ink) => {
      for (let x = 10; x <= 190; x++) { ink(x, 30); ink(x, 40); }
    });
    const { lines } = redrawScan(scan);
    const horizontal = lines.filter(({ y1, y2 }) => y1 === y2).map(({ y1 }) => y1).sort((a, b) => a - b);
    expect(horizontal).toEqual([30, 40]);
  });

  it("вырезает подпись и оставляет линию с разрывом", () => {
    const scan = sheet(240, 100, (ink) => {
      for (let x = 10; x <= 230; x++) ink(x, 50);
    });
    const text: PlanText = { value: "10.57", x: 90, y: 40, width: 50, height: 20, rotation: 0 };
    const { lines, texts } = redrawScan(scan, [text]);
    const horizontal = lines.filter(({ y1, y2 }) => y1 === y2);
    expect(horizontal).toHaveLength(2);
    const starts = horizontal.map(({ x1, x2 }) => Math.min(x1, x2)).sort((a, b) => a - b);
    expect(starts[0]).toBeLessThan(20);
    expect(starts[1]).toBeGreaterThan(140);
    expect(texts).toEqual([text]);
  });
});
