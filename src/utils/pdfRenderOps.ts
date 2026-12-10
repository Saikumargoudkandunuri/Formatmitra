import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { Document, Packer, Paragraph, HeadingLevel, TextRun, PageBreak } from 'docx';
import * as XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';
import mammoth from 'mammoth';
import { computeTextDiff, stripHtmlToBlocks, bytesToBlob, type DiffSummary } from './toolMath';
import { readPdfMetadata, textBlocksToPdf, tableRowsToPdf } from './pdfLibOps';
import {
  groupPdfTextItemsIntoLines,
  sampleRegionInkAndBgFromRgba,
  type RawPdfTextItem,
} from './sejdaEditorOps';
import type { DetectedPdfTextBlock, SejdaPageState } from './sejdaEditorTypes';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

async function withPdfJsDoc<T>(
  bytes: Uint8Array,
  fn: (doc: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>) => Promise<T>
): Promise<T> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const task = pdfjsLib.getDocument({ data: copy });
  const doc = await task.promise;
  try {
    return await fn(doc);
  } finally {
    await task.destroy();
  }
}

export interface RenderedPagePreview {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export async function renderPdfPageCanvas(
  bytes: Uint8Array,
  pageNumber: number,
  scale = 1.5
): Promise<HTMLCanvasElement> {
  return withPdfJsDoc(bytes, async (doc) => {
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    return canvas;
  });
}

export async function renderPdfThumbnails(
  bytes: Uint8Array,
  scale = 0.45,
  maxPages = 60
): Promise<RenderedPagePreview[]> {
  return withPdfJsDoc(bytes, async (doc) => {
    const count = Math.min(doc.numPages, maxPages);
    const previews: RenderedPagePreview[] = [];
    for (let p = 1; p <= count; p++) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      previews.push({
        pageNumber: p,
        dataUrl: canvas.toDataURL('image/jpeg', 0.78),
        width: viewport.width,
        height: viewport.height,
      });
    }
    return previews;
  });
}

function canvasToBytes(
  canvas: HTMLCanvasElement,
  mime: 'image/jpeg' | 'image/png',
  quality = 0.82
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) return reject(new Error('Failed to encode canvas image.'));
        const ab = await blob.arrayBuffer();
        resolve(new Uint8Array(ab));
      },
      mime,
      quality
    );
  });
}

function applyGrayscaleFilter(canvas: HTMLCanvasElement, contrastBoost = false) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (contrastBoost) {
      lum = Math.max(0, Math.min(255, (lum - 128) * 1.38 + 138));
    }
    data[i] = lum;
    data[i + 1] = lum;
    data[i + 2] = lum;
  }
  ctx.putImageData(imgData, 0, 0);
}

async function buildPdfFromCanvases(
  canvases: { canvas: HTMLCanvasElement; origW: number; origH: number }[],
  quality: number
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const item of canvases) {
    const jpgBytes = await canvasToBytes(item.canvas, 'image/jpeg', quality);
    const img = await out.embedJpg(jpgBytes);
    const page = out.addPage([item.origW, item.origH]);
    page.drawImage(img, { x: 0, y: 0, width: item.origW, height: item.origH });
  }
  return out.save({ useObjectStreams: true });
}

