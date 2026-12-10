import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  PDFCheckBox,
  PDFTextField,
  PDFDropdown,
} from 'pdf-lib';
import {
  parsePageRangeGroups,
  parsePageIndices,
  formatBatesLabel,
  computeAlternateMixOrder,
  computeNupLayout,
  sanitizeAscii,
  hexToRgbNormalized,
  type TextBlock,
} from './toolMath';

export const PAGE_SIZES: Record<'A4' | 'LETTER' | 'LEGAL' | 'A3', [number, number]> = {
  A4: [595.28, 841.89],
  LETTER: [612, 792],
  LEGAL: [612, 1008],
  A3: [841.89, 1190.55],
};

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

export async function mergePdfs(buffers: Uint8Array[]): Promise<Uint8Array> {
  if (buffers.length < 1) throw new Error('Select at least one PDF to merge.');
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  return merged.save({ useObjectStreams: true });
}

export async function splitPdfByRanges(
  bytes: Uint8Array,
  rangeSpec: string
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const groups = parsePageRangeGroups(rangeSpec, src.getPageCount());
  const outputs: { name: string; bytes: Uint8Array }[] = [];

  for (let i = 0; i < groups.length; i++) {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, groups[i]);
    copied.forEach((p) => out.addPage(p));
    const first = groups[i][0] + 1;
    const last = groups[i][groups[i].length - 1] + 1;
    const label = first === last ? `page-${first}` : `pages-${first}-${last}`;
    outputs.push({
      name: `split-${i + 1}-${label}.pdf`,
      bytes: await out.save({ useObjectStreams: true }),
    });
  }
  return outputs;
}

export async function splitPdfEveryN(
  bytes: Uint8Array,
  everyN: number
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const step = Math.max(1, Math.floor(everyN));
  const outputs: { name: string; bytes: Uint8Array }[] = [];

  for (let start = 0; start < total; start += step) {
    const end = Math.min(total, start + step);
    const indices: number[] = [];
    for (let i = start; i < end; i++) indices.push(i);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, indices);
    copied.forEach((p) => out.addPage(p));
    outputs.push({
      name: `part-${outputs.length + 1}-pages-${start + 1}-${end}.pdf`,
      bytes: await out.save({ useObjectStreams: true }),
    });
  }
  return outputs;
}

export async function splitPdfByMaxBytes(
  bytes: Uint8Array,
  maxBytes: number
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const limit = Math.max(10 * 1024, maxBytes);
  const outputs: { name: string; bytes: Uint8Array }[] = [];

  let currentIndices: number[] = [];
  let lastValidBytes: Uint8Array | null = null;

  for (let i = 0; i < total; i++) {
    const candidateIndices = [...currentIndices, i];
    const candidateDoc = await PDFDocument.create();
    const copied = await candidateDoc.copyPages(src, candidateIndices);
    copied.forEach((p) => candidateDoc.addPage(p));
    const candidateBytes = await candidateDoc.save({ useObjectStreams: true });

    if (candidateBytes.byteLength <= limit || currentIndices.length === 0) {
      currentIndices = candidateIndices;
      lastValidBytes = candidateBytes;
    } else {
      if (lastValidBytes) {
        outputs.push({
          name: `chunk-${outputs.length + 1}-pages-${currentIndices[0] + 1}-${currentIndices[currentIndices.length - 1] + 1}.pdf`,
          bytes: lastValidBytes,
        });
      }
      currentIndices = [i];
      const singleDoc = await PDFDocument.create();
      const [singlePage] = await singleDoc.copyPages(src, [i]);
      singleDoc.addPage(singlePage);
      lastValidBytes = await singleDoc.save({ useObjectStreams: true });
    }
  }

  if (lastValidBytes && currentIndices.length > 0) {
    outputs.push({
      name: `chunk-${outputs.length + 1}-pages-${currentIndices[0] + 1}-${currentIndices[currentIndices.length - 1] + 1}.pdf`,
      bytes: lastValidBytes,
    });
  }
  return outputs;
}

export interface OrganizeInstruction {
  sourceIndex: number;
  extraRotation: number;
}

