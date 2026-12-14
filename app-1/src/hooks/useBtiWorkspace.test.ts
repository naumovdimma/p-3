import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBtiWorkspace } from "./useBtiWorkspace";
import { makeAgentDraft, type AgentDraft } from "@/lib/bti-agent";
import { DraftJobEnded } from "@/lib/bti-draft-client";
import { readBtiSession, saveBtiSession, type BtiSession } from "@/lib/bti-session";
import { openScan } from "@/lib/bti-scan";
import { makeCadPlan } from "@/lib/bti-cad";

vi.mock("@/lib/bti-agent", () => ({ makeAgentDraft: vi.fn() }));
vi.mock("@/lib/bti-session", () => ({ readBtiSession: vi.fn(), saveBtiSession: vi.fn() }));
vi.mock("@/lib/bti-scan", () => ({ openScan: vi.fn() }));

const file = new File(["fixture"], "plan.pdf", { type: "application/pdf" });
const draft: AgentDraft = { draft: { walls: [], calibration: null }, redraw: { lines: [], texts: [] } };
const jobId = "a".repeat(32);
let session: BtiSession | undefined;
const agent = vi.mocked(makeAgentDraft);

beforeEach(() => {
  vi.resetAllMocks();
  session = undefined;
  vi.mocked(readBtiSession).mockImplementation(async () => session);
  vi.mocked(saveBtiSession).mockImplementation(async (_userId, next) => { session = next; });
  const canvas = document.createElement("canvas");
  canvas.toDataURL = () => "data:image/png;base64,eA==";
  vi.mocked(openScan).mockResolvedValue({ fileName: file.name, pages: 2, render: async () => canvas, dispose: vi.fn() });
});

describe("Восстановление Плана БТИ", () => {
  it("после закрытия сохраняет задачу и затем открывает готовый черновик без обращения к агенту", async () => {
    agent.mockImplementationOnce(async (_canvas, _walls, signal, options) => {
      await options?.onJob?.(jobId);
      return new Promise((_resolve, reject) => {
        if (signal.aborted) reject(signal.reason);
        else signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    }).mockResolvedValueOnce(draft);
    const first = renderHook(() => useBtiWorkspace(7));
    await waitFor(() => expect(first.result.current.busy).toBe(""));
    await act(() => first.result.current.loadFile(file));
    await waitFor(() => expect(session?.sheets[1].jobId).toBe(jobId));
    first.unmount();

    const second = renderHook(() => useBtiWorkspace(7));
    await waitFor(() => expect(second.result.current.result).toEqual(draft));
    expect(agent.mock.calls[1][3]?.jobId).toBe(jobId);
    second.unmount();

    const third = renderHook(() => useBtiWorkspace(7));
    await waitFor(() => expect(third.result.current.result).toEqual({
      draft: draft.draft,
      redraw: makeCadPlan(draft.draft),
    }));
    expect(third.result.current.name).toBe(file.name);
    expect(agent).toHaveBeenCalledTimes(2);
  });

  it("восстанавливает выбранный лист и повторяет истёкшее задание из того же файла", async () => {
    session = { file, page: 2, sheets: { 2: { jobId } } };
    agent.mockRejectedValueOnce(new DraftJobEnded("API 404: not found")).mockResolvedValueOnce(draft);
    const { result } = renderHook(() => useBtiWorkspace(7));
    await waitFor(() => expect(result.current.error).toContain("заново выбирать файл не нужно"));
    expect(result.current.page).toBe(2);
    expect(session?.sheets[2]).toEqual({ failed: true });
    act(() => result.current.selectPage(2, true));
    await waitFor(() => expect(result.current.result).toEqual(draft));
    expect(agent.mock.calls[1][3]?.jobId).toBeUndefined();
    expect(session?.file).toBe(file);
  });

  it("по кнопке «Повторить» запускает новую задачу вместо опроса потерянной", async () => {
    session = { file, page: 1, sheets: { 1: { jobId } } };
    agent.mockRejectedValueOnce(new Error("API 504: timeout")).mockResolvedValueOnce(draft);
    const { result } = renderHook(() => useBtiWorkspace(7));
    await waitFor(() => expect(result.current.error).toContain("Не удалось дождаться результата"));
    expect(agent.mock.calls[0][3]?.jobId).toBe(jobId);

    act(() => result.current.selectPage(1, true));
    await waitFor(() => expect(result.current.result).toEqual(draft));
    expect(agent.mock.calls[1][3]?.jobId).toBeUndefined();
    expect(session?.sheets[1].jobId).toBeUndefined();
  });

  it("сохраняет прежний результат как «До» перед повторным распознаванием", async () => {
    const after: AgentDraft = { draft: { walls: [{ id: "candidate-1", from: { x: 1, y: 1 }, to: { x: 30, y: 1 }, thickness: 4, openings: [] }], calibration: null }, redraw: { lines: [], texts: [] } };
    session = { file, page: 1, sheets: { 1: { result: draft } } };
    agent.mockResolvedValueOnce(after);
    const { result } = renderHook(() => useBtiWorkspace(7));
    await waitFor(() => expect(result.current.result).toEqual({ draft: draft.draft, redraw: makeCadPlan(draft.draft) }));

    act(() => result.current.selectPage(1, true, true));
    await waitFor(() => expect(result.current.result).toEqual(after));
    expect(session?.sheets[1].before).toEqual(draft);
    expect(session?.sheets[1].result).toEqual(after);
    expect(result.current.beforeResult).toEqual({ draft: draft.draft, redraw: makeCadPlan(draft.draft) });
  });
});