export async function compressPdfLocal(
  bytes: Uint8Array,
  opts: {
    mode: 'preset' | 'target-kb';
    preset?: 'extreme' | 'recommended' | 'high';
    targetKb?: number;
    grayscale?: boolean;
  },
  onProgress?: (pct: number) => void
): Promise<{ bytes: Uint8Array; achievedQuality: number; achievedScale: number }> {
  return withPdfJsDoc(bytes, async (doc) => {
    const numPages = doc.numPages;

    const renderAllAtScale = async (scale: number) => {
      const list: { canvas: HTMLCanvasElement; origW: number; origH: number }[] = [];
      for (let p = 1; p <= numPages; p++) {
        const page = await doc.getPage(p);
        const baseVp = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable.');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
        if (opts.grayscale) applyGrayscaleFilter(canvas, true);
        list.push({ canvas, origW: baseVp.width, origH: baseVp.height });
        onProgress?.(Math.round((p / numPages) * 60));
      }
      return list;
    };

    if (opts.mode === 'preset') {
      const cfg =
        opts.preset === 'extreme'
          ? { scale: 0.95, quality: 0.42 }
          : opts.preset === 'high'
            ? { scale: 1.65, quality: 0.82 }
            : { scale: 1.25, quality: 0.64 };
      const canvases = await renderAllAtScale(cfg.scale);
      const outBytes = await buildPdfFromCanvases(canvases, cfg.quality);
      onProgress?.(100);
      return { bytes: outBytes, achievedQuality: cfg.quality, achievedScale: cfg.scale };
    }

    // Target-KB adaptive optimizer (e.g., 100 KB / 200 KB exam portals)
    const targetBytes = Math.max(15 * 1024, (opts.targetKb ?? 100) * 1024);
    const scales = [1.3, 1.0, 0.78, 0.6, 0.46];
    let bestBytes: Uint8Array | null = null;
    let bestQ = 0.5;
    let bestS = 1.0;

    for (let sIdx = 0; sIdx < scales.length; sIdx++) {
      const scale = scales[sIdx];
      const canvases = await renderAllAtScale(scale);

      // Quick lower-bound check at quality 0.2
      const minAttempt = await buildPdfFromCanvases(canvases, 0.22);
      if (!bestBytes || minAttempt.byteLength < bestBytes.byteLength) {
        bestBytes = minAttempt;
        bestQ = 0.22;
        bestS = scale;
      }

      if (minAttempt.byteLength > targetBytes && sIdx < scales.length - 1) {
        continue;
      }

      // Binary search highest quality <= targetBytes
      let lo = 0.22;
      let hi = 0.92;
      let chosen = minAttempt;
      let chosenQ = 0.22;

      for (let step = 0; step < 5; step++) {
        const mid = (lo + hi) / 2;
        const attempt = await buildPdfFromCanvases(canvases, mid);
        onProgress?.(60 + Math.round(((step + 1) / 5) * 35));
        if (attempt.byteLength <= targetBytes) {
          chosen = attempt;
          chosenQ = mid;
          lo = mid;
        } else {
          hi = mid;
        }
      }
      onProgress?.(100);
      return { bytes: chosen, achievedQuality: Math.round(chosenQ * 100) / 100, achievedScale: scale };
    }

    onProgress?.(100);
    return { bytes: bestBytes ?? bytes, achievedQuality: bestQ, achievedScale: bestS };
  });
}

export async function grayscalePdfLocal(
  bytes: Uint8Array,
  contrastBoost = true,
  scale = 1.6
): Promise<Uint8Array> {
  return withPdfJsDoc(bytes, async (doc) => {
    const list: { canvas: HTMLCanvasElement; origW: number; origH: number }[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      applyGrayscaleFilter(canvas, contrastBoost);
      list.push({ canvas, origW: baseVp.width, origH: baseVp.height });
    }
    return buildPdfFromCanvases(list, 0.82);
  });
}

export async function flattenPdfVisualLocal(bytes: Uint8Array, scale = 1.7): Promise<Uint8Array> {
  return withPdfJsDoc(bytes, async (doc) => {
    const list: { canvas: HTMLCanvasElement; origW: number; origH: number }[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      list.push({ canvas, origW: baseVp.width, origH: baseVp.height });
    }
    return buildPdfFromCanvases(list, 0.88);
  });
}

export async function deskewPdfLocal(
  bytes: Uint8Array,
  angleDeg: number,
  scale = 1.6
): Promise<Uint8Array> {
  return withPdfJsDoc(bytes, async (doc) => {
    const rad = (angleDeg * Math.PI) / 180;
    const list: { canvas: HTMLCanvasElement; origW: number; origH: number }[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale });
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = Math.max(1, Math.round(vp.width));
      srcCanvas.height = Math.max(1, Math.round(vp.height));
      const sctx = srcCanvas.getContext('2d');
      if (!sctx) throw new Error('Canvas unavailable.');
      sctx.fillStyle = '#FFFFFF';
      sctx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
      await page.render({ canvasContext: sctx, viewport: vp, canvas: srcCanvas }).promise;

      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = srcCanvas.width;
      rotCanvas.height = srcCanvas.height;
      const rctx = rotCanvas.getContext('2d');
      if (!rctx) throw new Error('Canvas unavailable.');
      rctx.fillStyle = '#FFFFFF';
      rctx.fillRect(0, 0, rotCanvas.width, rotCanvas.height);
      rctx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
      rctx.rotate(rad);
      rctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);

      list.push({ canvas: rotCanvas, origW: baseVp.width, origH: baseVp.height });
    }
    return buildPdfFromCanvases(list, 0.86);
  });
}

