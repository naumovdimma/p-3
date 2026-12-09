export type ScanSource = {
  fileName: string;
  pages: number;
  render: (page: number) => Promise<HTMLCanvasElement>;
  dispose: () => void;
};

export function scanCanvas(width: number, height: number) {
  const scale = Math.min(1, 2000 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  return { canvas, scale };
}

export async function openScan(file: File): Promise<ScanSource> {
  if (file.size > 30 * 1024 * 1024) throw new Error("Выберите файл размером до 30 МБ.");
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
    const { openPdf } = await import("./bti-scan-pdf");
    return openPdf(file);
  }
  if (!/\.(jpe?g|png)$/i.test(file.name) && !["image/jpeg", "image/png"].includes(file.type)) {
    throw new Error("Поддерживаются файлы PDF, PNG и JPEG.");
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("Не удалось открыть изображение."); });
  return {
    fileName: file.name,
    pages: 1,
    render: async () => {
      const { canvas } = scanCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas;
    },
    dispose: () => bitmap.close(),
  };
}
