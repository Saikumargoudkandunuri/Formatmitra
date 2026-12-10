import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import JSZip from 'jszip';

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function normalizeJsonRows(parsed: unknown): Record<string, unknown>[] {
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) throw new Error('JSON array is empty.');
    return parsed.map((item, idx) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : { index: idx + 1, value: item }
    );
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const firstArrayKey = Object.keys(obj).find((k) => Array.isArray(obj[k]));
    if (firstArrayKey) {
      return normalizeJsonRows(obj[firstArrayKey]);
    }
    return [obj];
  }
  throw new Error('JSON must contain an object or an array of objects.');
}

export function excelToCsv(
  bytes: Uint8Array,
  sheetIndex = 0
): { csv: string; sheetNames: string[]; activeSheet: string; rowCount: number } {
  const wb = XLSX.read(bytes, { type: 'array' });
  if (wb.SheetNames.length === 0) throw new Error('Workbook contains no sheets.');
  const safeIndex = Math.max(0, Math.min(sheetIndex, wb.SheetNames.length - 1));
  const activeSheet = wb.SheetNames[safeIndex];
  const ws = wb.Sheets[activeSheet];
  const csv = XLSX.utils.sheet_to_csv(ws);
  const rowCount = csv.trim() ? csv.trim().split(/\r?\n/).length : 0;
  return { csv, sheetNames: wb.SheetNames, activeSheet, rowCount };
}

export function csvToExcel(
  csvText: string,
  sheetName = 'Sheet1'
): { bytes: Uint8Array; rowCount: number; colCount: number } {
  const trimmed = csvText.trim();
  if (!trimmed) throw new Error('CSV input is empty.');
  const wb = XLSX.read(trimmed, { type: 'string' });
  const srcSheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(srcSheet, { header: 1 });
  const outWb = XLSX.utils.book_new();
  const safeName = (sheetName || 'Sheet1').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Sheet1';
  XLSX.utils.book_append_sheet(outWb, srcSheet, safeName);
  const arr = XLSX.write(outWb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const colCount = rows.reduce((max, r) => Math.max(max, Array.isArray(r) ? r.length : 0), 0);
  return { bytes: new Uint8Array(arr), rowCount: rows.length, colCount };
}

export function jsonToCsv(jsonText: string): { csv: string; rowCount: number; headers: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON syntax. Please check brackets, quotes, and commas.');
  }
  const rows = normalizeJsonRows(parsed);
  const headerSet = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) headerSet.add(key);
  }
  const headers = Array.from(headerSet);
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(',')),
  ];
  return { csv: lines.join('\n'), rowCount: rows.length, headers };
}

