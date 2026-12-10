import type { PlanDraft } from "@/lib/bti-plan";
import { getBackendApiBaseUrl } from "@/services/backend-url";

export type DraftStatus = { status?: string; draft?: PlanDraft; code?: number; message?: string };
type DraftJob = { id?: string };

/** Шлюз и сеть иногда сбоят, поэтому транспорт вынесен и подменяется в тестах. */
export type DraftTransport = {
  request: (url: string, init: RequestInit) => Promise<Response>;
  token: () => string | null;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

const POLL_INTERVAL = 2500;
const POLL_BUDGET = 400_000;
const OUTAGE_BUDGET = 45_000;
const RUN_RETRY = 9_000;
const SUBMIT_TRIES = 3;

function checkAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException("Операция отменена.", "AbortError");
}

function defaultTransport(): DraftTransport {
  return {
    request: (url, init) => fetch(url, init),
    token: () => (typeof localStorage === 'undefined' ? null : localStorage.getItem('auth_token')),
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => {
      setTimeout(resolve, ms);
    }),
  };
}

function headers(transport: DraftTransport, json = false) {
  const value: Record<string, string> = { Accept: 'application/json' };
  const token = transport.token();
  if (token) value.Authorization = `Bearer ${token}`;
  if (json) value['Content-Type'] = 'application/json';
  return value;
}

function draftUrl(suffix = '') {
  return `${getBackendApiBaseUrl()}/bti-draft${suffix}`;
}

/** Обрыв соединения не повод отменять уже запущенное распознавание. */
export function transient(status: number) {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

export class DraftJobEnded extends Error {}

function apiError(status: number, text: string, ended = false) {
  const message = `API ${status}: ${text || 'Сервер не ответил.'}`;
  return ended ? new DraftJobEnded(message) : new Error(message);
}

/**
 * Распознавание живёт дольше, чем прокси держит один запрос, поэтому воркер
 * запускается отдельным вызовом без ожидания ответа, а прогресс читается
 * опросом статуса. Пока задача в очереди, воркер запускается повторно: первый
 * запрос иногда теряется по пути.
 */
function startWorker(id: string, transport: DraftTransport) {
  void transport
    .request(draftUrl(`/run?id=${encodeURIComponent(id)}`), { headers: headers(transport), keepalive: true })
    .catch(() => undefined);
}

async function createJob(body: unknown, transport: DraftTransport, signal?: AbortSignal): Promise<string> {
  const payload = JSON.stringify(body);
  let last = 'Сервер не принял план на распознавание.';
  for (let attempt = 0; attempt < SUBMIT_TRIES; attempt++) {
    if (attempt > 0) await transport.sleep(POLL_INTERVAL * attempt);
    let response: Response;
    try {
      response = await transport.request(draftUrl(), {
        method: 'POST',
        body: payload,
        headers: headers(transport, true),
        signal,
      });
    } catch (reason) {
      if (signal?.aborted) throw reason;
      last = 'Соединение с сервером прервалось.';
      continue;
    }
    if (response.ok) {
      const job = (await response.json().catch(() => ({}))) as DraftJob;
      if (!job.id) throw apiError(502, 'Сервер не вернул задачу распознавания.');
      return job.id;
    }
    const text = await response.text().catch(() => '');
    // 503 при отправке означает ненастроенный шлюз, а не временный сбой.
    if (response.status === 503 || !transient(response.status)) throw apiError(response.status, text);
    last = text;
  }
  throw apiError(502, last);
}

async function awaitDraft(id: string, transport: DraftTransport, signal?: AbortSignal): Promise<PlanDraft> {
  const statusUrl = draftUrl(`?id=${encodeURIComponent(id)}`);
  let deadline = transport.now() + POLL_BUDGET;
  let outage: number | null = null;
  let queuedAt = transport.now();
  while (transport.now() < deadline) {
    const started = transport.now();
    await transport.sleep(POLL_INTERVAL);
    checkAborted(signal);
    // A suspended tab cannot poll. Give it a fresh observation window once it wakes.
    if (transport.now() - started > 4 * POLL_INTERVAL) {
      deadline = transport.now() + POLL_BUDGET;
      outage = null;
    }
    let response: Response | null = null;
    try {
      response = await transport.request(statusUrl, { headers: headers(transport), signal });
    } catch (reason) {
      if (signal?.aborted) throw reason;
    }
    if (response?.ok) {
      const state = (await response.json().catch(() => null)) as DraftStatus | null;
      if (state) {
        outage = null;
        if (state.status === 'done' && state.draft) return state.draft;
        if (state.status === 'error') {
          throw apiError(state.code ?? 502, state.message ?? 'Ошибка распознавания.', true);
        }
        if (state.status === 'queued') {
          if (transport.now() - queuedAt > RUN_RETRY) {
            queuedAt = transport.now();
            startWorker(id, transport);
          }
        } else {
          queuedAt = transport.now();
        }
        continue;
      }
    } else if (response) {
      if (!transient(response.status)) {
        const text = await response.text().catch(() => '');
        throw apiError(response.status, text, response.status === 404);
      }
      await response.text().catch(() => '');
    }
    outage ??= transport.now();
    if (transport.now() - outage > OUTAGE_BUDGET) {
      throw apiError(504, 'Соединение с сервером прерывается. Повторите попытку.');
    }
  }
  throw apiError(504, 'Агент не завершил распознавание вовремя.');
}

export async function requestDraft(
  body: unknown,
  options: { signal?: AbortSignal; transport?: DraftTransport; onJob?: (id: string) => void | Promise<void> } = {},
): Promise<PlanDraft> {
  const transport = options.transport ?? defaultTransport();
  const id = await createJob(body, transport, options.signal);
  await options.onJob?.(id);
  checkAborted(options.signal);
  startWorker(id, transport);
  return awaitDraft(id, transport, options.signal);
}

export function resumeDraft(id: string, options: { signal?: AbortSignal; transport?: DraftTransport } = {}) {
  return awaitDraft(id, options.transport ?? defaultTransport(), options.signal);
}

export type JunctionReview = { number: number; decision: "join" | "leave_gap" | "unclear"; reason: string };

export async function requestJunctionReview(body: unknown, signal: AbortSignal, transport?: DraftTransport): Promise<JunctionReview[]> {
  const result = await requestDraft(body, { signal, transport }) as unknown as { reviews?: unknown };
  if (!Array.isArray(result.reviews)) throw new Error("Сервер вернул неполную проверку стыков.");
  return result.reviews as JunctionReview[];
}
