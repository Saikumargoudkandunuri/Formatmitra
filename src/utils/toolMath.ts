export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function calcSavingsPercent(originalBytes: number, newBytes: number): number {
  if (!originalBytes || originalBytes <= 0) return 0;
  return Math.round(((originalBytes - newBytes) / originalBytes) * 1000) / 10;
}

/**
 * Parses a human-friendly 1-based page specification like "1-3, 5, 7-9"
 * into deduplicated 0-based page indices or range groups.
 */
export function parsePageRangeGroups(input: string, totalPages: number): number[][] {
  if (totalPages < 1) return [];
  const trimmed = input.trim();
  if (!trimmed) {
    return [Array.from({ length: totalPages }, (_, i) => i)];
  }
  const parts = trimmed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const groups: number[][] = [];

  for (const part of parts) {
    if (part.includes('-')) {
      const [rawStart, rawEnd] = part.split('-').map((s) => s.trim());
      const start = Math.max(1, parseInt(rawStart, 10));
      const end = Math.min(totalPages, rawEnd === '' ? totalPages : parseInt(rawEnd, 10));
      if (Number.isNaN(start) || Number.isNaN(end)) {
        throw new Error(`Invalid page range "${part}". Use numbers like 1-3, 5.`);
      }
      const group: number[] = [];
      if (start <= end) {
        for (let p = start; p <= end; p++) group.push(p - 1);
      } else {
        for (let p = start; p >= end; p--) group.push(p - 1);
      }
      if (group.length > 0) groups.push(group);
    } else {
      const pageNum = parseInt(part, 10);
      if (Number.isNaN(pageNum) || pageNum < 1 || pageNum > totalPages) {
        throw new Error(`Page "${part}" is out of range (1–${totalPages}).`);
      }
      groups.push([pageNum - 1]);
    }
  }

  if (groups.length === 0) {
    throw new Error('No valid pages matched your selection.');
  }
  return groups;
}

export function parsePageIndices(input: string, totalPages: number): number[] {
  const groups = parsePageRangeGroups(input, totalPages);
  const seen = new Set<number>();
  const flat: number[] = [];
  for (const g of groups) {
    for (const idx of g) {
      if (!seen.has(idx)) {
        seen.add(idx);
        flat.push(idx);
      }
    }
  }
  return flat;
}

export function formatBatesLabel(
  prefix: string,
  num: number,
  digits: number,
  suffix: string
): string {
  const safeDigits = Math.max(1, Math.min(12, Math.floor(digits)));
  const padded = String(Math.max(0, Math.floor(num))).padStart(safeDigits, '0');
  return `${prefix}${padded}${suffix}`;
}

export interface MixInstruction {
  source: 'a' | 'b';
  index: number;
}

export function computeAlternateMixOrder(
  countA: number,
  countB: number,
  step = 1,
  reverseB = false
): MixInstruction[] {
  const safeStep = Math.max(1, Math.floor(step));
  const listA = Array.from({ length: countA }, (_, i) => i);
  const listB = Array.from({ length: countB }, (_, i) => i);
  if (reverseB) listB.reverse();

  const out: MixInstruction[] = [];
  let ptrA = 0;
  let ptrB = 0;

  while (ptrA < listA.length || ptrB < listB.length) {
    for (let k = 0; k < safeStep && ptrA < listA.length; k++) {
      out.push({ source: 'a', index: listA[ptrA++] });
    }
    for (let k = 0; k < safeStep && ptrB < listB.length; k++) {
      out.push({ source: 'b', index: listB[ptrB++] });
    }
  }
  return out;
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
  lineA?: number;
  lineB?: number;
}

export interface DiffSummary {
  lines: DiffLine[];
  addedCount: number;
  removedCount: number;
  sameCount: number;
  similarityPercent: number;
}

