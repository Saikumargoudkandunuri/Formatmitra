import { PDFDocument, PDFName, PDFString, StandardFonts, degrees, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type {
  DetectedPdfTextBlock,
  SejdaFontFamily,
  SejdaOverlayObject,
  SejdaPageState,
} from './sejdaEditorTypes';

export interface RawPdfTextItem {
  str: string;
  /** PDF transform matrix [a, b, c, d, tx, ty] */
  transform: number[];
  width: number;
  height: number;
  fontName?: string;
  /** Real PostScript font name resolved via page.commonObjs (e.g. "ABCDEF+Helvetica-Bold") */
  resolvedFontName?: string;
  /** Fallback CSS family from pdf.js textContent.styles */
  styleFontFamily?: string;
  /** Loaded CSS @font-face name registered by pdf.js if full font */
  loadedCssFontName?: string;
  /** Explicit bold/italic flags from pdf.js commonObjs font descriptor */
  isBold?: boolean;
  isItalic?: boolean;
  /** Exact fill color hex resolved from PDF operator stream if available */
  colorHex?: string;
  /** Optional key into extracted embedded font bytes */
  embeddedFontKey?: string;
}

export interface ParsedPdfFontInfo {
  fontFamily: SejdaFontFamily;
  bold: boolean;
  italic: boolean;
  originalFontName: string;
  cssFontFamily: string;
}

export function rgbBytesToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbFloatsToHex(r: number, g: number, b: number): string {
  // Handle both 0..1 normalized PDF floats and 0..255 byte values
  const scale = r <= 1 && g <= 1 && b <= 1 ? 255 : 1;
  return rgbBytesToHex(r * scale, g * scale, b * scale);
}

export function cmykFloatsToHex(c: number, m: number, y: number, k: number): string {
  const r = 255 * (1 - c) * (1 - k);
  const g = 255 * (1 - m) * (1 - k);
  const b = 255 * (1 - y) * (1 - k);
  return rgbBytesToHex(r, g, b);
}

/**
 * Parses real PostScript / PDF font names (e.g. "ABCDEF+TimesNewRomanPS-BoldItalicMT",
 * "Helvetica-Bold", "Calibri-Light", "CourierNewPSMT") into exact StandardFont category,
 * weight/slant flags, clean display label, and closest browser CSS font stack.
 */
export function parsePdfFontMetadata(
  rawPostScriptName = '',
  styleFontFamily = '',
  explicitBold?: boolean,
  explicitItalic?: boolean,
  loadedCssFontName?: string
): ParsedPdfFontInfo {
  // Strip 6-letter PDF subset prefix like "XZYQWE+"
  const stripped = rawPostScriptName.replace(/^[A-Z]{6}\+/, '').trim();
  const combined = `${stripped} ${styleFontFamily}`.toLowerCase();

  const isMono =
    combined.includes('courier') ||
    combined.includes('mono') ||
    combined.includes('consolas') ||
    combined.includes('menlo') ||
    combined.includes('inconsolata') ||
    combined.includes('fira code') ||
    combined.includes('jetbrains');

  const isSerif =
    !isMono &&
    (combined.includes('times') ||
      combined.includes('serif') && !combined.includes('sans-serif') && !combined.includes('sans') ||
      combined.includes('georgia') ||
      combined.includes('garamond') ||
      combined.includes('cambria') ||
      combined.includes('palatino') ||
      combined.includes('merriweather') ||
      combined.includes('bookman') ||
      combined.includes('century') ||
      combined.includes('minion') ||
      combined.includes('caslon') ||
      combined.includes('baskerville'));

  const fontFamily: SejdaFontFamily = isMono ? 'Courier' : isSerif ? 'TimesRoman' : 'Helvetica';

  const bold =
    explicitBold === true ||
    /(?:^|[-_,\s])(bold|bd|blk|black|heavy|semibold|demibold|demi|extrabold|medi(?:um)?)(?:$|[-_,\s]|mt|ps|it)/i.test(
      stripped
    ) ||
    stripped.toLowerCase().includes('bold');

  const italic =
    explicitItalic === true ||
    /(?:^|[-_,\s])(italic|ital|oblique|obl|slanted)(?:$|[-_,\s]|mt|ps)/i.test(stripped) ||
    stripped.toLowerCase().includes('italic') ||
    stripped.toLowerCase().includes('oblique');

  // Extract clean base family name for CSS matching (e.g. "Roboto-Bold" -> "Roboto")
  const baseFamilyClean = stripped
    .replace(/(PS)?(-|_)?(Bold|Italic|Oblique|Regular|Medium|SemiBold|Light|Thin|Black|Roman|MT|Std|Pro|Com)+$/gi, '')
    .replace(/[-_]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();

  const fallbackStack =
    fontFamily === 'TimesRoman'
      ? '"Times New Roman", Times, Georgia, serif'
      : fontFamily === 'Courier'
        ? '"Courier New", Courier, monospace'
        : 'Helvetica, Arial, "Liberation Sans", sans-serif';

  const isOpaquePdfJsId = /^(?:g[\s_]?d\d+[\s_]?f\d+|f\d+)$/i.test(baseFamilyClean);
  const cssParts: string[] = [];
  // Prefer the real base family (e.g., "Arial", "Georgia", "Roboto") and only use pdf.js loaded face as secondary fallback
  // because PDF subset fonts often miss newly typed letters!
  if (baseFamilyClean && baseFamilyClean.length > 1 && !isOpaquePdfJsId) {
    cssParts.push(`"${baseFamilyClean}"`);
  }
  if (loadedCssFontName && !cssParts.includes(`"${loadedCssFontName}"`)) {
    cssParts.push(`"${loadedCssFontName}"`);
  }
  cssParts.push(fallbackStack);

  const friendlyBase =
    baseFamilyClean && !isOpaquePdfJsId
      ? baseFamilyClean
      : fontFamily === 'TimesRoman'
        ? 'Times Roman'
        : fontFamily === 'Courier'
          ? 'Courier'
          : 'Helvetica';

  const weightLabel = [bold ? 'Bold' : '', italic ? 'Italic' : ''].filter(Boolean).join(' ');
  const originalFontName = weightLabel ? `${friendlyBase} ${weightLabel}` : friendlyBase;

  return {
    fontFamily,
    bold,
    italic,
    originalFontName,
    cssFontFamily: cssParts.join(', '),
  };
}

/**
 * Pure pixel sampler that inspects an RGBA bitmap around & inside a text block's bounding box:
 * - Outer 2px perimeter ring -> exact background color (handles white paper, shaded cards, dark headers)
 * - Interior highest-contrast ink cluster -> exact true foreground ink color (skipping anti-aliased edge grays)
 */
export function sampleRegionInkAndBgFromRgba(
  rgba: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  boxPx: { x: number; y: number; w: number; h: number },
  fallbackInkHex = '#111827'
): { colorHex: string; backgroundHex: string } {
  const x0 = Math.max(0, Math.min(imgW - 1, Math.floor(boxPx.x)));
  const y0 = Math.max(0, Math.min(imgH - 1, Math.floor(boxPx.y)));
  const x1 = Math.max(x0 + 1, Math.min(imgW, Math.ceil(boxPx.x + boxPx.w)));
  const y1 = Math.max(y0 + 1, Math.min(imgH, Math.ceil(boxPx.y + boxPx.h)));

  // 1. Sample 2px halo ring outside the box to determine exact background color (quantized mode)
  const bgBuckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  const addBgSample = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= imgW || py >= imgH) return;
    const idx = (py * imgW + px) * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const key = `${r >> 3},${g >> 3},${b >> 3}`;
    const prev = bgBuckets.get(key);
    if (prev) {
      prev.count++;
      prev.r += r;
      prev.g += g;
      prev.b += b;
    } else {
      bgBuckets.set(key, { count: 1, r, g, b });
    }
  };

  const halo = 2;
  const stepX = Math.max(1, Math.floor((x1 - x0) / 48));
  for (let x = Math.max(0, x0 - halo); x < Math.min(imgW, x1 + halo); x += stepX) {
    addBgSample(x, Math.max(0, y0 - halo));
    addBgSample(x, Math.min(imgH - 1, y1 + halo));
  }
  const stepY = Math.max(1, Math.floor((y1 - y0) / 24));
  for (let y = y0; y < y1; y += stepY) {
    addBgSample(Math.max(0, x0 - halo), y);
    addBgSample(Math.min(imgW - 1, x1 + halo), y);
  }

  let bgR = 255;
  let bgG = 255;
  let bgB = 255;
  let bestBgCount = 0;
  for (const bucket of bgBuckets.values()) {
    if (bucket.count > bestBgCount) {
      bestBgCount = bucket.count;
      bgR = Math.round(bucket.r / bucket.count);
      bgG = Math.round(bucket.g / bucket.count);
      bgB = Math.round(bucket.b / bucket.count);
    }
  }
  const backgroundHex = rgbBytesToHex(bgR, bgG, bgB);

  // 2. Sample interior pixels and collect high-contrast foreground ink pixels
  const candidates: { dist: number; r: number; g: number; b: number }[] = [];
  const inStepX = Math.max(1, Math.floor((x1 - x0) / 96));
  const inStepY = Math.max(1, Math.floor((y1 - y0) / 36));
  for (let y = y0; y < y1; y += inStepY) {
    for (let x = x0; x < x1; x += inStepX) {
      const idx = (y * imgW + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const dr = r - bgR;
      const dg = g - bgG;
      const db = b - bgB;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist > 36) {
        candidates.push({ dist, r, g, b });
      }
    }
  }

  if (candidates.length === 0) {
    return { colorHex: fallbackInkHex, backgroundHex };
  }

  // Sort by contrast distance descending; take the top 15% purest core glyph pixels (avoids anti-aliased fringe)
  candidates.sort((a, b) => b.dist - a.dist);
  const topCount = Math.max(1, Math.min(40, Math.ceil(candidates.length * 0.18)));
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (let i = 0; i < topCount; i++) {
    sumR += candidates[i].r;
    sumG += candidates[i].g;
    sumB += candidates[i].b;
  }
  const colorHex = rgbBytesToHex(sumR / topCount, sumG / topCount, sumB / topCount);

  return { colorHex, backgroundHex };
}