export interface RedactionBox {
  pageIndex: number;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export async function redactPdfPermanentLocal(
  bytes: Uint8Array,
  boxes: RedactionBox[],
  scale = 1.8
): Promise<Uint8Array> {
  return withPdfJsDoc(bytes, async (doc) => {
    const list: { canvas: HTMLCanvasElement; origW: number; origH: number }[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

      const pageBoxes = boxes.filter((b) => b.pageIndex === p - 1);
      ctx.fillStyle = '#000000';
      for (const box of pageBoxes) {
        ctx.fillRect(
          box.xPct * canvas.width,
          box.yPct * canvas.height,
          box.wPct * canvas.width,
          box.hPct * canvas.height
        );
      }
      list.push({ canvas, origW: baseVp.width, origH: baseVp.height });
    }
    return buildPdfFromCanvases(list, 0.9);
  });
}

export async function pdfToImagesLocal(
  bytes: Uint8Array,
  format: 'jpeg' | 'png',
  scale = 2,
  quality = 0.9
): Promise<{
  images: { name: string; blob: Blob; dataUrl: string }[];
  zipBlob: Blob;
}> {
  return withPdfJsDoc(bytes, async (doc) => {
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const ext = format === 'png' ? 'png' : 'jpg';
    const zip = new JSZip();
    const images: { name: string; blob: Blob; dataUrl: string }[] = [];

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

      const dataUrl = canvas.toDataURL(mime, quality);
      const rawBytes = await canvasToBytes(canvas, mime, quality);
      const blob = bytesToBlob(rawBytes, mime);
      const name = `page-${String(p).padStart(2, '0')}.${ext}`;
      zip.file(name, rawBytes);
      images.push({ name, blob, dataUrl });
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    return { images, zipBlob };
  });
}

interface ExtractedLine {
  text: string;
  fontSize: number;
  cells: string[];
}

interface ExtractedPageData {
  pageNumber: number;
  lines: ExtractedLine[];
}

export async function extractStructuredPdfPages(bytes: Uint8Array): Promise<ExtractedPageData[]> {
  return withPdfJsDoc(bytes, async (doc) => {
    const result: ExtractedPageData[] = [];

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      type RawItem = { str: string; x: number; y: number; h: number };
      const items: RawItem[] = [];

      for (const item of content.items) {
        if ('str' in item && item.str.trim()) {
          const tx = item.transform;
          items.push({
            str: item.str,
            x: tx[4],
            y: tx[5],
            h: Math.abs(tx[3]) || Math.abs(tx[0]) || 11,
          });
        }
      }

      // Group items into visual rows by Y coordinate tolerance
      items.sort((a, b) => b.y - a.y || a.x - b.x);
      const rowBuckets: RawItem[][] = [];
      for (const it of items) {
        const bucket = rowBuckets.find((b) => Math.abs(b[0].y - it.y) <= Math.max(4, it.h * 0.45));
        if (bucket) bucket.push(it);
        else rowBuckets.push([it]);
      }

      const lines: ExtractedLine[] = rowBuckets.map((bucket) => {
        bucket.sort((a, b) => a.x - b.x);
        const avgFont = bucket.reduce((sum, x) => sum + x.h, 0) / bucket.length;

        const cells: string[] = [];
        let currentCell = bucket[0].str.trim();
        for (let i = 1; i < bucket.length; i++) {
          const prev = bucket[i - 1];
          const curr = bucket[i];
          const approxPrevEnd = prev.x + prev.str.length * prev.h * 0.52;
          const gap = curr.x - approxPrevEnd;
          if (gap > Math.max(18, avgFont * 1.8)) {
            cells.push(currentCell.trim());
            currentCell = curr.str.trim();
          } else {
            currentCell += (gap > 2 ? ' ' : '') + curr.str.trim();
          }
        }
        cells.push(currentCell.trim());

        return {
          text: bucket.map((b) => b.str.trim()).join(' ').replace(/\s+/g, ' ').trim(),
          fontSize: avgFont,
          cells,
        };
      });

      result.push({ pageNumber: p, lines });
    }
    return result;
  });
}

