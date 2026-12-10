import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { FileUp, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BtiPlanPreview } from "@/components/bti/BtiPlanPreview";
import { useAuth } from "@/contexts/AuthContext";
import { useBtiWorkspace } from "@/hooks/useBtiWorkspace";

export default function BtiPlansPage() {
  const { user } = useAuth();
  return user ? <BtiWorkspace key={user.id} userId={user.id} /> : null;
}

function BtiWorkspace({ userId }: { userId: number }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const { sheet, result, beforeResult, name, pages, page, busy, error, warning, loadFile, selectPage } = useBtiWorkspace(userId);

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
                  onChange={(event) => selectPage(Number(event.target.value))}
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
        {warning && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">{warning}</p>}
        {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <p>{error}</p>
          {name && !busy && !result && <Button size="sm" variant="outline" onClick={() => selectPage(page, true)}>Повторить распознавание</Button>}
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
              <p className="max-w-sm text-sm text-muted-foreground">Агент подготовит черновик со стенами и проёмами. Скачайте черновик и нанесите трассу в своей CAD-программе.</p>
            </div>
            <div className="space-y-2">
              <Button onClick={() => fileInput.current?.click()}><Upload size={16} /> Выбрать файл</Button>
              <p className="text-xs text-muted-foreground">Перетащите PDF, PNG или JPEG размером до 30 МБ</p>
            </div>
          </div>
        )}
        {!busy && sheet && result && (
          <BtiPlanPreview
            key={`${name}-${page}`}
            sheet={sheet}
            fileName={pages > 1 ? `${name.replace(/\.[^.]+$/, "")}-лист-${page}` : name.replace(/\.[^.]+$/, "")}
            draft={result.draft}
            redraw={result.redraw}
            before={beforeResult}
            onRerun={() => selectPage(page, true, true)}
            busy={Boolean(busy)}
          />
        )}
      </div>
    </div>
  );
}
