import { useCallback, useEffect, useRef, useState } from "react";
import { makeAgentDraft, type AgentDraft } from "@/lib/bti-agent";
import { makeCadPlan } from "@/lib/bti-cad";
import { DraftJobEnded } from "@/lib/bti-draft-client";
import type { Wall } from "@/lib/bti-plan";
import { openScan, type ScanSource } from "@/lib/bti-scan";
import { readBtiSession, saveBtiSession, type BtiSession, type SavedSheet } from "@/lib/bti-session";

const storageWarning = "Браузер не смог сохранить черновик. Скачайте DXF до закрытия или обновления страницы.";
const endedMessage = "Распознавание не завершилось. Повторите распознавание — заново выбирать файл не нужно.";

function draftError(reason: unknown) {
  const message = reason instanceof Error ? reason.message : "";
  if (message.startsWith("API 503:")) return "Для сервера P‑3 не настроен OpenAI в Amazi Gateway.";
  if (reason instanceof DraftJobEnded) return endedMessage;
  if (message.startsWith("API 404:")) return "Текущий сервер P‑3 ещё не поддерживает распознавание планов через Amazi Gateway.";
  if (message.startsWith("API 401:") || message.startsWith("API 403:")) return "Для запуска распознавания войдите с ролью, у которой есть доступ к планам БТИ.";
  if (/^API 50[24]:/.test(message)) return "Не удалось дождаться результата. Повторите попытку: если задача ещё доступна, ожидание продолжится без новой загрузки.";
  return "Не удалось получить черновик от агента. Повторите попытку.";
}