export async function pdfToWordDocxLocal(
  bytes: Uint8Array,
  opts: { includePageBreaks?: boolean; detectHeadings?: boolean } = {}
): Promise<{ blob: Blob; wordCount: number; pageCount: number }> {
  const pages = await extractStructuredPdfPages(bytes);
  const allFontSizes = pages.flatMap((p) => p.lines.map((l) => l.fontSize));
  const sortedFonts = [...allFontSizes].sort((a, b) => a - b);
  const medianFont = sortedFonts[Math.floor(sortedFonts.length / 2)] || 11;

  const children: Paragraph[] = [];
  let wordCount = 0;

  pages.forEach((page, pIdx) => {
    for (const line of page.lines) {
      if (!line.text) continue;
      wordCount += line.text.split(/\s+/).filter(Boolean).length;

      const isH1 = opts.detectHeadings !== false && line.fontSize >= medianFont * 1.45;
      const isH2 = opts.detectHeadings !== false && !isH1 && line.fontSize >= medianFont * 1.18;

      children.push(
        new Paragraph({
          heading: isH1 ? HeadingLevel.HEADING_1 : isH2 ? HeadingLevel.HEADING_2 : undefined,
          spacing: { after: isH1 ? 180 : isH2 ? 120 : 80 },
          children: [
            new TextRun({
              text: line.text,
              bold: isH1 || isH2,
              size: Math.round(Math.max(18, Math.min(44, line.fontSize * 1.9))),
            }),
          ],
        })
      );
    }
    if (opts.includePageBreaks !== false && pIdx < pages.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });

  if (children.length === 0) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'No selectable text layer was detected in this PDF (it may be an image-only scan).',
          }),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });
  const blob = await Packer.toBlob(doc);
  return { blob, wordCount, pageCount: pages.length };
}

export async function pdfToExcelXlsxLocal(
  bytes: Uint8Array,
  combineSheets = false
): Promise<{ blob: Blob; rowCount: number; sheetCount: number }> {
  const pages = await extractStructuredPdfPages(bytes);
  const wb = XLSX.utils.book_new();
  let totalRows = 0;

  if (combineSheets) {
    const allRows: string[][] = [];
    for (const p of pages) {
      for (const l of p.lines) {
        allRows.push(l.cells);
        totalRows++;
      }
    }
    const ws = XLSX.utils.aoa_to_sheet(allRows.length ? allRows : [['No selectable text found']]);
    XLSX.utils.book_append_sheet(wb, ws, 'All Pages');
  } else {
    pages.forEach((p) => {
      const rows = p.lines.map((l) => l.cells);
      totalRows += rows.length;
      const ws = XLSX.utils.aoa_to_sheet(rows.length ? rows : [['(Empty page)']]);
      XLSX.utils.book_append_sheet(wb, ws, `Page ${p.pageNumber}`);
    });
  }

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  return { blob, rowCount: totalRows, sheetCount: wb.SheetNames.length };
}

