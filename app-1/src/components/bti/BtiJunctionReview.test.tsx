import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BtiJunctionReview } from "./BtiJunctionReview";
import { requestJunctionReview } from "@/lib/bti-draft-client";
import { reviewCrops } from "@/lib/bti-review-crops";

vi.mock("@/lib/bti-draft-client", () => ({ requestJunctionReview: vi.fn() }));
vi.mock("@/lib/bti-review-crops", () => ({ reviewCrops: vi.fn() }));
const plan = { lines: [], texts: [] };
const concerns = [{ point: { x: 40, y: 60 }, kind: "gap" as const }];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(reviewCrops).mockResolvedValue([
    { kind: "gap", scan: "scan", overlay: "overlay" },
  ]);
});

describe("Повторная проверка стыков", () => {
  it("показывает рекомендацию без изменения плана", async () => {
    vi.mocked(requestJunctionReview).mockResolvedValue([
      { number: 1, decision: "join", reason: "На скане виден стык" },
    ]);
    render(<BtiJunctionReview src="scan" redraw={plan} concerns={concerns} />);
    fireEvent.click(screen.getByRole("button", { name: /Перепроверить/ }));
    expect(await screen.findByText(/На скане виден стык/)).toBeInTheDocument();
    expect(requestJunctionReview).toHaveBeenCalledWith(
      {
        kind: "review",
        items: [{ kind: "gap", scan: "scan", overlay: "overlay" }],
      },
      expect.any(AbortSignal),
    );
    expect(plan).toEqual({ lines: [], texts: [] });
  });

  it("при ошибке сохраняет черновик и позволяет повторить проверку", async () => {
    vi.mocked(requestJunctionReview).mockRejectedValue(new Error("gateway"));
    render(<BtiJunctionReview src="scan" redraw={plan} concerns={concerns} />);
    fireEvent.click(screen.getByRole("button", { name: /Перепроверить/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Черновик сохранён",
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Перепроверить/ }),
      ).toBeEnabled(),
    );
  });
});