export async function organizePdfPages(
  bytes: Uint8Array,
  instructions: OrganizeInstruction[]
): Promise<Uint8Array> {
  if (instructions.length === 0) throw new Error('Keep at least one page in the PDF.');
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();

  for (const item of instructions) {
    const [page] = await out.copyPages(src, [item.sourceIndex]);
    if (item.extraRotation) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + item.extraRotation) % 360));
    }
    out.addPage(page);
  }
  return out.save({ useObjectStreams: true });
}

export async function extractPdfPages(bytes: Uint8Array, rangeSpec: string): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const indices = parsePageIndices(rangeSpec, src.getPageCount());
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, indices);
  copied.forEach((p) => out.addPage(p));
  return out.save({ useObjectStreams: true });
}

export async function deletePdfPages(bytes: Uint8Array, rangeSpec: string): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const toRemove = new Set(parsePageIndices(rangeSpec, total));
  const remaining = Array.from({ length: total }, (_, i) => i).filter((i) => !toRemove.has(i));
  if (remaining.length === 0) {
    throw new Error('Cannot delete every page. Keep at least one page.');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, remaining);
  copied.forEach((p) => out.addPage(p));
  return out.save({ useObjectStreams: true });
}

export async function alternateMixPdfs(
  bufA: Uint8Array,
  bufB: Uint8Array,
  step = 1,
  reverseB = false
): Promise<Uint8Array> {
  const docA = await PDFDocument.load(bufA, { ignoreEncryption: true });
  const docB = await PDFDocument.load(bufB, { ignoreEncryption: true });
  const order = computeAlternateMixOrder(docA.getPageCount(), docB.getPageCount(), step, reverseB);

  const out = await PDFDocument.create();
  for (const item of order) {
    const src = item.source === 'a' ? docA : docB;
    const [page] = await out.copyPages(src, [item.index]);
    out.addPage(page);
  }
  return out.save({ useObjectStreams: true });
}

export async function splitPdfInHalf(
  bytes: Uint8Array,
  direction: 'vertical' | 'horizontal' = 'vertical',
  splitRatio = 0.5,
  rtl = false
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const ratio = Math.max(0.25, Math.min(0.75, splitRatio));
  const pages = src.getPages();

  for (let i = 0; i < pages.length; i++) {
    const orig = pages[i];
    const { width, height } = orig.getSize();
    const embedded = await out.embedPage(orig);

    if (direction === 'vertical') {
      const leftW = width * ratio;
      const rightW = width - leftW;
      const halves = rtl
        ? [
            { w: rightW, h: height, x: -leftW, y: 0 },
            { w: leftW, h: height, x: 0, y: 0 },
          ]
        : [
            { w: leftW, h: height, x: 0, y: 0 },
            { w: rightW, h: height, x: -leftW, y: 0 },
          ];
      for (const half of halves) {
        const p = out.addPage([half.w, half.h]);
        p.drawPage(embedded, { x: half.x, y: half.y, width, height });
      }
    } else {
      const topH = height * ratio;
      const bottomH = height - topH;
      // Top half first, then bottom half
      const topPage = out.addPage([width, topH]);
      topPage.drawPage(embedded, { x: 0, y: -bottomH, width, height });
      const bottomPage = out.addPage([width, bottomH]);
      bottomPage.drawPage(embedded, { x: 0, y: 0, width, height });
    }
  }
  return out.save({ useObjectStreams: true });
}

export async function rotatePdfPages(
  bytes: Uint8Array,
  angle: 90 | 180 | 270,
  targetMode: 'all' | 'odd' | 'even' | 'custom' = 'all',
  customRange = ''
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = doc.getPageCount();
  let targets: Set<number>;

  if (targetMode === 'custom' && customRange.trim()) {
    targets = new Set(parsePageIndices(customRange, total));
  } else {
    targets = new Set();
    for (let i = 0; i < total; i++) {
      if (targetMode === 'all') targets.add(i);
      else if (targetMode === 'odd' && i % 2 === 0) targets.add(i);
      else if (targetMode === 'even' && i % 2 === 1) targets.add(i);
    }
  }

  doc.getPages().forEach((page, idx) => {
    if (targets.has(idx)) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + angle) % 360));
    }
  });
  return doc.save({ useObjectStreams: true });
}

