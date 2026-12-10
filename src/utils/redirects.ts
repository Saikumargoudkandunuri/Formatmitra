import { TOOL_BY_SLUG, TOOLS, type ToolSpec } from '../data/tools';

/**
 * Common shortcut URLs, legacy paths, and human-typed aliases that redirect cleanly
 * to the canonical FormatMitra tool or category page.
 */
export const ROUTE_REDIRECT_MAP: Record<string, string> = {
  // PDF Editor & Sejda aliases
  'pdf-editor': '/edit-pdf',
  editor: '/edit-pdf',
  'edit-pdf-text': '/edit-pdf',
  'pdf-edit': '/edit-pdf',

  // PDF Conversions
  pdf2word: '/pdf-to-word',
  'convert-pdf-to-word': '/pdf-to-word',
  'pdf-to-docx': '/pdf-to-word',
  'docx-to-pdf': '/word-to-pdf',
  word2pdf: '/word-to-pdf',
  'doc-to-pdf': '/word-to-pdf',
  pdf2excel: '/pdf-to-excel',
  'pdf-to-xlsx': '/pdf-to-excel',
  'xlsx-to-pdf': '/excel-to-pdf',
  'pdf-to-ppt': '/pdf-to-powerpoint',
  pdf2ppt: '/pdf-to-powerpoint',
  pdf2jpg: '/pdf-to-jpg',
  'pdf-to-jpeg': '/pdf-to-jpg',
  'pdf-to-image': '/pdf-to-jpg',
  'pdf-to-images': '/pdf-to-jpg',
  jpg2pdf: '/jpg-to-pdf',
  'jpeg-to-pdf': '/jpg-to-pdf',
  'image-to-pdf': '/jpg-to-pdf',
  'images-to-pdf': '/jpg-to-pdf',
  'photo-to-pdf': '/jpg-to-pdf',
  'photos-to-pdf': '/jpg-to-pdf',
  'png-to-pdf': '/jpg-to-pdf',
  'pdf-to-txt': '/pdf-to-text',
  'extract-text': '/pdf-to-text',

  // PDF Compression & Exam KB Presets
  'pdf-compressor': '/compress-pdf',
  'reduce-pdf': '/compress-pdf',
  'reduce-pdf-size': '/compress-pdf',
  'shrink-pdf': '/compress-pdf',
  'pdf-100kb': '/compress-pdf-to-100kb',
  '100kb-pdf': '/compress-pdf-to-100kb',
  'compress-100kb': '/compress-pdf-to-100kb',
  'pdf-to-100kb': '/compress-pdf-to-100kb',
  'pdf-200kb': '/compress-pdf-to-200kb',
  '200kb-pdf': '/compress-pdf-to-200kb',
  'compress-200kb': '/compress-pdf-to-200kb',
  'pdf-to-200kb': '/compress-pdf-to-200kb',

  // Organize & Security PDF
  'combine-pdf': '/merge-pdf',
  'join-pdf': '/merge-pdf',
  'pdf-merger': '/merge-pdf',
  'cut-pdf': '/split-pdf',
  'pdf-splitter': '/split-pdf',
  'remove-pages': '/delete-pages',
  'delete-pdf-pages': '/delete-pages',
  'reorder-pdf': '/organize-pdf',
  sign: '/sign-pdf',
  esign: '/sign-pdf',
  'esign-pdf': '/sign-pdf',
  'add-signature': '/sign-pdf',
  redact: '/redact-pdf',
  watermark: '/watermark-pdf',
  'add-watermark': '/watermark-pdf',
  'add-page-numbers': '/page-numbers',

  // Image & Exam Tools
  'image-compressor': '/compress-image',
  'reduce-image-size': '/compress-image',
  'compress-photo': '/compress-image',
  'image-20kb': '/compress-image-to-20kb',
  '20kb-image': '/compress-image-to-20kb',
  '20kb-photo': '/compress-image-to-20kb',
  'photo-to-20kb': '/compress-image-to-20kb',
  'photo-50kb': '/compress-photo-to-50kb',
  '50kb-photo': '/compress-photo-to-50kb',
  'image-50kb': '/compress-photo-to-50kb',
  'image-to-50kb': '/compress-photo-to-50kb',
  'passport-photo': '/passport-photo-maker',
  'passport-size-photo': '/passport-photo-maker',
  signature: '/signature-resizer',
  'resize-signature': '/signature-resizer',
  'remove-bg': '/remove-background',
  'bg-remover': '/remove-background',
  'background-remover': '/remove-background',
  'webp2png': '/webp-to-png',
  'png2jpg': '/png-to-jpg',
  'jpg2png': '/jpg-to-png',
  qr: '/qr-code-generator',
  'qr-code': '/qr-code-generator',
  'qr-generator': '/qr-code-generator',

  // Data, Docs & ZIP
  'xlsx-to-csv': '/excel-to-csv',
  'csv-to-xlsx': '/csv-to-excel',
  zip: '/files-to-zip',
  'zip-files': '/files-to-zip',
  'create-zip': '/files-to-zip',
  'md-to-html': '/markdown-to-html',

  // Audio & Video
  'mp3-compressor': '/compress-audio',
  'audio-compressor': '/compress-audio',
  'video-compressor': '/compress-video',
  'mp4-compressor': '/compress-video',
  'mp4-to-mp3': '/video-to-audio',
  'extract-audio': '/video-to-audio',

  // New High-Traffic Tool Pack Aliases (Exam Pack, OCR, Builders, Bulk)
  'name-on-photo': '/name-date-on-photo',
  'date-on-photo': '/name-date-on-photo',
  'ssc-photo-maker': '/name-date-on-photo',
  'photo-sign-joiner': '/photo-signature-joiner',
  'join-photo-signature': '/photo-signature-joiner',
  'merge-photo-signature': '/photo-signature-joiner',
  ocr: '/image-to-text-ocr',
  'image-ocr': '/image-to-text-ocr',
  'photo-to-text': '/image-to-text-ocr',
  'pdf-ocr': '/pdf-to-text-ocr',
  'scanned-pdf-to-text': '/pdf-to-text-ocr',
  resume: '/resume-builder',
  'cv-builder': '/resume-builder',
  'resume-maker': '/resume-builder',
  biodata: '/biodata-maker',
  'marriage-biodata': '/biodata-maker',
  'shaadi-biodata': '/biodata-maker',
  invoice: '/invoice-generator',
  'gst-invoice': '/invoice-generator',
  'bill-maker': '/invoice-generator',
  'bulk-image': '/bulk-image-converter',
  'batch-image-converter': '/bulk-image-converter',
  'bulk-pdf': '/bulk-pdf-compressor',
  'batch-pdf-compressor': '/bulk-pdf-compressor',

  // Category & Information Shortcuts
  blog: '/guides',
  articles: '/guides',
  help: '/guides',
  privacy: '/privacy-policy',
  tos: '/terms',
  'terms-of-service': '/terms',
  tools: '/#tool-directory',
  'all-tools': '/#tool-directory',
  convert: '/#tool-directory',
  converters: '/#tool-directory',
  'pdf-tools': '/?category=organize-pdf#tool-directory',
  'image-tools': '/?category=image-exam#tool-directory',
  'exam-tools': '/?category=image-exam#tool-directory',
  'ocr-tools': '/?category=builders-ocr#tool-directory',
  'bulk-tools': '/?category=bulk-batch#tool-directory',
  'data-tools': '/?category=data-convert#tool-directory',
  'media-tools': '/?category=audio-video#tool-directory',
};