export async function pdfToPowerPointPptxLocal(
  bytes: Uint8Array,
  layout: 'LAYOUT_16x9' | 'LAYOUT_4x3' = 'LAYOUT_16x9',
  includeNotes = true
): Promise<{ blob: Blob; slideCount: number }> {
  return withPdfJsDoc(bytes, async (doc) => {
    const pptx = new PptxGenJS();
    pptx.layout = layout;
    const slideW = 10;
    const slideH = layout === 'LAYOUT_16x9' ? 5.625 : 7.5;

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1.75 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const slide = pptx.addSlide();
      const aspect = canvas.width / canvas.height;
      let drawW = slideW;
      let drawH = drawW / aspect;
      if (drawH > slideH) {
        drawH = slideH;
        drawW = drawH * aspect;
      }
      slide.addImage({
        data: dataUrl,
        x: (slideW - drawW) / 2,
        y: (slideH - drawH) / 2,
        w: drawW,
        h: drawH,
      });

      if (includeNotes) {
        const textContent = await page.getTextContent();
        const noteText = textContent.items
          .map((it) => ('str' in it ? it.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (noteText) slide.addNotes(noteText.slice(0, 4000));
      }
    }

    const out = (await pptx.write({ outputType: 'blob' })) as Blob;
    return { blob: out, slideCount: doc.numPages };
  });
}

export async function pdfToTextAndMarkdownLocal(
  bytes: Uint8Array,
  includePageHeaders = true
): Promise<{ plainText: string; markdown: string; wordCount: number; pageCount: number }> {
  const pages = await extractStructuredPdfPages(bytes);
  const allFonts = pages.flatMap((p) => p.lines.map((l) => l.fontSize)).sort((a, b) => a - b);
  const median = allFonts[Math.floor(allFonts.length / 2)] || 11;

  const txtParts: string[] = [];
  const mdParts: string[] = [];
  let wordCount = 0;

  for (const page of pages) {
    if (includePageHeaders) {
      txtParts.push(`--- Page ${page.pageNumber} ---`);
      mdParts.push(`<!-- Page ${page.pageNumber} -->`);
    }
    for (const line of page.lines) {
      if (!line.text) continue;
      wordCount += line.text.split(/\s+/).filter(Boolean).length;
      txtParts.push(line.text);
      if (line.fontSize >= median * 1.45) mdParts.push(`# ${line.text}`);
      else if (line.fontSize >= median * 1.18) mdParts.push(`## ${line.text}`);
      else mdParts.push(line.text);
    }
    txtParts.push('');
    mdParts.push('');
  }

  return {
    plainText: txtParts.join('\n').trim(),
    markdown: mdParts.join('\n\n').trim(),
    wordCount,
    pageCount: pages.length,
  };
}

export async function wordDocxToPdfLocal(
  arrayBuffer: ArrayBuffer,
  opts: { pageSize: 'A4' | 'LETTER'; marginPt: number }
): Promise<Uint8Array> {
  const htmlResult = await mammoth.convertToHtml({ arrayBuffer });
  const blocks = stripHtmlToBlocks(htmlResult.value);
  if (blocks.length === 0) {
    const rawResult = await mammoth.extractRawText({ arrayBuffer });
    return textBlocksToPdf(stripHtmlToBlocks(rawResult.value), {
      pageSize: opts.pageSize,
      marginPt: opts.marginPt,
    });
  }
  return textBlocksToPdf(blocks, {
    pageSize: opts.pageSize,
    marginPt: opts.marginPt,
  });
}

export async function excelToPdfLocal(
  arrayBuffer: ArrayBuffer,
  orientation: 'landscape' | 'portrait' = 'landscape'
): Promise<Uint8Array> {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const sheets = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false }) as string[][];
    return { name, rows };
  });
  return tableRowsToPdf(sheets, orientation);
}

export async function compareTwoPdfsLocal(bufA: Uint8Array, bufB: Uint8Array): Promise<DiffSummary> {
  const [pagesA, pagesB] = await Promise.all([
    extractStructuredPdfPages(bufA),
    extractStructuredPdfPages(bufB),
  ]);
  const linesA = pagesA.flatMap((p) => p.lines.map((l) => l.text));
  const linesB = pagesB.flatMap((p) => p.lines.map((l) => l.text));
  return computeTextDiff(linesA, linesB);
}