export function csvToJson(
  csvText: string,
  pretty = true
): { json: string; rowCount: number; headers: string[] } {
  const trimmed = csvText.trim();
  if (!trimmed) throw new Error('CSV input is empty.');
  const wb = XLSX.read(trimmed, { type: 'string' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  const headers = records.length > 0 ? Object.keys(records[0]) : [];
  const json = JSON.stringify(records, null, pretty ? 2 : 0);
  return { json, rowCount: records.length, headers };
}

export function excelToJson(
  bytes: Uint8Array,
  sheetIndex = 0,
  pretty = true
): { json: string; sheetNames: string[]; activeSheet: string; rowCount: number } {
  const wb = XLSX.read(bytes, { type: 'array' });
  if (wb.SheetNames.length === 0) throw new Error('Workbook contains no sheets.');
  const safeIndex = Math.max(0, Math.min(sheetIndex, wb.SheetNames.length - 1));
  const activeSheet = wb.SheetNames[safeIndex];
  const ws = wb.Sheets[activeSheet];
  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  return {
    json: JSON.stringify(records, null, pretty ? 2 : 0),
    sheetNames: wb.SheetNames,
    activeSheet,
    rowCount: records.length,
  };
}

export function jsonToExcel(
  jsonText: string,
  sheetName = 'Data'
): { bytes: Uint8Array; rowCount: number; colCount: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON syntax. Please check brackets, quotes, and commas.');
  }
  const rows = normalizeJsonRows(parsed).map((row) => {
    const flat: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      flat[k] = v && typeof v === 'object' ? JSON.stringify(v) : v;
    }
    return flat;
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  const safeName = (sheetName || 'Data').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Data';
  XLSX.utils.book_append_sheet(wb, ws, safeName);
  const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const cols = new Set<string>();
  rows.forEach((r) => Object.keys(r).forEach((k) => cols.add(k)));
  return { bytes: new Uint8Array(arr), rowCount: rows.length, colCount: cols.size };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseXmlAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(attrString)) !== null) {
    attrs[`@${m[1]}`] = decodeXmlEntities(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

export function xmlToJson(
  xmlText: string,
  pretty = true
): { json: string; rootTag: string } {
  const cleaned = xmlText
    .replace(/^\uFEFF/, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .trim();

  if (!cleaned.startsWith('<')) {
    throw new Error('Invalid XML input. Make sure your file starts with a valid XML element.');
  }

  interface XmlNode {
    tag: string;
    attrs: Record<string, string>;
    children: XmlNode[];
    text: string;
  }

  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;
  const tokenRegex = /<!\[CDATA\[([\s\S]*?)\]\]>|<\/([A-Za-z_][\w:.-]*)\s*>|<([A-Za-z_][\w:.-]*)([^>]*?)(\/?)>|([^<]+)/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    const [, cdata, closeTag, openTag, attrPart, selfClose, textChunk] = match;
    if (cdata !== undefined) {
      if (stack.length > 0) stack[stack.length - 1].text += cdata;
    } else if (closeTag) {
      const top = stack.pop();
      if (!top || top.tag !== closeTag) {
        throw new Error(`Mismatched closing tag </${closeTag}> in XML document.`);
      }
      if (stack.length === 0) {
        root = top;
      } else {
        stack[stack.length - 1].children.push(top);
      }
    } else if (openTag) {
      const node: XmlNode = {
        tag: openTag,
        attrs: parseXmlAttributes(attrPart || ''),
        children: [],
        text: '',
      };
      if (selfClose === '/') {
        if (stack.length === 0) {
          root = node;
        } else {
          stack[stack.length - 1].children.push(node);
        }
      } else {
        stack.push(node);
      }
    } else if (textChunk && stack.length > 0) {
      const t = textChunk.trim();
      if (t) stack[stack.length - 1].text += decodeXmlEntities(t);
    }
  }

  if (!root || stack.length > 0) {
    throw new Error('Malformed XML: unclosed tag detected.');
  }

  const toJsValue = (node: XmlNode): unknown => {
    const hasAttrs = Object.keys(node.attrs).length > 0;
    if (node.children.length === 0 && !hasAttrs) {
      return node.text;
    }
    const obj: Record<string, unknown> = { ...node.attrs };
    for (const child of node.children) {
      const val = toJsValue(child);
      if (child.tag in obj) {
        const existing = obj[child.tag];
        if (Array.isArray(existing)) {
          existing.push(val);
        } else {
          obj[child.tag] = [existing, val];
        }
      } else {
        obj[child.tag] = val;
      }
    }
    if (node.text) {
      obj['#text'] = node.text;
    }
    return obj;
  };

  const result = { [root.tag]: toJsValue(root) };
  return {
    json: JSON.stringify(result, null, pretty ? 2 : 0),
    rootTag: root.tag,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildMammothInput(bytes: ArrayBuffer): { arrayBuffer: ArrayBuffer } | { buffer: Buffer } {
  if (typeof window === 'undefined' && typeof Buffer !== 'undefined') {
    return { buffer: Buffer.from(new Uint8Array(bytes)) };
  }
  return { arrayBuffer: bytes };
}

export async function wordToHtml(
  bytes: ArrayBuffer,
  title = 'Converted Word Document'
): Promise<{ html: string; snippetHtml: string; warnings: number }> {
  const res = await mammoth.convertToHtml(buildMammothInput(bytes) as { arrayBuffer: ArrayBuffer });
  const snippetHtml = res.value.trim();
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 2.5rem auto; padding: 0 1.25rem; color: #18181b; line-height: 1.65; }
    h1, h2, h3 { color: #09090b; line-height: 1.25; }
    table { border-collapse: collapse; width: 100%; margin: 1.25rem 0; }
    td, th { border: 1px solid #d4d4d8; padding: 0.5rem 0.75rem; text-align: left; }
    img { max-width: 100%; height: auto; }
  </style>
</head>
<body>
${snippetHtml}
</body>
</html>`;
  return { html, snippetHtml, warnings: res.messages.length };
}

export async function wordToText(
  bytes: ArrayBuffer
): Promise<{ text: string; wordCount: number }> {
  const res = await mammoth.extractRawText(buildMammothInput(bytes) as { arrayBuffer: ArrayBuffer });
  const text = res.value.trim();
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  return { text, wordCount };
}

function formatInlineMarkdown(line: string): string {
  let out = escapeHtml(line);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noopener noreferrer">$1</a>');
  return out;
}

export function markdownToHtml(
  md: string,
  title = 'Converted Markdown Document'
): { html: string; bodyHtml: string } {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inCode = false;
  let inList = false;

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith('```')) {
      closeList();
      if (!inCode) {
        out.push('<pre><code>');
        inCode = true;
      } else {
        out.push('</code></pre>');
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      out.push(escapeHtml(rawLine));
      continue;
    }

    const trimmed = rawLine.trim();
    if (!trimmed) {
      closeList();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      closeList();
      const lvl = headingMatch[1].length;
      out.push(`<h${lvl}>${formatInlineMarkdown(headingMatch[2])}</h${lvl}>`);
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${formatInlineMarkdown(trimmed.replace(/^[-*+]\s+/, ''))}</li>`);
      continue;
    }

    if (trimmed.startsWith('>')) {
      closeList();
      out.push(`<blockquote>${formatInlineMarkdown(trimmed.replace(/^>\s?/, ''))}</blockquote>`);
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      closeList();
      out.push('<hr />');
      continue;
    }

    closeList();
    out.push(`<p>${formatInlineMarkdown(trimmed)}</p>`);
  }

  closeList();
  if (inCode) out.push('</code></pre>');

  const bodyHtml = out.join('\n');
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 2.5rem auto; padding: 0 1.25rem; color: #18181b; line-height: 1.65; }
    h1, h2, h3 { color: #09090b; line-height: 1.25; }
    pre { background: #f4f4f5; padding: 1rem; border-radius: 8px; overflow-x: auto; }
    code { font-family: ui-monospace, monospace; font-size: 0.9em; background: #f4f4f5; padding: 0.12rem 0.3rem; border-radius: 4px; }
    pre code { background: transparent; padding: 0; }
    blockquote { border-left: 3px solid #d4d4d8; margin: 1rem 0; padding-left: 1rem; color: #52525b; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;

  return { html, bodyHtml };
}

export async function filesToZip(
  items: { name: string; data: Uint8Array }[],
  compressionLevel = 6
): Promise<Uint8Array> {
  if (items.length === 0) throw new Error('Select at least one file to zip.');
  const zip = new JSZip();
  const seen = new Map<string, number>();
  for (const item of items) {
    const count = seen.get(item.name) ?? 0;
    seen.set(item.name, count + 1);
    const finalName =
      count === 0
        ? item.name
        : item.name.replace(/(\.[^.]+)?$/, `-${count + 1}$1`);
    zip.file(finalName, item.data);
  }
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: Math.max(1, Math.min(9, compressionLevel)) },
  });
}

/**
 * Encodes one or more PNG images (16x16 to 256x256) into a valid Windows ICO container.
 */
export function encodePngEntriesToIco(
  entries: { size: number; pngBytes: Uint8Array }[]
): Uint8Array {
  if (entries.length === 0) throw new Error('At least one PNG icon size is required.');
  const headerSize = 6 + entries.length * 16;
  const totalBytes = entries.reduce((sum, e) => sum + e.pngBytes.length, headerSize);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  // ICONDIR header: reserved=0, type=1 (ICO), count=entries.length
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, entries.length, true);

  let offset = headerSize;
  entries.forEach((entry, idx) => {
    const dirPos = 6 + idx * 16;
    const dimByte = entry.size >= 256 ? 0 : entry.size;
    out[dirPos + 0] = dimByte; // width
    out[dirPos + 1] = dimByte; // height
    out[dirPos + 2] = 0; // color palette
    out[dirPos + 3] = 0; // reserved
    view.setUint16(dirPos + 4, 1, true); // color planes
    view.setUint16(dirPos + 6, 32, true); // bits per pixel
    view.setUint32(dirPos + 8, entry.pngBytes.length, true); // image data size
    view.setUint32(dirPos + 12, offset, true); // image data offset
    out.set(entry.pngBytes, offset);
    offset += entry.pngBytes.length;
  });

  return out;
}