/**
 * Resolves a raw URL slug (including underscores, uppercase, extra hyphens, or common aliases)
 * to a canonical redirect target path, or null if no redirect applies.
 */
export function resolveSmartRedirect(rawSlug: string): string | null {
  const normalized = rawSlug
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[_\s]+/g, '-');

  if (!normalized) return null;

  // Direct alias match
  if (ROUTE_REDIRECT_MAP[normalized]) {
    return ROUTE_REDIRECT_MAP[normalized];
  }

  // Case/underscore normalized match to an actual tool slug (e.g., /PDF_TO_WORD -> /pdf-to-word)
  if (normalized !== rawSlug && TOOL_BY_SLUG[normalized]) {
    return `/${normalized}`;
  }

  // Compact match ignoring hyphens (e.g., /editpdf -> /edit-pdf, /mergepdf -> /merge-pdf)
  const compact = normalized.replace(/-/g, '');
  const compactHit = TOOLS.find((t) => t.slug.replace(/-/g, '') === compact);
  if (compactHit && compactHit.slug !== rawSlug) {
    return `/${compactHit.slug}`;
  }

  return null;
}

/**
 * Instant "From -> To" Guided Finder pairs for new visitors who know what file they have
 * and what they want to do with it.
 */
export interface QuickFormatOption {
  id: string;
  label: string;
  targets: {
    label: string;
    slug: string;
  }[];
}

