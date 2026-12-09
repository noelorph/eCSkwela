import { useEffect, useId, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";
import { buttonClass } from "@/src/components/ui/button";
import { Dialog, DialogActions } from "@/src/components/ui/dialog";
import { downloadImportOriginal } from "../api/download-import-original";
import { ImportRecovery } from "./import-feedback";

const imageDecoders = new Map([
  ["openjpeg.wasm", new URL("pdfjs-dist/wasm/openjpeg.wasm", import.meta.url)],
  ["jbig2.wasm", new URL("pdfjs-dist/wasm/jbig2.wasm", import.meta.url)],
]);

class PdfBinaryData {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const url = imageDecoders.get(filename);
    if (!url) throw new Error("Unknown PDF resource.");
    const response = await fetch(url);
    if (!response.ok) throw new Error("PDF decoder is unavailable.");
    return new Uint8Array(await response.arrayBuffer());
  }
}

export function OriginalPdfPage({ fileId, pageNumber, onClose }: {
  fileId: string;
  pageNumber: number;
  onClose: () => void;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    let loading: PDFDocumentLoadingTask | undefined;
    let rendering: RenderTask | undefined;
    const element = canvas.current;
    dialog.current?.showModal();

    async function renderPage(target: HTMLCanvasElement) {
      const original = await downloadImportOriginal(fileId, controller.signal);
      if (controller.signal.aborted) return;
      if (original.status === "unavailable") {
        setError(original.trouble.message);
        return;
      }
      const pdf = await import("pdfjs-dist");
      const data = new Uint8Array(await original.blob.arrayBuffer());
      if (controller.signal.aborted) return;
      pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const options = {
        data, enableXfa: false, maxImageSize: 16_000_000,
        stopAtErrors: true, useWorkerFetch: false, BinaryDataFactory: PdfBinaryData,
      };
      loading = pdf.getDocument(options);
      const document = await loading.promise;
      if (pageNumber < 1 || pageNumber > document.numPages) {
        setError("This page is missing from the original PDF.");
        return;
      }
      const page = await document.getPage(pageNumber);
      if (controller.signal.aborted) return;
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1440 / Math.max(size.width, size.height) });
      target.width = Math.ceil(viewport.width);
      target.height = Math.ceil(viewport.height);
      rendering = page.render({ canvas: target, viewport });
      await rendering.promise;
      if (!controller.signal.aborted) setReady(true);
    }

    if (element) void renderPage(element).catch(() => {
      if (!controller.signal.aborted) setError("This page could not be opened. Try downloading the original.");
    });
    return () => {
      controller.abort();
      rendering?.cancel();
      if (loading) void loading.destroy().catch(() => {});
      if (element) {
        element.width = 0;
        element.height = 0;
      }
    };
  }, [fileId, pageNumber]);

  return (
    <Dialog ref={dialog} aria-labelledby={title} onClose={onClose}>
      <h3 id={title} className="text-lg font-semibold">Original PDF · Page {pageNumber}</h3>
      {error ? <ImportRecovery trouble={{ message: error }} />
        : !ready && <p role="status">Opening original page…</p>}
      <canvas ref={canvas} hidden={!ready} role="img" aria-label={`Page ${pageNumber} of the original PDF`}
        className="h-auto max-w-full" />
      <DialogActions>
        <button type="button" className={buttonClass} data-variant="secondary"
          onClick={() => dialog.current?.close()}>Close original</button>
      </DialogActions>
    </Dialog>
  );
}