export function useBtiWorkspace(userId: number) {
  const session = useRef<BtiSession | undefined>(undefined);
  const source = useRef<ScanSource | undefined>(undefined);
  const worker = useRef<Worker | undefined>(undefined);
  const request = useRef<AbortController | undefined>(undefined);
  const revision = useRef(0);
  const [sheet, setSheet] = useState<{ src: string; width: number; height: number }>();
  const [result, setResult] = useState<AgentDraft>();
  const [beforeResult, setBeforeResult] = useState<AgentDraft>();
  const [name, setName] = useState("");
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState("Проверяю сохранённый план…");
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");

  const save = useCallback(async (next: BtiSession, version: number) => {
    if (version !== revision.current) return;
    session.current = next;
    try {
      await saveBtiSession(userId, next);
      if (version === revision.current) setWarning("");
    } catch {
      if (version === revision.current) setWarning(storageWarning);
    }
  }, [userId]);

  const saveSheet = useCallback((number: number, saved: SavedSheet, version: number) => {
    const current = session.current;
    if (current) return save({ ...current, sheets: { ...current.sheets, [number]: saved } }, version);
  }, [save]);

  const loadSheet = useCallback((scan: ScanSource, number: number, version: number, retry = false, rerun = false) => {
    const current = session.current;
    if (current && current.page !== number) void save({ ...current, page: number }, version);
    setPage(number);
    setSheet(undefined);
    setResult(undefined);
    setError("");
    setBusy("Открываю лист…");
    void scan.render(number).then(async (canvas) => {
      if (version !== revision.current) return;
      setSheet({ src: canvas.toDataURL(), width: canvas.width, height: canvas.height });
      let saved = session.current?.sheets[number];
      if (rerun && saved?.result) {
        saved = { before: saved.before ?? saved.result };
        await saveSheet(number, saved, version);
      }
      const before = saved?.before;
      setBeforeResult(before ? { ...before, redraw: makeCadPlan(before.draft) } : undefined);
      if (saved?.result && !rerun) {
        setResult({ ...saved.result, redraw: makeCadPlan(saved.result.draft) });
        setBusy("");
        return;
      }
      if (saved?.failed) {
        if (!retry) {
          setError(endedMessage);
          setBusy("");
          return;
        }
        await saveSheet(number, saved.before ? { before: saved.before } : {}, version);
      }
      if (version !== revision.current) return;

      async function generate(walls: Wall[], jobId?: string) {
        if (version !== revision.current) return;
        const abort = new AbortController();
        request.current = abort;
        setBusy(jobId ? "Восстанавливаю распознавание…" : "Агент готовит черновик…");
        try {
          const draft = await makeAgentDraft(canvas, walls, abort.signal, {
            jobId,
            onJob: (id) => saveSheet(number, { ...(session.current?.sheets[number] ?? {}), jobId: id }, version),
          });
          if (version !== revision.current) return;
          await saveSheet(number, { ...(session.current?.sheets[number] ?? {}), result: draft, failed: false }, version);
          if (version === revision.current) setResult(draft);
        } catch (reason) {
          if (version !== revision.current) return;
          if (reason instanceof DraftJobEnded) {
            const before = session.current?.sheets[number]?.before;
            await saveSheet(number, before ? { before, failed: true } : { failed: true }, version);
          }
          if (version === revision.current) setError(draftError(reason));
        } finally {
          if (version === revision.current) {
            request.current = undefined;
            setBusy("");
          }
        }
      }

      if (saved?.jobId && !saved.failed && !retry) {
        void generate([], saved.jobId);
        return;
      }
      if (retry && saved?.jobId) {
        // Explicit retry starts a fresh job instead of polling a stale id that
        // a restarted backend no longer knows about.
        await saveSheet(number, saved.before ? { before: saved.before } : {}, version);
      }
      if (version !== revision.current) return;
      setBusy("Анализирую линии скана…");
      try {
        const detector = new Worker(new URL("../lib/bti-vectorize.worker.ts", import.meta.url), { type: "module" });
        worker.current = detector;
        const finish = (walls: Wall[]) => {
          detector.terminate();
          if (worker.current === detector) worker.current = undefined;
          void generate(walls);
        };
        detector.onmessage = ({ data }: MessageEvent<Wall[]>) => finish(data);
        detector.onerror = () => finish([]);
        const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
        detector.postMessage(pixels, [pixels.data.buffer]);
      } catch {
        worker.current?.terminate();
        worker.current = undefined;
        void generate([]);
      }
    }).catch((reason: unknown) => {
      if (version !== revision.current) return;
      console.error("bti scan render failed", reason);
      setBusy("");
      setError("Не удалось отобразить лист.");
    });
  }, [save, saveSheet]);

  const showScan = useCallback((scan: ScanSource, number: number, version: number) => {
    source.current?.dispose();
    source.current = scan;
    setName(scan.fileName);
    setPages(scan.pages);
    loadSheet(scan, number, version);
  }, [loadSheet]);

  const cancel = useCallback(() => {
    revision.current++;
    worker.current?.terminate();
    request.current?.abort();
    source.current?.dispose();
    source.current = undefined;
  }, []);

  useEffect(() => {
    const version = ++revision.current;
    void (async () => {
      try {
        const saved = await readBtiSession(userId);
        if (version !== revision.current) return;
        if (!saved) {
          setBusy("");
          return;
        }
        const scan = await openScan(saved.file);
        if (version !== revision.current) {
          scan.dispose();
          return;
        }
        session.current = saved;
        showScan(scan, Math.max(1, Math.min(scan.pages, saved.page)), version);
      } catch {
        if (version !== revision.current) return;
        setBusy("");
        setWarning("Не удалось восстановить сохранённый план в этом браузере. Вы можете выбрать файл заново.");
      }
    })();
    return cancel;
  }, [cancel, showScan, userId]);

  async function loadFile(file?: File) {
    if (!file || busy) return;
    const version = ++revision.current;
    setError("");
    setBusy("Читаю файл…");
    try {
      const scan = await openScan(file);
      await save({ file, page: 1, sheets: {} }, version);
      if (version !== revision.current) {
        scan.dispose();
        return;
      }
      showScan(scan, 1, version);
    } catch (reason) {
      if (version !== revision.current) return;
      setBusy("");
      setError(reason instanceof Error ? reason.message : "Не удалось прочитать файл.");
    }
  }

  function selectPage(number: number, retry = false, rerun = false) {
    if (source.current && !busy) loadSheet(source.current, number, ++revision.current, retry, rerun);
  }

  return { sheet, result, beforeResult, name, pages, page, busy, error, warning, loadFile, selectPage };
}
