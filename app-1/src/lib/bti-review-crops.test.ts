import { afterEach, describe, expect, it, vi } from "vitest";
import { reviewCrops } from "./bti-review-crops";

afterEach(() => vi.restoreAllMocks());

describe("фрагменты для повторной проверки", () => {
  it("центрирует скан и контур на одной точке и ограничивает число запросов", async () => {
    const context = {
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 0,
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,eA==",
    );
    vi.spyOn(window, "Image").mockImplementation(() => {
      const image = document.createElement("img");
      image.decode = async () => {};
      return image;
    });
    const concerns = Array.from({ length: 4 }, () => ({
      kind: "gap" as const,
      point: { x: 500, y: 400 },
    }));
    const result = await reviewCrops(
      "data:image/png;base64,eA==",
      {
        lines: [],
        texts: [],
        strokes: [
          {
            layer: "WALLS",
            points: [
              { x: 500, y: 400 },
              { x: 510, y: 400 },
            ],
          },
        ],
      },
      concerns,
    );
    expect(result).toHaveLength(3);
    expect(context.drawImage).toHaveBeenCalledTimes(3);
    expect(context.drawImage).toHaveBeenCalledWith(
      expect.any(HTMLImageElement),
      -320,
      -220,
    );
    expect(context.translate).toHaveBeenCalledWith(-320, -220);
    expect(context.moveTo).toHaveBeenCalledWith(500, 400);
  });
});
