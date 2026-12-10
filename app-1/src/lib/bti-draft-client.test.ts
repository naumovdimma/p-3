import { describe, expect, it } from "vitest";
import { DraftJobEnded, requestDraft, requestJunctionReview, resumeDraft, transient, type DraftTransport } from "./bti-draft-client";

type Reply = Response | Error;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const draft = {
  walls: [],
  calibration: { points: [{ x: 0, y: 0 }, { x: 10, y: 0 }], millimeters: 1000 },
};

function harness(reply: (url: string, index: number) => Reply) {
  let clock = 0;
  const calls: { url: string; method: string }[] = [];
  const transport: DraftTransport = {
    request: async (url, init) => {
      calls.push({ url, method: init.method ?? "GET" });
      const answer = reply(url, calls.length - 1);
      if (answer instanceof Error) throw answer;
      return answer;
    },
    token: () => "test-token",
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
  };
  return { transport, calls, calls_where: (part: string) => calls.filter((call) => call.url.includes(part)) };
}

describe("Клиент распознавания плана", () => {
  it("получает рекомендации отдельной задачи проверки", async () => {
    const reviews = [{ number: 1, decision: "unclear", reason: "Не видно" }];
    const { transport } = harness((url) => {
      if (url.includes("/run")) return json({ status: "finished" });
      if (!url.includes("?id=")) return json({ id: "a".repeat(32) }, 202);
      return json({ status: "done", draft: { reviews } });
    });
    await expect(requestJunctionReview({ kind: "review", items: [] }, new AbortController().signal, transport)).resolves.toEqual(reviews);
  });

  it("переживает сбои шлюза во время опроса", async () => {
    let polls = 0;
    const { transport, calls } = harness((url) => {
      if (url.includes("/run")) return json({ status: "finished" });
      if (!url.includes("?id=")) return json({ id: "a".repeat(32) }, 202);
      polls++;
      if (polls <= 3) return json("Bad Gateway", 504);
      return json({ status: "done", draft });
    });

    await expect(requestDraft({ scan: "x" }, { transport })).resolves.toEqual(draft);
    expect(polls).toBe(4);
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
  });

  it("не считает ненастроенный шлюз временным сбоем", async () => {
    const { transport } = harness(() => json("OpenAI не подключён", 503));
    await expect(requestDraft({}, { transport })).rejects.toThrow(/^API 503:/);
  });

  it("повторяет отправку после сбоя соединения", async () => {
    const { transport, calls } = harness((url) => {
      if (url.includes("/run")) return json({ status: "finished" });
      if (!url.includes("?id=")) {
        return calls.filter((call) => call.method === "POST").length === 1
          ? json("Gateway Timeout", 504)
          : json({ id: "b".repeat(32) }, 202);
      }
      return json({ status: "done", draft });
    });

    await expect(requestDraft({}, { transport })).resolves.toEqual(draft);
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(2);
  });

  it("перезапускает воркер, пока задача остаётся в очереди", async () => {
    let polls = 0;
    const { transport, calls_where } = harness((url) => {
      if (url.includes("/run")) return json({ status: "finished" });
      if (!url.includes("?id=")) return json({ id: "c".repeat(32) }, 202);
      polls++;
      return polls < 6 ? json({ status: "queued" }) : json({ status: "done", draft });
    });

    await expect(requestDraft({}, { transport })).resolves.toEqual(draft);
    expect(calls_where("/run").length).toBeGreaterThan(1);
  });

  it("сдаётся, когда соединение не восстанавливается", async () => {
    const { transport, calls } = harness((url) => {
      if (url.includes("/run")) return json({ status: "finished" });
      if (!url.includes("?id=")) return json({ id: "d".repeat(32) }, 202);
      return json("Bad Gateway", 502);
    });

    await expect(requestDraft({}, { transport })).rejects.toThrow(/Соединение с сервером/);
    expect(calls.filter((call) => call.url.includes("?id=")).length).toBeLessThan(40);
  });

  it("сообщает об ошибке распознавания на сервере", async () => {
    const { transport } = harness((url) => {
      if (url.includes("/run")) return json({ status: "finished" });
      if (!url.includes("?id=")) return json({ id: "e".repeat(32) }, 202);
      return json({ status: "error", code: 502, message: "Модель не ответила" });
    });

    await expect(requestDraft({}, { transport })).rejects.toThrow("API 502: Модель не ответила");
  });

  it("после обновления опрашивает сохранённую задачу без нового POST", async () => {
    const id = "f".repeat(32);
    const { transport, calls } = harness(() => json({ status: "done", draft }));
    await expect(resumeDraft(id, { transport })).resolves.toEqual(draft);
    expect(calls).toEqual([{ url: expect.stringContaining(`bti-draft?id=${id}`), method: "GET" }]);
  });

  it("сохраняет номер задачи до запуска воркера", async () => {
    const id = "a".repeat(32);
    let saved = "";
    const { transport } = harness((url) => {
      if (!url.includes("?id=")) return json({ id }, 202);
      expect(saved).toBe(id);
      return json({ status: "done", draft });
    });
    await expect(requestDraft({}, { transport, onJob: async (job) => { saved = job; } })).resolves.toEqual(draft);
    expect(saved).toBe(id);
  });

  it("после долгой приостановки вкладки продолжает ожидание", async () => {
    let polls = 0;
    let now = 0;
    const { transport } = harness(() => ++polls === 1 ? json({ status: "running" }) : json({ status: "done", draft }));
    transport.now = () => now;
    transport.sleep = async (ms) => { now += now ? ms : 3_600_000; };
    await expect(resumeDraft("a".repeat(32), { transport })).resolves.toEqual(draft);
    expect(polls).toBe(2);
  });

  it("отмечает истёкшую задачу как окончательно недоступную", async () => {
    const { transport } = harness(() => json("not found", 404));
    await expect(resumeDraft("a".repeat(32), { transport })).rejects.toBeInstanceOf(DraftJobEnded);
  });

  it("различает временные и окончательные ответы", () => {
    expect(transient(502)).toBe(true);
    expect(transient(504)).toBe(true);
    expect(transient(503)).toBe(true);
    expect(transient(429)).toBe(true);
    expect(transient(401)).toBe(false);
    expect(transient(422)).toBe(false);
  });
});
