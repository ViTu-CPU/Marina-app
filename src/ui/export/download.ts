/** Browser download and file-open helpers. */
import type Konva from 'konva';

export function downloadText(filename: string, text: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  downloadUrl(filename, url);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadUrl(filename: string, url: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** A file name without characters that file systems reject. */
export const safeFileName = (name: string): string => name.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-') || 'marina';

let stage: Konva.Stage | null = null;

/** The canvas registers its stage here so that the toolbar can export it. */
export const registerStage = (s: Konva.Stage | null): void => {
  stage = s;
};

/**
 * PNG of the canvas as currently shown, at twice the screen resolution. The scale bar is drawn on the
 * canvas, and the disclaimer is drawn into the image only (UI_REVIEW 11).
 */
export function exportPng(filename: string): boolean {
  if (!stage) return false;
  downloadUrl(filename, stageImage(stage));
  return true;
}

/** The canvas as shown, as a PNG data URL at twice the screen resolution; null without a canvas. */
export const canvasImage = (): string | null => (stage ? stageImage(stage) : null);

/** Konva name of the canvas nodes drawn only into exported images (UI_REVIEW 11: the disclaimer). */
export const EXPORT_ONLY = 'export-only';

/** A PNG data URL of the stage with its export-only nodes shown for the moment of the snapshot. */
export function stageImage(s: Pick<Konva.Stage, 'find' | 'toDataURL'>): string {
  const nodes = s.find(`.${EXPORT_ONLY}`);
  nodes.forEach((n) => n.show());
  try {
    return s.toDataURL({ pixelRatio: 2, mimeType: 'image/png' });
  } finally {
    nodes.forEach((n) => n.hide());
  }
}

/**
 * Prints an HTML document from a hidden frame (U24): the browser's print dialog, where the
 * user can choose "Save as PDF". The frame stays until the next print.
 */
export function printHtml(html: string): void {
  document.querySelector('iframe[data-testid="report-frame"]')?.remove();
  const frame = document.createElement('iframe');
  frame.setAttribute('data-testid', 'report-frame');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();
  const images = [...doc.images];
  void Promise.all(images.map((img) => (img.complete ? Promise.resolve() : new Promise((r) => img.addEventListener('load', r, { once: true })))))
    .then(() => frame.contentWindow?.print());
}

export const readFileAsText = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsText(file);
  });

export const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(file);
  });

export const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The image could not be read.'));
    image.src = url;
  });

/** Save bytes (e.g. an .xlsx workbook) as a file. */
export function downloadBytes(filename: string, bytes: Uint8Array, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeType }));
  downloadUrl(filename, url);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const readFileAsBytes = (file: File): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsArrayBuffer(file);
  });

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const isCoarsePointer = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

/**
 * U47: where a report goes. Call it in the click handler, before any `await`: on a touch device
 * (a coarse pointer) it opens a tab at once, while the browser still counts the tap as the user's
 * (a tab opened later is blocked as a popup); `show` then writes the report there with a fixed
 * "Print / Save as PDF" button, hidden in print. Elsewhere, or when the tab was blocked, `show`
 * prints from the hidden frame (U24) as before.
 */
export function reportTarget(label: string, preparing: string): { show(html: string): void; fail(): void } {
  const tab = isCoarsePointer() ? window.open('', '_blank') : null;
  if (!tab) return { show: printHtml, fail: () => undefined };
  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const write = (html: string) => {
    const doc = tab.document;
    doc.open();
    doc.write(html);
    doc.close();
  };
  // The tab comes to the front at once: say what it is waiting for (the maps take up to 20 s).
  write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="font:16px system-ui,sans-serif;padding:24px;color:#334155">${esc(preparing)}</body></html>`);
  return {
    show(html: string) {
      // Closed by the user meanwhile: print from the frame instead of losing the report.
      if (tab.closed) {
        printHtml(html);
        return;
      }
      const button = `<style>@media print{.report-print{display:none!important}}</style><div class="report-print" style="position:fixed;top:8px;right:8px;z-index:10"><button type="button" data-testid="report-print" onclick="window.print()" style="font:16px system-ui,sans-serif;padding:10px 16px;border-radius:6px;border:1px solid #0369a1;background:#0369a1;color:#fff">${esc(label)}</button></div>`;
      const end = html.lastIndexOf('</body>');
      write(end >= 0 ? html.slice(0, end) + button + html.slice(end) : html + button);
      tab.focus();
    },
    fail() {
      tab.close();
    },
  };
}