export async function cropPdfPages(
  bytes: Uint8Array,
  marginsPct: { top: number; right: number; bottom: number; left: number },
  customRange = ''
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = doc.getPageCount();
  const targets = customRange.trim()
    ? new Set(parsePageIndices(customRange, total))
    : new Set(Array.from({ length: total }, (_, i) => i));

  const t = Math.max(0, Math.min(45, marginsPct.top)) / 100;
  const r = Math.max(0, Math.min(45, marginsPct.right)) / 100;
  const b = Math.max(0, Math.min(45, marginsPct.bottom)) / 100;
  const l = Math.max(0, Math.min(45, marginsPct.left)) / 100;

  doc.getPages().forEach((page, idx) => {
    if (!targets.has(idx)) return;
    const { width, height } = page.getSize();
    const cropX = width * l;
    const cropY = height * b;
    const cropW = Math.max(36, width * (1 - l - r));
    const cropH = Math.max(36, height * (1 - t - b));
    page.setCropBox(cropX, cropY, cropW, cropH);
    page.setMediaBox(cropX, cropY, cropW, cropH);
  });

  return doc.save({ useObjectStreams: true });
}

export async function resizePdfPages(
  bytes: Uint8Array,
  pageSizeKey: 'A4' | 'LETTER' | 'LEGAL' | 'A3',
  marginPt = 18
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const [targetW, targetH] = PAGE_SIZES[pageSizeKey];

  for (const orig of src.getPages()) {
    const embedded = await out.embedPage(orig);
    const { width: origW, height: origH } = orig.getSize();
    const isLandscape = origW > origH;
    const pageW = isLandscape ? targetH : targetW;
    const pageH = isLandscape ? targetW : targetH;
    const availW = Math.max(72, pageW - marginPt * 2);
    const availH = Math.max(72, pageH - marginPt * 2);
    const scale = Math.min(availW / origW, availH / origH);
    const drawW = origW * scale;
    const drawH = origH * scale;

    const newPage = out.addPage([pageW, pageH]);
    newPage.drawPage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }
  return out.save({ useObjectStreams: true });
}

export async function watermarkPdf(
  bytes: Uint8Array,
  opts: {
    text: string;
    fontSize: number;
    opacity: number;
    angle: number;
    colorHex: string;
    tiled: boolean;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const label = sanitizeAscii(opts.text.trim() || 'CONFIDENTIAL');
  const { r, g, b } = hexToRgbNormalized(opts.colorHex);
  const color = rgb(r, g, b);
  const textWidth = font.widthOfTextAtSize(label, opts.fontSize);

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    if (opts.tiled) {
      const stepX = Math.max(180, textWidth + 90);
      const stepY = Math.max(150, opts.fontSize * 4);
      for (let x = 20; x < width; x += stepX) {
        for (let y = 40; y < height; y += stepY) {
          page.drawText(label, {
            x,
            y,
            size: opts.fontSize,
            font,
            color,
            opacity: opts.opacity,
            rotate: degrees(opts.angle),
          });
        }
      }
    } else {
      const rad = (opts.angle * Math.PI) / 180;
      const cx = width / 2 - (textWidth / 2) * Math.cos(rad);
      const cy = height / 2 - (textWidth / 2) * Math.sin(rad);
      page.drawText(label, {
        x: cx,
        y: cy,
        size: opts.fontSize,
        font,
        color,
        opacity: opts.opacity,
        rotate: degrees(opts.angle),
      });
    }
  }
  return doc.save({ useObjectStreams: true });
}

export type StampPosition =
  | 'bottom-center'
  | 'bottom-right'
  | 'bottom-left'
  | 'top-center'
  | 'top-right'
  | 'top-left';

function computeStampCoords(
  position: StampPosition,
  pageW: number,
  pageH: number,
  textW: number,
  fontSize: number,
  margin = 28
): { x: number; y: number } {
  const isTop = position.startsWith('top');
  const y = isTop ? pageH - margin - fontSize : margin;
  if (position.endsWith('left')) return { x: margin, y };
  if (position.endsWith('right')) return { x: Math.max(margin, pageW - margin - textW), y };
  return { x: Math.max(margin, (pageW - textW) / 2), y };
}