/**
 * Groups raw pdf.js text runs on a page into clean editable horizontal text blocks
 * with exact baseline coordinates, font metadata, and ink/background colors.
 */
export function groupPdfTextItemsIntoLines(
  rawItems: RawPdfTextItem[],
  pageWidthPt: number,
  pageHeightPt: number,
  pageUid: string,
  sourcePageIndex: number
): DetectedPdfTextBlock[] {
  if (pageWidthPt <= 0 || pageHeightPt <= 0) return [];

  interface PositionedRun {
    str: string;
    x: number;
    yBottom: number; // PDF coordinate from bottom
    w: number;
    h: number;
    resolvedFontName: string;
    styleFontFamily: string;
    loadedCssFontName?: string;
    isBold?: boolean;
    isItalic?: boolean;
    colorHex?: string;
    embeddedFontKey?: string;
  }

  const runs: PositionedRun[] = [];
  for (const item of rawItems) {
    if (!item.str || !item.str.trim()) continue;
    const tx = item.transform;
    if (!tx || tx.length < 6) continue;
    const fontH = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || item.height || 11);
    const estW = item.width > 0 ? item.width : item.str.length * fontH * 0.52;
    runs.push({
      str: item.str,
      x: tx[4],
      yBottom: tx[5],
      w: estW,
      h: fontH,
      resolvedFontName: item.resolvedFontName || item.fontName || '',
      styleFontFamily: item.styleFontFamily || '',
      loadedCssFontName: item.loadedCssFontName,
      isBold: item.isBold,
      isItalic: item.isItalic,
      colorHex: item.colorHex,
      embeddedFontKey: item.embeddedFontKey,
    });
  }

  // Sort top-to-bottom (higher yBottom first), then left-to-right
  runs.sort((a, b) => b.yBottom - a.yBottom || a.x - b.x);

  // Cluster runs sharing the same visual baseline
  const rowClusters: PositionedRun[][] = [];
  for (const run of runs) {
    const cluster = rowClusters.find(
      (c) => Math.abs(c[0].yBottom - run.yBottom) <= Math.max(3.2, Math.min(c[0].h, run.h) * 0.4)
    );
    if (cluster) cluster.push(run);
    else rowClusters.push([run]);
  }

  const blocks: DetectedPdfTextBlock[] = [];
  let counter = 0;

  for (const row of rowClusters) {
    row.sort((a, b) => a.x - b.x);

    // Split a visual row into separate editable segments if there is a wide column gap OR significant style change
    const segments: PositionedRun[][] = [[row[0]]];
    for (let i = 1; i < row.length; i++) {
      const prev = row[i - 1];
      const curr = row[i];
      const prevEnd = prev.x + prev.w;
      const gap = curr.x - prevEnd;
      const maxInlineGap = Math.max(20, Math.max(prev.h, curr.h) * 2.1);
      const sizeJump = Math.abs(curr.h - prev.h) > Math.max(2, prev.h * 0.22);
      if (gap > maxInlineGap || sizeJump) {
        segments.push([curr]);
      } else {
        segments[segments.length - 1].push(curr);
      }
    }

    for (const seg of segments) {
      let mergedText = seg[0].str;
      for (let i = 1; i < seg.length; i++) {
        const prev = seg[i - 1];
        const curr = seg[i];
        const gap = curr.x - (prev.x + prev.w);
        const needsSpace =
          gap > Math.max(1.4, prev.h * 0.14) &&
          !mergedText.endsWith(' ') &&
          !curr.str.startsWith(' ');
        mergedText += (needsSpace ? ' ' : '') + curr.str;
      }
      const cleanText = mergedText.replace(/\s+/g, ' ').trim();
      if (!cleanText) continue;

      const minX = Math.min(...seg.map((s) => s.x));
      const maxX = Math.max(...seg.map((s) => s.x + s.w));
      const avgFontH = seg.reduce((s, r) => s + r.h, 0) / seg.length;
      const baselineY = seg.reduce((s, r) => s + r.yBottom, 0) / seg.length;

      // Exact unpadded text start & baseline for pixel-faithful editing
      const textStartXPct = Math.max(0, Math.min(0.98, minX / pageWidthPt));
      const baselineYPct = Math.max(0.01, Math.min(0.99, (pageHeightPt - baselineY) / pageHeightPt));

      // Tight bounding box for hover highlight & clean background coverup
      const padX = Math.max(1.5, avgFontH * 0.1);
      const boxTopPdf = baselineY + avgFontH * 0.92;
      const boxBottomPdf = baselineY - avgFontH * 0.25;
      const boxHeightPt = Math.max(avgFontH * 1.18, boxTopPdf - boxBottomPdf);
      const boxWidthPt = Math.max(12, maxX - minX + padX * 2);

      const xPct = Math.max(0, Math.min(0.98, (minX - padX) / pageWidthPt));
      const yPct = Math.max(0, Math.min(0.98, (pageHeightPt - boxTopPdf) / pageHeightPt));
      const wPct = Math.max(0.018, Math.min(1 - xPct, boxWidthPt / pageWidthPt));
      const hPct = Math.max(0.012, Math.min(1 - yPct, boxHeightPt / pageHeightPt));

      // Pick dominant run (longest string) for font metadata
      const dominant = seg.reduce((best, r) => (r.str.length > best.str.length ? r : best), seg[0]);
      const parsedFont = parsePdfFontMetadata(
        dominant.resolvedFontName,
        dominant.styleFontFamily,
        dominant.isBold,
        dominant.isItalic,
        dominant.loadedCssFontName
      );

      blocks.push({
        id: `blk-${sourcePageIndex}-${counter++}`,
        pageUid,
        sourcePageIndex,
        originalText: cleanText,
        xPct,
        yPct,
        wPct,
        hPct,
        textStartXPct,
        baselineYPct,
        fontSizePt: Math.max(6, Math.min(64, Math.round(avgFontH * 10) / 10)),
        ...parsedFont,
        colorHex: dominant.colorHex || '#111827',
        backgroundHex: '#FFFFFF',
        embeddedFontKey: dominant.embeddedFontKey,
      });
    }
  }

  return blocks;
}

