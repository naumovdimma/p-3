import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?worker&url";
import { scanCanvas, type ScanSource } from "./bti-scan";

GlobalWorkerOptions.workerSrc = workerUrl;

export async function openPdf(file: File): Promise<ScanSource> {
  const loading = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    useWasm: false,
    enableXfa: false,
    maxImageSize: 64_000_000,
  });
  const dispose = () => { void loading.destroy().catch(() => {}); };
  loading.onPassword = () => dispose();
  const pdf = await loading.promise.catch(() => {
    dispose();
    throw new Error("Не удалось открыть PDF. Проверьте файл и снимите пароль, если он установлен.");
  });
  return {
    fileName: file.name,
    pages: pdf.numPages,
    render: async (number) => {
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 2.5 });
      const { canvas, scale } = scanCanvas(viewport.width, viewport.height);
      await page.render({ canvas, viewport: page.getViewport({ scale: 2.5 * scale }), background: "white" }).promise;
      page.cleanup();
      return canvas;
    },
    dispose,
  };
}