export async function addPageNumbersPdf(
  bytes: Uint8Array,
  opts: {
    position: StampPosition;
    format: 'number' | 'of-total' | 'slash';
    startNumber: number;
    skipFirst: boolean;
    fontSize: number;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;

  pages.forEach((page, idx) => {
    if (opts.skipFirst && idx === 0) return;
    const displayNum = opts.startNumber + idx;
    const displayTotal = opts.startNumber + total - 1;
    const label =
      opts.format === 'of-total'
        ? `Page ${displayNum} of ${displayTotal}`
        : opts.format === 'slash'
          ? `${displayNum} / ${displayTotal}`
          : `${displayNum}`;
    const { width, height } = page.getSize();
    const tw = font.widthOfTextAtSize(label, opts.fontSize);
    const { x, y } = computeStampCoords(opts.position, width, height, tw, opts.fontSize);
    page.drawText(label, { x, y, size: opts.fontSize, font, color: rgb(0.18, 0.18, 0.22) });
  });
  return doc.save({ useObjectStreams: true });
}

export async function addHeaderFooterPdf(
  bytes: Uint8Array,
  opts: {
    headerLeft: string;
    headerCenter: string;
    headerRight: string;
    footerLeft: string;
    footerCenter: string;
    footerRight: string;
    fontSize: number;
    skipFirst: boolean;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;

  const resolveTokens = (template: string, pageNum: number) =>
    sanitizeAscii(
      template
        .replace(/\{page\}/gi, String(pageNum))
        .replace(/\{total\}/gi, String(total))
        .trim()
    );

  pages.forEach((page, idx) => {
    if (opts.skipFirst && idx === 0) return;
    const { width, height } = page.getSize();
    const pNum = idx + 1;
    const slots: { pos: StampPosition; text: string }[] = [
      { pos: 'top-left', text: resolveTokens(opts.headerLeft, pNum) },
      { pos: 'top-center', text: resolveTokens(opts.headerCenter, pNum) },
      { pos: 'top-right', text: resolveTokens(opts.headerRight, pNum) },
      { pos: 'bottom-left', text: resolveTokens(opts.footerLeft, pNum) },
      { pos: 'bottom-center', text: resolveTokens(opts.footerCenter, pNum) },
      { pos: 'bottom-right', text: resolveTokens(opts.footerRight, pNum) },
    ];

    for (const slot of slots) {
      if (!slot.text) continue;
      const tw = font.widthOfTextAtSize(slot.text, opts.fontSize);
      const { x, y } = computeStampCoords(slot.pos, width, height, tw, opts.fontSize, 24);
      page.drawText(slot.text, {
        x,
        y,
        size: opts.fontSize,
        font,
        color: rgb(0.22, 0.22, 0.26),
      });
    }
  });
  return doc.save({ useObjectStreams: true });
}

export async function applyBatesNumbering(
  files: { name: string; bytes: Uint8Array }[],
  opts: {
    prefix: string;
    suffix: string;
    startNumber: number;
    digits: number;
    position: StampPosition;
    fontSize: number;
  }
): Promise<{ name: string; bytes: Uint8Array; firstLabel: string; lastLabel: string }[]> {
  let counter = Math.max(0, Math.floor(opts.startNumber));
  const results: { name: string; bytes: Uint8Array; firstLabel: string; lastLabel: string }[] = [];

  for (const file of files) {
    const doc = await PDFDocument.load(file.bytes, { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.CourierBold);
    const pages = doc.getPages();
    let firstLabel = '';
    let lastLabel = '';

    for (const page of pages) {
      const label = sanitizeAscii(formatBatesLabel(opts.prefix, counter, opts.digits, opts.suffix));
      if (!firstLabel) firstLabel = label;
      lastLabel = label;
      const { width, height } = page.getSize();
      const tw = font.widthOfTextAtSize(label, opts.fontSize);
      const { x, y } = computeStampCoords(opts.position, width, height, tw, opts.fontSize, 22);
      page.drawText(label, {
        x,
        y,
        size: opts.fontSize,
        font,
        color: rgb(0.12, 0.12, 0.16),
      });
      counter++;
    }

    const baseName = file.name.replace(/\.pdf$/i, '');
    results.push({
      name: `${baseName}-bates.pdf`,
      bytes: await doc.save({ useObjectStreams: true }),
      firstLabel,
      lastLabel,
    });
  }
  return results;
}

export async function imposeNupPdf(
  bytes: Uint8Array,
  nUp: 2 | 4,
  addBorder = true
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const layout = computeNupLayout(nUp);
  const srcPages = src.getPages();

  for (let i = 0; i < srcPages.length; i += nUp) {
    const sheet = out.addPage([layout.sheetWidth, layout.sheetHeight]);
    const slice = srcPages.slice(i, i + nUp);

    for (let slot = 0; slot < slice.length; slot++) {
      const orig = slice[slot];
      const cell = layout.cells[slot];
      const embedded = await out.embedPage(orig);
      const { width: ow, height: oh } = orig.getSize();
      const scale = Math.min(cell.width / ow, cell.height / oh);
      const drawW = ow * scale;
      const drawH = oh * scale;
      const drawX = cell.x + (cell.width - drawW) / 2;
      const drawY = cell.y + (cell.height - drawH) / 2;

      sheet.drawPage(embedded, { x: drawX, y: drawY, width: drawW, height: drawH });
      if (addBorder) {
        sheet.drawRectangle({
          x: drawX,
          y: drawY,
          width: drawW,
          height: drawH,
          borderWidth: 0.6,
          borderColor: rgb(0.72, 0.72, 0.76),
        });
      }
    }
  }
  return out.save({ useObjectStreams: true });
}

export interface PdfMetadataValues {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

export async function readPdfMetadata(bytes: Uint8Array): Promise<PdfMetadataValues> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
  };
}

export async function updatePdfMetadata(
  bytes: Uint8Array,
  meta: PdfMetadataValues
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  doc.setTitle(meta.title);
  doc.setAuthor(meta.author);
  doc.setSubject(meta.subject);
  doc.setKeywords(
    meta.keywords
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean)
  );
  doc.setCreator(meta.creator);
  doc.setProducer(meta.producer);
  return doc.save({ useObjectStreams: true });
}

export interface DetectedFormField {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown';
  value: string | boolean;
  options?: string[];
}

export async function readPdfFormFields(bytes: Uint8Array): Promise<DetectedFormField[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const form = doc.getForm();
  const fields: DetectedFormField[] = [];

  for (const field of form.getFields()) {
    const name = field.getName();
    if (field instanceof PDFTextField) {
      fields.push({ name, type: 'text', value: field.getText() ?? '' });
    } else if (field instanceof PDFCheckBox) {
      fields.push({ name, type: 'checkbox', value: field.isChecked() });
    } else if (field instanceof PDFDropdown) {
      fields.push({
        name,
        type: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      });
    }
  }
  return fields;
}

export async function fillPdfFormFields(
  bytes: Uint8Array,
  values: Record<string, string | boolean>,
  flatten = false
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const form = doc.getForm();

  for (const field of form.getFields()) {
    const name = field.getName();
    if (!(name in values)) continue;
    const val = values[name];
    if (field instanceof PDFTextField) {
      field.setText(String(val ?? ''));
    } else if (field instanceof PDFCheckBox) {
      if (val) field.check();
      else field.uncheck();
    } else if (field instanceof PDFDropdown && typeof val === 'string' && val) {
      field.select(val);
    }
  }
  if (flatten) {
    form.flatten();
  }
  return doc.save({ useObjectStreams: true });
}

export async function flattenPdfForms(bytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  try {
    doc.getForm().flatten();
  } catch {
    // Document may not contain an AcroForm dictionary; still resave cleanly
  }
  return doc.save({ useObjectStreams: true });
}

export async function repairPdfStructure(bytes: Uint8Array): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, {
    ignoreEncryption: true,
    throwOnInvalidObject: false,
  });
  const rebuilt = await PDFDocument.create();
  const copied = await rebuilt.copyPages(src, src.getPageIndices());
  copied.forEach((p) => rebuilt.addPage(p));
  rebuilt.setProducer('FormatMitra Local PDF Repair');
  return rebuilt.save({ useObjectStreams: true });
}

