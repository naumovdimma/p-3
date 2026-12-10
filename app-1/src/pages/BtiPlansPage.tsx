import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { FileUp, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { makeAgentDraft } from "@/lib/bti-agent";
import type { PlanDraft, PlanRedraw, Wall } from "@/lib/bti-plan";
import { openScan, type ScanSource } from "@/lib/bti-scan";
import { BtiRouteEditor, type Routes, type ScanSheet } from "@/components/bti/BtiRouteEditor";

type Result = { draft: PlanDraft; redraw: PlanRedraw; routes: Routes; scan: HTMLCanvasElement };

function draftError(reason: unknown) {
  const message = reason instanceof Error ? reason.message : "";
  if (message.startsWith("API 503:")) return "Для сервера P‑3 не настроен OpenAI в Amazi Gateway.";
  if (message.startsWith("API 404:")) return "Текущий сервер P‑3 ещё не поддерживает распознавание планов через Amazi Gateway.";
  if (message.startsWith("API 401:") || message.startsWith("API 403:")) return "Для запуска распознавания войдите с ролью, у которой есть доступ к планам БТИ.";
  if (/^API 50[24]:/.test(message)) return "Агент не завершил распознавание. Повторите попытку.";
  return "Не удалось получить черновик от агента. Повторите попытку.";
}

export default function BtiPlansPage() {
  const fileInput = useRef<HTMLInputElement>(null);
  const source = useRef<ScanSource | null>(null);
  const worker = useRef<Worker | null>(null);
  const request = useRef<AbortController | null>(null);
  const revision = useRef(0);
  const drafts = useRef(new Map<number, Result>());
  const [sheet, setSheet] = useState<ScanSheet>();
  const [result, setResult] = useState<Result>();
  const [name, setName] = useState("");
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => () => {
    revision.current++;
    worker.current?.terminate();
    request.current?.abort();
    source.current?.dispose();
  }, []);

  function loadSheet(scan: ScanSource, number: number, version: number) {
    setPage(number);
    setSheet(undefined);
    setResult(undefined);
    setBusy("Открываю лист…");
    void scan.render(number).then((canvas) => {
      if (version !== revision.current) return;
      const currentSheet = { src: canvas.toDataURL(), width: canvas.width, height: canvas.height };
      setSheet(currentSheet);
      async function generate(walls: Wall[]) {
        if (version !== revision.current) return;
        const abort = new AbortController();
        request.current = abort;
        setBusy("Агент готовит черновик…");
        try {
          const { draft, redraw } = await makeAgentDraft(canvas, walls, abort.signal);
          if (version !== revision.current) return;
          const current = { draft, redraw, routes: [], scan: canvas };
          drafts.current.set(number, current);
          setResult(current);
        } catch (reason) {
          if (version === revision.current) setError(draftError(reason));
        } finally {
          if (version === revision.current) {
            request.current = null;
            setBusy("");
          }
        }
      }
      const cached = drafts.current.get(number);
      if (cached) {
        setResult(cached);
        setBusy("");
        return;
      }
      setBusy("Анализирую линии скана…");
      try {
        const detector = new Worker(new URL("../lib/bti-vectorize.worker.ts", import.meta.url), { type: "module" });
        worker.current = detector;
        detector.onmessage = ({ data }: MessageEvent<Wall[]>) => {
          detector.terminate();
          worker.current = null;
          void generate(data);
        };
        detector.onerror = () => {
          detector.terminate();
          worker.current = null;
          void generate([]);
        };
        const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
        detector.postMessage(pixels, [pixels.data.buffer]);
      } catch {
        worker.current?.terminate();
        worker.current = null;
        void generate([]);
      }
    }).catch((reason) => {
      if (version !== revision.current) return;
      console.error("bti scan render failed", reason);
      setBusy("");
      setError("Не удалось отобразить лист.");
    });
  }

  async function loadFile(file?: File) {
    if (!file || busy) return;
    if ([...drafts.current.values()].some((item) => item.routes.length)
      && !window.confirm("Открыть другой файл? Скачайте трассу текущего плана в DXF, если нужно её сохранить.")) return;
    const version = ++revision.current;
    setError("");
    setBusy("Читаю файл…");
    try {
      const scan = await openScan(file);
      if (version !== revision.current) {
        scan.dispose();
        return;
      }
      source.current?.dispose();
      source.current = scan;
      drafts.current.clear();
      setName(scan.fileName);
      setPages(scan.pages);
      loadSheet(scan, 1, version);
    } catch (reason) {
      if (version !== revision.current) return;
      setBusy("");
      setError(reason instanceof Error ? reason.message : "Не удалось прочитать файл.");
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    void loadFile(event.target.files?.[0]);
    event.target.value = "";
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void loadFile(event.dataTransfer.files[0]);
  }

  return (
    <div className="h-full overflow-auto bg-background p-4 md:p-6">
      <div className="mx-auto max-w-[1680px] space-y-4">
        <input ref={fileInput} type="file" aria-label="Файл плана БТИ" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={onFileChange} />
        {name && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <FileUp size={18} className="shrink-0 text-primary" />
              <span className="truncate text-sm font-medium" title={name}>{name}</span>
            </div>
            <div className="flex items-center gap-3">
              {pages > 1 && <label className="flex items-center gap-2 text-sm">
                Лист
                <select
                  className="h-9 rounded-md border bg-background px-2"
                  value={page}
                  disabled={Boolean(busy)}
                  onChange={(event) => {
                    if (source.current) {
                      setError("");
                      loadSheet(source.current, Number(event.target.value), ++revision.current);
                    }
                  }}
                >
                  {Array.from({ length: pages }, (_, index) => <option key={index} value={index + 1}>{index + 1} из {pages}</option>)}
                </select>
              </label>}
              <Button variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => fileInput.current?.click()}>
                <Upload size={15} /> Другой файл
              </Button>
            </div>
          </div>
        )}
        {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <p>{error}</p>
          {name && !busy && !result && <Button size="sm" variant="outline" onClick={() => {
            if (!source.current) return;
            setError("");
            loadSheet(source.current, page, ++revision.current);
          }}>Повторить распознавание</Button>}
        </div>}
        {busy && (
          <div role="status" className="flex min-h-60 items-center justify-center gap-2 rounded-xl border bg-card text-sm">
            <Loader2 size={18} className="animate-spin text-primary" /> {busy}
          </div>
        )}
        {!busy && !name && (
          <div
            className={`flex min-h-[min(440px,65vh)] flex-col items-center justify-center gap-5 rounded-2xl border border-dashed px-6 py-10 text-center ${dragging ? "border-primary bg-primary/10" : "bg-card"}`}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <div className="rounded-xl bg-primary/10 p-4 text-primary"><FileUp size={30} /></div>
            <div className="space-y-2">
              <h2 className="text-xl font-semibold">Загрузите план БТИ</h2>
              <p className="max-w-sm text-sm text-muted-foreground">Агент подготовит черновик со стенами и проёмами. Нанесите трассу на плане или скачайте черновик для работы в CAD.</p>
            </div>
            <div className="space-y-2">
              <Button onClick={() => fileInput.current?.click()}><Upload size={16} /> Выбрать файл</Button>
              <p className="text-xs text-muted-foreground">Перетащите PDF, PNG или JPEG размером до 30 МБ</p>
            </div>
          </div>
        )}
        {!busy && sheet && result && (
          <BtiRouteEditor
            key={`${name}-${page}`}
            sheet={sheet}
            fileName={pages > 1 ? `${name.replace(/\.[^.]+$/, "")}-лист-${page}` : name.replace(/\.[^.]+$/, "")}
            draft={result.draft}
            redraw={result.redraw}
            routes={result.routes}
            onChange={(routes) => {
              const next = { ...result, routes };
              drafts.current.set(page, next);
              setResult(next);
            }}
          />
        )}
      </div>
    </div>
  );
}