export const QUICK_CONVERTER_PATHS: QuickFormatOption[] = [
  {
    id: 'pdf',
    label: 'PDF Document (.pdf)',
    targets: [
      { label: 'Edit PDF Text, Forms & Sign', slug: 'edit-pdf' },
      { label: 'Convert to Word (.docx)', slug: 'pdf-to-word' },
      { label: 'Extract Scanned Text (OCR)', slug: 'pdf-to-text-ocr' },
      { label: 'Compress PDF to 100 KB (Exam)', slug: 'compress-pdf-to-100kb' },
      { label: 'Bulk Compress Multiple PDFs', slug: 'bulk-pdf-compressor' },
      { label: 'Compress PDF (Smaller Size)', slug: 'compress-pdf' },
      { label: 'Merge Multiple PDFs', slug: 'merge-pdf' },
      { label: 'Split / Extract Pages', slug: 'split-pdf' },
      { label: 'Convert to JPG Images', slug: 'pdf-to-jpg' },
      { label: 'Sign PDF Document', slug: 'sign-pdf' },
    ],
  },
  {
    id: 'image',
    label: 'Image / Photo (JPG, PNG, WebP)',
    targets: [
      { label: 'Add Name & Date on Photo (SSC/UPSC)', slug: 'name-date-on-photo' },
      { label: 'Join Photo + Signature (Exam)', slug: 'photo-signature-joiner' },
      { label: 'Extract Text from Photo (OCR)', slug: 'image-to-text-ocr' },
      { label: 'Bulk Convert 20+ Images to ZIP', slug: 'bulk-image-converter' },
      { label: 'Compress Image to 20 KB (Exam)', slug: 'compress-image-to-20kb' },
      { label: 'Compress Photo to 50 KB (Exam)', slug: 'compress-photo-to-50kb' },
      { label: 'Make Passport Size Photo', slug: 'passport-photo-maker' },
      { label: 'Resize Signature for Forms', slug: 'signature-resizer' },
      { label: 'Convert Images to PDF', slug: 'jpg-to-pdf' },
      { label: 'Remove Background (Transparent)', slug: 'remove-background' },
    ],
  },
  {
    id: 'create',
    label: 'Create New Document (From Scratch)',
    targets: [
      { label: 'Build ATS Resume PDF', slug: 'resume-builder' },
      { label: 'Make Indian Marriage / Job Biodata PDF', slug: 'biodata-maker' },
      { label: 'Create GST / Freelance Invoice PDF', slug: 'invoice-generator' },
      { label: 'Generate QR Code (UPI / Wi-Fi / URL)', slug: 'qr-code-generator' },
    ],
  },
  {
    id: 'office',
    label: 'Word / Excel / Text Document',
    targets: [
      { label: 'Word (.docx) to PDF', slug: 'word-to-pdf' },
      { label: 'Excel (.xlsx) to PDF', slug: 'excel-to-pdf' },
      { label: 'Excel (.xlsx) to CSV', slug: 'excel-to-csv' },
      { label: 'Excel (.xlsx) to JSON', slug: 'excel-to-json' },
      { label: 'Word (.docx) to HTML', slug: 'word-to-html' },
      { label: 'Word (.docx) to Plain Text', slug: 'word-to-text' },
      { label: 'Markdown to HTML', slug: 'markdown-to-html' },
    ],
  },
  {
    id: 'data',
    label: 'Data & Archive (CSV, JSON, XML, ZIP)',
    targets: [
      { label: 'CSV to Excel (.xlsx)', slug: 'csv-to-excel' },
      { label: 'CSV to JSON', slug: 'csv-to-json' },
      { label: 'JSON to CSV', slug: 'json-to-csv' },
      { label: 'JSON to Excel (.xlsx)', slug: 'json-to-excel' },
      { label: 'XML to JSON', slug: 'xml-to-json' },
      { label: 'Bundle Files into ZIP', slug: 'files-to-zip' },
      { label: 'Generate QR Code (UPI / Wi-Fi / URL)', slug: 'qr-code-generator' },
    ],
  },
  {
    id: 'media',
    label: 'Audio / Video (MP3, WAV, MP4)',
    targets: [
      { label: 'Compress Video File', slug: 'compress-video' },
      { label: 'Compress Audio / MP3', slug: 'compress-audio' },
      { label: 'Extract Audio from Video', slug: 'video-to-audio' },
      { label: 'Convert Audio to WAV', slug: 'audio-to-wav' },
    ],
  },
];

/**
 * Ranks matching tools for instant search suggestions (exact name/slug prefix first).
 */
export function rankToolsForQuery(query: string, limit = 6): ToolSpec[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: { tool: ToolSpec; score: number }[] = [];

  for (const tool of TOOLS) {
    const name = tool.name.toLowerCase();
    const slug = tool.slug.toLowerCase();
    const pair = `${tool.fromFormat} to ${tool.toFormat}`.toLowerCase();
    const haystack = `${name} ${slug} ${pair} ${tool.shortDesc.toLowerCase()} ${tool.primaryKeyword.toLowerCase()} ${tool.categoryLabel.toLowerCase()}`;

    if (!tokens.every((t) => haystack.includes(t))) continue;

    let score = 10;
    if (name === q || slug === q) score += 100;
    else if (name.startsWith(q) || slug.startsWith(q)) score += 60;
    else if (pair.includes(q)) score += 45;
    else if (name.includes(q)) score += 30;
    if (tool.featured) score += 5;

    scored.push({ tool, score });
  }

  scored.sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name));
  return scored.slice(0, limit).map((s) => s.tool);
}

const RECENT_TOOLS_KEY = 'fm_recent_tool_slugs_v1';

export function recordRecentToolSlug(slug: string): void {
  if (typeof window === 'undefined' || !TOOL_BY_SLUG[slug]) return;
  try {
    const prev = getRecentToolSlugs();
    const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 4);
    window.localStorage.setItem(RECENT_TOOLS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage restrictions in private browsing
  }
}

export function getRecentToolSlugs(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_TOOLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s): s is string => typeof s === 'string' && Boolean(TOOL_BY_SLUG[s]));
  } catch {
    return [];
  }
}