export async function extractPdfBundleZipLocal(
  bytes: Uint8Array,
  opts: { includeText: boolean; includeMeta: boolean; includeImages: boolean }
): Promise<{ zipBlob: Blob; pageCount: number; wordCount: number }> {
  const zip = new JSZip();
  const textRes = await pdfToTextAndMarkdownLocal(bytes, true);
  if (opts.includeText) {
    zip.file('extracted-text.txt', textRes.plainText || 'No selectable text detected.');
    zip.file('extracted-document.md', textRes.markdown || '');
  }
  if (opts.includeMeta) {
    const meta = await readPdfMetadata(bytes);
    zip.file(
      'metadata.json',
      JSON.stringify({ ...meta, pageCount: textRes.pageCount, wordCount: textRes.wordCount }, null, 2)
    );
  }
  if (opts.includeImages) {
    const rendered = await pdfToImagesLocal(bytes, 'png', 1.6, 0.92);
    const folder = zip.folder('pages');
    for (const img of rendered.images) {
      folder?.file(img.name, img.blob);
    }
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return { zipBlob, pageCount: textRes.pageCount, wordCount: textRes.wordCount };
}

export async function loadSejdaPdfPagesLocal(
  bytes: Uint8Array,
  scale?: number,
  maxPages = 40
): Promise<{
  pages: SejdaPageState[];
  textBlocks: DetectedPdfTextBlock[];
  extractedFonts: Record<string, Uint8Array>;
}> {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2;
  // Render at high-DPI lossless resolution (~216-240 DPI) so text stays razor-sharp even when zoomed
  const targetScale = scale ?? Math.max(2.5, Math.min(3.0, dpr * 1.45));

  return withPdfJsDoc(bytes, async (doc) => {
    const count = Math.min(doc.numPages, maxPages);
    const pages: SejdaPageState[] = [];
    const textBlocks: DetectedPdfTextBlock[] = [];
    const extractedFonts: Record<string, Uint8Array> = {};

    for (let p = 1; p <= count; p++) {
      const page = await doc.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: targetScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) continue;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

      // Ensure commonObjs font descriptors are resolved
      try {
        await page.getOperatorList();
      } catch {
        // Ignore if operator list already evaluated during render
      }

      const uid = `pg-${p - 1}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      pages.push({
        uid,
        sourcePageIndex: p - 1,
        extraRotation: 0,
        widthPt: baseVp.width,
        heightPt: baseVp.height,
        // Lossless PNG eliminates all JPEG compression fuzz around crisp text strokes
        previewUrl: canvas.toDataURL('image/png'),
      });

      const content = await page.getTextContent();
      const stylesMap = (content.styles || {}) as Record<
        string,
        { fontFamily?: string; ascent?: number; descent?: number }
      >;

      const rawItems: RawPdfTextItem[] = [];
      for (const item of content.items) {
        if ('str' in item && item.str.trim()) {
          const styleEntry = stylesMap[item.fontName] || {};
          let resolvedFontName = item.fontName || '';
          let isBold: boolean | undefined;
          let isItalic: boolean | undefined;
          let loadedCssFontName: string | undefined;
          let embeddedFontKey: string | undefined;

          try {
            if (item.fontName && page.commonObjs.has(item.fontName)) {
              const fontObj = page.commonObjs.get(item.fontName) as
                | {
                    name?: string;
                    loadedName?: string;
                    bold?: boolean;
                    italic?: boolean;
                    data?: Uint8Array;
                  }
                | undefined;
              if (fontObj) {
                if (fontObj.name) resolvedFontName = fontObj.name;
                if (typeof fontObj.bold === 'boolean') isBold = fontObj.bold;
                if (typeof fontObj.italic === 'boolean') isItalic = fontObj.italic;
                if (fontObj.loadedName) loadedCssFontName = fontObj.loadedName;
                if (fontObj.data && fontObj.data.byteLength > 256) {
                  const fKey = `pdf-font-${resolvedFontName || item.fontName}`;
                  if (!extractedFonts[fKey]) {
                    extractedFonts[fKey] = new Uint8Array(fontObj.data);
                  }
                  embeddedFontKey = fKey;
                }
              }
            }
          } catch {
            // Fall back cleanly to style entry
          }

          rawItems.push({
            str: item.str,
            transform: item.transform as number[],
            width: item.width,
            height: item.height,
            fontName: item.fontName,
            resolvedFontName,
            styleFontFamily: styleEntry.fontFamily || '',
            loadedCssFontName,
            isBold,
            isItalic,
            embeddedFontKey,
          });
        }
      }

      const blocks = groupPdfTextItemsIntoLines(
        rawItems,
        baseVp.width,
        baseVp.height,
        uid,
        p - 1
      );

      // Sample exact foreground ink color & exact background color from the lossless high-DPI bitmap!
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const rgba = imgData.data;
      for (const blk of blocks) {
        const sampled = sampleRegionInkAndBgFromRgba(
          rgba,
          canvas.width,
          canvas.height,
          {
            x: blk.xPct * canvas.width,
            y: blk.yPct * canvas.height,
            w: blk.wPct * canvas.width,
            h: blk.hPct * canvas.height,
          },
          blk.colorHex
        );
        blk.colorHex = sampled.colorHex;
        blk.backgroundHex = sampled.backgroundHex;
      }

      textBlocks.push(...blocks);
    }

    return { pages, textBlocks, extractedFonts };
  });
}