export async function imagesToPdf(
  items: { bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }[],
  opts: {
    pageSize: 'FIT' | 'A4' | 'LETTER';
    orientation: 'portrait' | 'landscape';
    marginPt: number;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();

  for (const item of items) {
    const img =
      item.mime === 'image/png'
        ? await doc.embedPng(item.bytes)
        : await doc.embedJpg(item.bytes);

    if (opts.pageSize === 'FIT') {
      const page = doc.addPage([img.width + opts.marginPt * 2, img.height + opts.marginPt * 2]);
      page.drawImage(img, {
        x: opts.marginPt,
        y: opts.marginPt,
        width: img.width,
        height: img.height,
      });
    } else {
      const [baseW, baseH] = PAGE_SIZES[opts.pageSize];
      const pageW = opts.orientation === 'landscape' ? baseH : baseW;
      const pageH = opts.orientation === 'landscape' ? baseW : baseH;
      const availW = Math.max(72, pageW - opts.marginPt * 2);
      const availH = Math.max(72, pageH - opts.marginPt * 2);
      const scale = Math.min(availW / img.width, availH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;

      const page = doc.addPage([pageW, pageH]);
      page.drawImage(img, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }
  return doc.save({ useObjectStreams: true });
}

function wrapTextLines(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  fontSize: number,
  maxWidth: number
): string[] {
  const words = sanitizeAscii(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

export async function textBlocksToPdf(
  blocks: TextBlock[],
  opts: {
    title?: string;
    pageSize?: 'A4' | 'LETTER';
    marginPt?: number;
    baseFontSize?: number;
  } = {}
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  if (opts.title) doc.setTitle(opts.title);
  doc.setCreator('FormatMitra');

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [pageW, pageH] = PAGE_SIZES[opts.pageSize ?? 'A4'];
  const margin = opts.marginPt ?? 50;
  const maxWidth = pageW - margin * 2;
  const baseSize = opts.baseFontSize ?? 11;

  let page = doc.addPage([pageW, pageH]);
  let cursorY = pageH - margin;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < margin) {
      page = doc.addPage([pageW, pageH]);
      cursorY = pageH - margin;
    }
  };

  for (const block of blocks) {
    const isH1 = block.type === 'h1';
    const isH2 = block.type === 'h2';
    const isLi = block.type === 'li';
    const font = isH1 || isH2 ? bold : regular;
    const size = isH1 ? baseSize + 8 : isH2 ? baseSize + 3 : baseSize;
    const lineHeight = size * 1.45;
    const indent = isLi ? 16 : 0;
    const prefix = isLi ? '- ' : '';
    const wrapped = wrapTextLines(`${prefix}${block.text}`, font, size, maxWidth - indent);

    if (isH1 || isH2) {
      cursorY -= 6;
    }

    for (const line of wrapped) {
      ensureSpace(lineHeight);
      page.drawText(line, {
        x: margin + indent,
        y: cursorY - size,
        size,
        font,
        color: isH1 ? rgb(0.06, 0.06, 0.08) : rgb(0.16, 0.16, 0.2),
      });
      cursorY -= lineHeight;
    }
    cursorY -= isH1 ? 10 : 6;
  }

  return doc.save({ useObjectStreams: true });
}

export async function tableRowsToPdf(
  sheets: { name: string; rows: string[][] }[],
  orientation: 'landscape' | 'portrait' = 'landscape'
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [a4W, a4H] = PAGE_SIZES.A4;
  const pageW = orientation === 'landscape' ? a4H : a4W;
  const pageH = orientation === 'landscape' ? a4W : a4H;
  const margin = 36;
  const usableW = pageW - margin * 2;

  for (const sheet of sheets) {
    const rows = sheet.rows.filter((r) => r.some((cell) => String(cell ?? '').trim() !== ''));
    if (rows.length === 0) continue;
    const colCount = Math.min(
      12,
      Math.max(1, ...rows.map((r) => r.length))
    );
    const colW = usableW / colCount;
    const rowH = 20;

    let page = doc.addPage([pageW, pageH]);
    let y = pageH - margin;

    const drawSheetHeader = () => {
      page.drawText(sanitizeAscii(sheet.name), {
        x: margin,
        y: y - 14,
        size: 13,
        font: bold,
        color: rgb(0.06, 0.06, 0.08),
      });
      y -= 26;
    };

    drawSheetHeader();

    rows.forEach((row, rIdx) => {
      if (y - rowH < margin) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - margin;
        drawSheetHeader();
      }
      const isHeader = rIdx === 0;
      if (isHeader) {
        page.drawRectangle({
          x: margin,
          y: y - rowH,
          width: usableW,
          height: rowH,
          color: rgb(0.94, 0.94, 0.96),
        });
      } else if (rIdx % 2 === 0) {
        page.drawRectangle({
          x: margin,
          y: y - rowH,
          width: usableW,
          height: rowH,
          color: rgb(0.985, 0.985, 0.99),
        });
      }

      for (let c = 0; c < colCount; c++) {
        const raw = sanitizeAscii(String(row[c] ?? '')).trim();
        const font = isHeader ? bold : regular;
        const size = isHeader ? 8.5 : 8;
        let text = raw;
        while (text.length > 3 && font.widthOfTextAtSize(text, size) > colW - 8) {
          text = text.slice(0, -2) + '…';
        }
        page.drawText(text.replace('…', '...'), {
          x: margin + c * colW + 4,
          y: y - rowH + 6,
          size,
          font,
          color: rgb(0.12, 0.12, 0.16),
        });
      }

      page.drawLine({
        start: { x: margin, y: y - rowH },
        end: { x: margin + usableW, y: y - rowH },
        thickness: 0.4,
        color: rgb(0.84, 0.84, 0.88),
      });
      y -= rowH;
    });
  }

  if (doc.getPageCount() === 0) {
    const p = doc.addPage([pageW, pageH]);
    p.drawText('Empty spreadsheet', { x: margin, y: pageH - margin - 14, size: 12, font: regular });
  }
  return doc.save({ useObjectStreams: true });
}

export interface PdfVisualAnnotation {
  pageIndex: number; // 0-based
  type: 'text' | 'highlight' | 'whiteout' | 'rect' | 'signature';
  // Normalized coordinates (0..1 relative to page width & height from top-left)
  xPct: number;
  yPct: number;
  wPct?: number;
  hPct?: number;
  text?: string;
  fontSize?: number;
  colorHex?: string;
  pngBytes?: Uint8Array;
}

export async function embedAnnotationsToPdf(
  bytes: Uint8Array,
  annotations: PdfVisualAnnotation[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();

  for (const ann of annotations) {
    const page = pages[ann.pageIndex];
    if (!page) continue;
    const { width, height } = page.getSize();
    const pdfX = ann.xPct * width;

    if (ann.type === 'text' && ann.text) {
      const size = ann.fontSize ?? 14;
      const pdfY = height - ann.yPct * height - size;
      const { r, g, b } = hexToRgbNormalized(ann.colorHex ?? '#09090B');
      page.drawText(sanitizeAscii(ann.text), {
        x: pdfX,
        y: pdfY,
        size,
        font,
        color: rgb(r, g, b),
      });
    } else if (ann.type === 'highlight' || ann.type === 'whiteout' || ann.type === 'rect') {
      const w = (ann.wPct ?? 0.25) * width;
      const h = (ann.hPct ?? 0.04) * height;
      const pdfY = height - ann.yPct * height - h;
      const { r, g, b } = hexToRgbNormalized(
        ann.type === 'whiteout' ? '#FFFFFF' : ann.colorHex ?? '#FDE047'
      );
      page.drawRectangle({
        x: pdfX,
        y: pdfY,
        width: w,
        height: h,
        color: rgb(r, g, b),
        opacity: ann.type === 'highlight' ? 0.42 : 1,
      });
    } else if (ann.type === 'signature' && ann.pngBytes) {
      const png = await doc.embedPng(ann.pngBytes);
      const w = (ann.wPct ?? 0.26) * width;
      const h = (w / png.width) * png.height;
      const pdfY = height - ann.yPct * height - h;
      page.drawImage(png, { x: pdfX, y: pdfY, width: w, height: h });
    }
  }
  return doc.save({ useObjectStreams: true });
}