export function computeTextDiff(linesA: string[], linesB: string[]): DiffSummary {
  // Cap LCS matrix size gracefully on massive documents to keep browser instant
  const cleanA = linesA.map((l) => l.trim()).filter((l) => l.length > 0);
  const cleanB = linesB.map((l) => l.trim()).filter((l) => l.length > 0);
  const n = Math.min(cleanA.length, 600);
  const m = Math.min(cleanB.length, 600);

  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (cleanA[i] === cleanB[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;
  let sameCount = 0;

  while (i < n && j < m) {
    if (cleanA[i] === cleanB[j]) {
      lines.push({ type: 'same', text: cleanA[i], lineA: i + 1, lineB: j + 1 });
      sameCount++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', text: cleanA[i], lineA: i + 1 });
      removedCount++;
      i++;
    } else {
      lines.push({ type: 'added', text: cleanB[j], lineB: j + 1 });
      addedCount++;
      j++;
    }
  }
  while (i < n) {
    lines.push({ type: 'removed', text: cleanA[i], lineA: i + 1 });
    removedCount++;
    i++;
  }
  while (j < m) {
    lines.push({ type: 'added', text: cleanB[j], lineB: j + 1 });
    addedCount++;
    j++;
  }

  const totalUnique = sameCount + addedCount + removedCount;
  const similarityPercent =
    totalUnique === 0 ? 100 : Math.round((sameCount / totalUnique) * 1000) / 10;

  return { lines, addedCount, removedCount, sameCount, similarityPercent };
}

export interface NupCell {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeNupLayout(
  nUp: 2 | 4,
  marginPt = 24,
  gapPt = 16
): { sheetWidth: number; sheetHeight: number; cells: NupCell[] } {
  // A4 in points: 595.28 x 841.89
  if (nUp === 2) {
    const sheetWidth = 841.89;
    const sheetHeight = 595.28;
    const cellW = (sheetWidth - marginPt * 2 - gapPt) / 2;
    const cellH = sheetHeight - marginPt * 2;
    return {
      sheetWidth,
      sheetHeight,
      cells: [
        { x: marginPt, y: marginPt, width: cellW, height: cellH },
        { x: marginPt + cellW + gapPt, y: marginPt, width: cellW, height: cellH },
      ],
    };
  }
  const sheetWidth = 595.28;
  const sheetHeight = 841.89;
  const cellW = (sheetWidth - marginPt * 2 - gapPt) / 2;
  const cellH = (sheetHeight - marginPt * 2 - gapPt) / 2;
  return {
    sheetWidth,
    sheetHeight,
    cells: [
      { x: marginPt, y: marginPt + cellH + gapPt, width: cellW, height: cellH },
      { x: marginPt + cellW + gapPt, y: marginPt + cellH + gapPt, width: cellW, height: cellH },
      { x: marginPt, y: marginPt, width: cellW, height: cellH },
      { x: marginPt + cellW + gapPt, y: marginPt, width: cellW, height: cellH },
    ],
  };
}

export interface PassportSheetLayout {
  cols: number;
  rows: number;
  totalPhotos: number;
  offsetX: number;
  offsetY: number;
}

export function computePassportSheetLayout(
  photoW: number,
  photoH: number,
  sheetW: number,
  sheetH: number,
  gapPx = 24,
  marginPx = 40
): PassportSheetLayout {
  const usableW = Math.max(photoW, sheetW - marginPx * 2);
  const usableH = Math.max(photoH, sheetH - marginPx * 2);
  const cols = Math.max(1, Math.floor((usableW + gapPx) / (photoW + gapPx)));
  const rows = Math.max(1, Math.floor((usableH + gapPx) / (photoH + gapPx)));
  const gridW = cols * photoW + (cols - 1) * gapPx;
  const gridH = rows * photoH + (rows - 1) * gapPx;
  return {
    cols,
    rows,
    totalPhotos: cols * rows,
    offsetX: Math.round((sheetW - gridW) / 2),
    offsetY: Math.round((sheetH - gridH) / 2),
  };
}

export interface TextBlock {
  type: 'h1' | 'h2' | 'p' | 'li';
  text: string;
}

export function stripHtmlToBlocks(input: string): TextBlock[] {
  const raw = input.trim();
  if (!raw) return [];

  // Handle HTML markup if tags are present
  if (/<[a-z][\s\S]*>/i.test(raw)) {
    const cleaned = raw
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h1|h2|h3|h4|li|tr)>/gi, '</$1>\n');

    const blocks: TextBlock[] = [];
    const lines = cleaned.split(/\r?\n/);
    for (const line of lines) {
      const t = line.trim();
      if (!t) continue;
      const isH1 = /<h1[\s>]/i.test(t);
      const isH2 = /<h[2-4][\s>]/i.test(t);
      const isLi = /<li[\s>]/i.test(t);
      const text = t
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) continue;
      blocks.push({
        type: isH1 ? 'h1' : isH2 ? 'h2' : isLi ? 'li' : 'p',
        text,
      });
    }
    return blocks;
  }

  // Handle Markdown / plain text
  const blocks: TextBlock[] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('# ')) {
      blocks.push({ type: 'h1', text: line.slice(2).trim() });
    } else if (line.startsWith('## ') || line.startsWith('### ')) {
      blocks.push({ type: 'h2', text: line.replace(/^#{2,3}\s+/, '').trim() });
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      blocks.push({ type: 'li', text: line.slice(2).trim() });
    } else {
      blocks.push({ type: 'p', text: line });
    }
  }
  return blocks;
}

export function buildUpiPayload(vpa: string, name: string, amount?: string, note?: string): string {
  const params = new URLSearchParams();
  params.set('pa', vpa.trim());
  if (name.trim()) params.set('pn', name.trim());
  if (amount && Number(amount) > 0) params.set('am', Number(amount).toFixed(2));
  params.set('cu', 'INR');
  if (note && note.trim()) params.set('tn', note.trim());
  return `upi://pay?${params.toString()}`;
}

export function buildWifiPayload(
  ssid: string,
  password: string,
  security: 'WPA' | 'WEP' | 'nopass'
): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  return `WIFI:T:${security};S:${esc(ssid)};P:${security === 'nopass' ? '' : esc(password)};;`;
}

export function sanitizeAscii(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E]/g, ' ');
}

export function hexToRgbNormalized(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

export function bytesToBlob(bytes: Uint8Array, type: string): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type });
}