/**
 * Pure Find & Replace across existing detected PDF text blocks AND user-created text objects.
 * Preserves EVERY original font, baseline, ink color, and background color automatically.
 */
export function findAndReplaceTextInDocument(
  detectedBlocks: DetectedPdfTextBlock[],
  existingObjects: SejdaOverlayObject[],
  findQuery: string,
  replaceWith: string,
  matchCase = false
): { nextObjects: SejdaOverlayObject[]; replacedCount: number } {
  const needle = findQuery;
  if (!needle) return { nextObjects: existingObjects, replacedCount: 0 };

  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, matchCase ? 'g' : 'gi');

  let replacedCount = 0;
  const touchedBlockIds = new Set<string>();

  const nextObjects: SejdaOverlayObject[] = existingObjects.map((obj) => {
    if (obj.kind !== 'text' || obj.deleted) return obj;
    if (obj.sourceBlockId) touchedBlockIds.add(obj.sourceBlockId);
    const matches = obj.text.match(regex);
    if (!matches || matches.length === 0) return obj;
    replacedCount += matches.length;
    return {
      ...obj,
      text: obj.text.replace(regex, replaceWith),
    };
  });

  for (const blk of detectedBlocks) {
    if (touchedBlockIds.has(blk.id)) continue;
    const matches = blk.originalText.match(regex);
    if (!matches || matches.length === 0) continue;
    replacedCount += matches.length;
    nextObjects.push({
      id: `rep-${blk.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pageUid: blk.pageUid,
      kind: 'text',
      sourceBlockId: blk.id,
      origXPct: blk.xPct,
      origYPct: blk.yPct,
      origWPct: blk.wPct,
      origHPct: blk.hPct,
      textStartXPct: blk.textStartXPct,
      baselineYPct: blk.baselineYPct,
      origFontFamily: blk.fontFamily,
      origBold: blk.bold,
      origItalic: blk.italic,
      origFontSizePt: blk.fontSizePt,
      origColorHex: blk.colorHex,
      origBackgroundHex: blk.backgroundHex,
      xPct: blk.textStartXPct,
      yPct: blk.yPct,
      wPct: Math.max(blk.wPct, 0.14),
      hPct: blk.hPct,
      text: blk.originalText.replace(regex, replaceWith),
      fontSizePt: blk.fontSizePt,
      fontFamily: blk.fontFamily,
      bold: blk.bold,
      italic: blk.italic,
      colorHex: blk.colorHex,
      backgroundHex: blk.backgroundHex,
      originalFontName: blk.originalFontName,
      cssFontFamily: blk.cssFontFamily,
      embeddedFontKey: blk.embeddedFontKey,
      useOriginalFont: true,
    });
  }

  return { nextObjects, replacedCount };
}

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return { r: 0.08, g: 0.08, b: 0.1 };
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function decodeDataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function resolveStandardFont(family: SejdaFontFamily, bold: boolean, italic: boolean): StandardFonts {
  if (family === 'TimesRoman') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family === 'Courier') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

/**
 * Compiles all Sejda-style edits into a lossless vector PDF via pdf-lib + fontkit:
 * - Preserves 100% of untouched original vector pages at infinite resolution
 * - Covers edited/deleted text with the EXACT sampled background color (never ugly white boxes on tinted cards)
 * - Embeds the original PDF's own TTF/OTF font bytes (via fontkit) when it covers all edited glyphs,
 *   or falls back cleanly to the exact matched StandardFont weight & family
 * - Draws replacement text at the EXACT original PDF baseline coordinate (sub-point precision)
 */
export async function applySejdaEditsToPdf(
  sourcePdfBytes: Uint8Array,
  pagesState: SejdaPageState[],
  objects: SejdaOverlayObject[],
  fontRegistry?: Record<string, Uint8Array>
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(sourcePdfBytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  outDoc.registerFontkit(fontkit);

  const outPagesByUid = new Map<string, ReturnType<PDFDocument['addPage']>>();
  const outPagesOrdered: ReturnType<PDFDocument['addPage']>[] = [];

  for (const ps of pagesState) {
    if (ps.sourcePageIndex !== null && ps.sourcePageIndex >= 0 && ps.sourcePageIndex < srcDoc.getPageCount()) {
      const [copied] = await outDoc.copyPages(srcDoc, [ps.sourcePageIndex]);
      if (ps.extraRotation % 360 !== 0) {
        const cur = copied.getRotation().angle;
        copied.setRotation(degrees((cur + ps.extraRotation) % 360));
      }
      outDoc.addPage(copied);
      outPagesByUid.set(ps.uid, copied);
      outPagesOrdered.push(copied);
    } else {
      const blank = outDoc.addPage([ps.widthPt || 595.28, ps.heightPt || 841.89]);
      outPagesByUid.set(ps.uid, blank);
      outPagesOrdered.push(blank);
    }
  }

  if (outPagesOrdered.length === 0) {
    outPagesOrdered.push(outDoc.addPage([595.28, 841.89]));
  }

  type EmbeddedFont = Awaited<ReturnType<PDFDocument['embedFont']>>;
  const stdFontCache = new Map<StandardFonts, EmbeddedFont>();
  const customFontCache = new Map<string, EmbeddedFont | null>();

  const getStdFont = async (family: SejdaFontFamily, bold: boolean, italic: boolean): Promise<EmbeddedFont> => {
    const key = resolveStandardFont(family, bold, italic);
    const cached = stdFontCache.get(key);
    if (cached) return cached;
    const embedded = await outDoc.embedFont(key);
    stdFontCache.set(key, embedded);
    return embedded;
  };

  const getCustomOrOriginalFont = async (fontKey: string | undefined): Promise<EmbeddedFont | null> => {
    if (!fontKey || !fontRegistry || !fontRegistry[fontKey]) return null;
    if (customFontCache.has(fontKey)) return customFontCache.get(fontKey) ?? null;
    try {
      const embedded = await outDoc.embedFont(fontRegistry[fontKey], { subset: true });
      customFontCache.set(fontKey, embedded);
      return embedded;
    } catch {
      customFontCache.set(fontKey, null);
      return null;
    }
  };

  const form = outDoc.getForm();
  let formCounter = 1;

  for (const obj of objects) {
    const page = outPagesByUid.get(obj.pageUid);
    if (!page) continue;
    const { width, height } = page.getSize();

    if (obj.kind === 'whiteout') {
      const w = obj.wPct * width;
      const h = obj.hPct * height;
      const x = obj.xPct * width;
      const y = height - obj.yPct * height - h;
      const fill = parseHexRgb(obj.fillHex || '#FFFFFF');
      const hasBorder = obj.borderWidth > 0 && obj.borderHex !== 'transparent';
      const border = hasBorder ? parseHexRgb(obj.borderHex) : undefined;
      page.drawRectangle({
        x,
        y,
        width: w,
        height: h,
        color: rgb(fill.r, fill.g, fill.b),
        borderWidth: hasBorder ? obj.borderWidth : 0,
        borderColor: border ? rgb(border.r, border.g, border.b) : undefined,
      });
    } else if (obj.kind === 'text') {
      // 1. Cover the original PDF text block with the EXACT sampled background color
      if (
        obj.sourceBlockId &&
        obj.origXPct !== undefined &&
        obj.origYPct !== undefined &&
        obj.origWPct !== undefined &&
        obj.origHPct !== undefined
      ) {
        const mw = obj.origWPct * width + 3.5;
        const mh = obj.origHPct * height + 2.5;
        const mx = Math.max(0, obj.origXPct * width - 1.5);
        const my = height - obj.origYPct * height - mh + 1.2;
        const bg = parseHexRgb(obj.backgroundHex || '#FFFFFF');
        page.drawRectangle({
          x: mx,
          y: my,
          width: mw,
          height: mh,
          color: rgb(bg.r, bg.g, bg.b),
        });
      }

      // 2. Draw replacement or new text with exact font, exact color, and exact baseline
      if (!obj.deleted && obj.text.trim()) {
        const { r, g, b } = parseHexRgb(obj.colorHex);
        const size = Math.max(6, obj.fontSizePt);

        // Try user-uploaded custom font first, then PDF's own embedded original font (if user kept original font)
        const preferredFontKey =
          obj.customFontId || (obj.useOriginalFont !== false ? obj.embeddedFontKey : undefined);
        const customFont = await getCustomOrOriginalFont(preferredFontKey);

        let chosenFont: EmbeddedFont | null = null;
        let lines = obj.text.split('\n');

        if (customFont) {
          try {
            // Verify every non-empty character can be encoded cleanly by the embedded/custom font
            for (const line of lines) {
              if (line) customFont.encodeText(line);
            }
            chosenFont = customFont;
          } catch {
            // Original PDF font was a partial glyph subset missing a newly typed character -> fall back cleanly
            chosenFont = null;
          }
        }

        if (!chosenFont) {
          chosenFont = await getStdFont(obj.fontFamily, obj.bold, obj.italic);
          lines = sanitizeWinAnsi(obj.text).split('\n');
        }

        const lineHeight = size * 1.28;
        // Use exact unpadded PDF baseline coordinates when text hasn't been dragged away
        const hasExactBaseline =
          obj.sourceBlockId &&
          obj.baselineYPct !== undefined &&
          obj.textStartXPct !== undefined &&
          Math.abs(obj.xPct - obj.textStartXPct) < 0.005 &&
          obj.origYPct !== undefined &&
          Math.abs(obj.yPct - obj.origYPct) < 0.005;

        const startX = (hasExactBaseline ? obj.textStartXPct! : obj.xPct) * width;
        let cursorY = hasExactBaseline
          ? (1 - obj.baselineYPct!) * height
          : height - obj.yPct * height - size * 0.9;

        for (const line of lines) {
          page.drawText(line, {
            x: startX,
            y: cursorY,
            size,
            font: chosenFont,
            color: rgb(r, g, b),
          });
          cursorY -= lineHeight;
        }
      }
    } else if (obj.kind === 'highlight' || obj.kind === 'strikethrough' || obj.kind === 'underline') {
      const x = obj.xPct * width;
      const w = Math.max(4, obj.wPct * width);
      const h = Math.max(4, obj.hPct * height);
      const y = height - obj.yPct * height - h;
      const { r, g, b } = parseHexRgb(obj.colorHex);

      if (obj.kind === 'highlight') {
        page.drawRectangle({
          x,
          y,
          width: w,
          height: h,
          color: rgb(r, g, b),
          opacity: 0.38,
        });
      } else if (obj.kind === 'strikethrough') {
        const midY = y + h / 2;
        page.drawLine({
          start: { x, y: midY },
          end: { x: x + w, y: midY },
          thickness: Math.max(1.2, Math.min(3, h * 0.12)),
          color: rgb(r, g, b),
        });
      } else {
        page.drawLine({
          start: { x, y: y + 1.5 },
          end: { x: x + w, y: y + 1.5 },
          thickness: Math.max(1.2, Math.min(3, h * 0.12)),
          color: rgb(r, g, b),
        });
      }
    } else if (obj.kind === 'shape') {
      const x = obj.xPct * width;
      const w = obj.wPct * width;
      const h = obj.hPct * height;
      const yTop = height - obj.yPct * height;
      const yBottom = yTop - h;
      const stroke = parseHexRgb(obj.strokeHex || '#DC2626');
      const hasFill = obj.fillHex && obj.fillHex !== 'transparent';
      const fill = hasFill ? parseHexRgb(obj.fillHex) : undefined;

      if (obj.shapeType === 'rect') {
        page.drawRectangle({
          x,
          y: yBottom,
          width: Math.max(2, w),
          height: Math.max(2, h),
          borderWidth: obj.strokeWidth,
          borderColor: rgb(stroke.r, stroke.g, stroke.b),
          color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
          opacity: fill ? 0.35 : undefined,
        });
      } else if (obj.shapeType === 'ellipse') {
        page.drawEllipse({
          x: x + w / 2,
          y: yBottom + h / 2,
          xScale: Math.max(2, Math.abs(w) / 2),
          yScale: Math.max(2, Math.abs(h) / 2),
          borderWidth: obj.strokeWidth,
          borderColor: rgb(stroke.r, stroke.g, stroke.b),
          color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
          opacity: fill ? 0.35 : undefined,
        });
      } else {
        const start = { x, y: yTop };
        const end = { x: x + w, y: yBottom };
        page.drawLine({
          start,
          end,
          thickness: obj.strokeWidth,
          color: rgb(stroke.r, stroke.g, stroke.b),
        });
        if (obj.shapeType === 'arrow') {
          const angle = Math.atan2(end.y - start.y, end.x - start.x);
          const headLen = Math.max(8, obj.strokeWidth * 4);
          const a1 = angle + Math.PI * 0.82;
          const a2 = angle - Math.PI * 0.82;
          page.drawLine({
            start: end,
            end: { x: end.x + Math.cos(a1) * headLen, y: end.y + Math.sin(a1) * headLen },
            thickness: obj.strokeWidth,
            color: rgb(stroke.r, stroke.g, stroke.b),
          });
          page.drawLine({
            start: end,
            end: { x: end.x + Math.cos(a2) * headLen, y: end.y + Math.sin(a2) * headLen },
            thickness: obj.strokeWidth,
            color: rgb(stroke.r, stroke.g, stroke.b),
          });
        }
      }
    } else if (obj.kind === 'freehand' && obj.points.length >= 2) {
      const stroke = parseHexRgb(obj.strokeHex || '#111827');
      for (let i = 1; i < obj.points.length; i++) {
        const p0 = obj.points[i - 1];
        const p1 = obj.points[i];
        page.drawLine({
          start: { x: p0.xPct * width, y: height - p0.yPct * height },
          end: { x: p1.xPct * width, y: height - p1.yPct * height },
          thickness: obj.strokeWidth,
          color: rgb(stroke.r, stroke.g, stroke.b),
        });
      }
    } else if (obj.kind === 'stamp') {
      const cx = obj.xPct * width;
      const cy = height - obj.yPct * height;
      const r = Math.max(6, obj.sizePt * 0.55);
      const { r: cr, g: cg, b: cb } = parseHexRgb(obj.colorHex || '#111827');
      const color = rgb(cr, cg, cb);

      if (obj.symbol === 'check') {
        page.drawLine({
          start: { x: cx - r * 0.65, y: cy + r * 0.05 },
          end: { x: cx - r * 0.15, y: cy - r * 0.5 },
          thickness: 2,
          color,
        });
        page.drawLine({
          start: { x: cx - r * 0.15, y: cy - r * 0.5 },
          end: { x: cx + r * 0.75, y: cy + r * 0.6 },
          thickness: 2,
          color,
        });
      } else if (obj.symbol === 'cross') {
        page.drawLine({
          start: { x: cx - r * 0.55, y: cy + r * 0.55 },
          end: { x: cx + r * 0.55, y: cy - r * 0.55 },
          thickness: 2,
          color,
        });
        page.drawLine({
          start: { x: cx - r * 0.55, y: cy - r * 0.55 },
          end: { x: cx + r * 0.55, y: cy + r * 0.55 },
          thickness: 2,
          color,
        });
      } else {
        page.drawCircle({ x: cx, y: cy, size: r * 0.45, color });
      }
    } else if ((obj.kind === 'image' || obj.kind === 'signature') && obj.dataUrl) {
      const imgBytes = decodeDataUrlToBytes(obj.dataUrl);
      const embedded =
        obj.mime === 'image/jpeg' || obj.dataUrl.startsWith('data:image/jpeg')
          ? await outDoc.embedJpg(imgBytes)
          : await outDoc.embedPng(imgBytes);
      const w = obj.wPct * width;
      const h = obj.hPct * height;
      const x = obj.xPct * width;
      const y = height - obj.yPct * height - h;
      page.drawImage(embedded, { x, y, width: w, height: h });
    } else if (obj.kind === 'link') {
      const x1 = obj.xPct * width;
      const w = Math.max(10, obj.wPct * width);
      const h = Math.max(10, obj.hPct * height);
      const y1 = height - obj.yPct * height - h;
      const x2 = x1 + w;
      const y2 = y1 + h;

      if (obj.linkType === 'url' && obj.url.trim()) {
        const href = /^https?:\/\//i.test(obj.url.trim()) ? obj.url.trim() : `https://${obj.url.trim()}`;
        const linkAnnot = outDoc.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [x1, y1, x2, y2],
          Border: [0, 0, 0],
          A: {
            Type: 'Action',
            S: 'URI',
            URI: PDFString.of(href),
          },
        });
        const linkRef = outDoc.context.register(linkAnnot);
        page.node.addAnnot(linkRef);
      } else if (obj.linkType === 'page') {
        const targetIdx = Math.max(0, Math.min(outPagesOrdered.length - 1, (obj.targetPage || 1) - 1));
        const targetPage = outPagesOrdered[targetIdx];
        if (targetPage) {
          const linkAnnot = outDoc.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: [x1, y1, x2, y2],
            Border: [0, 0, 0],
            Dest: [targetPage.ref, PDFName.of('Fit')],
          });
          const linkRef = outDoc.context.register(linkAnnot);
          page.node.addAnnot(linkRef);
        }
      }
    } else if (obj.kind === 'form') {
      const x = obj.xPct * width;
      const w = Math.max(14, obj.wPct * width);
      const h = Math.max(14, obj.hPct * height);
      const y = height - obj.yPct * height - h;
      const uniqueName = `${(obj.fieldName || `field_${formCounter}`).replace(/[^a-zA-Z0-9_-]/g, '_')}_${formCounter++}`;

      if (obj.formType === 'checkbox') {
        const cb = form.createCheckBox(uniqueName);
        cb.addToPage(page, {
          x,
          y,
          width: Math.min(w, h),
          height: Math.min(w, h),
          borderWidth: 1,
          borderColor: rgb(0.25, 0.25, 0.3),
        });
        if (obj.checked) cb.check();
      } else if (obj.formType === 'dropdown') {
        const dd = form.createDropdown(uniqueName);
        const opts = (obj.options && obj.options.length > 0 ? obj.options : ['Option 1', 'Option 2', 'Option 3']).map(
          sanitizeWinAnsi
        );
        dd.addOptions(opts);
        if (obj.defaultValue && opts.includes(obj.defaultValue)) {
          dd.select(obj.defaultValue);
        } else {
          dd.select(opts[0]);
        }
        dd.addToPage(page, {
          x,
          y,
          width: w,
          height: h,
          borderWidth: 1,
          borderColor: rgb(0.3, 0.3, 0.36),
          backgroundColor: rgb(0.98, 0.99, 1),
        });
      } else {
        const tf = form.createTextField(uniqueName);
        if (obj.formType === 'textarea') tf.enableMultiline();
        if (obj.defaultValue) tf.setText(sanitizeWinAnsi(obj.defaultValue));
        tf.addToPage(page, {
          x,
          y,
          width: w,
          height: h,
          borderWidth: 1,
          borderColor: rgb(0.3, 0.3, 0.36),
          backgroundColor: rgb(0.98, 0.99, 1),
        });
      }
    }
  }

  return outDoc.save({ useObjectStreams: true });
}
