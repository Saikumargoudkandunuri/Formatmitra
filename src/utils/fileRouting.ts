export interface FileSummaryInput {
  name: string;
  type: string;
  size: number;
}

export interface FileDropRecommendation {
  slug: string;
  label: string;
  reason: string;
  primary?: boolean;
}

export interface FileDropInspection {
  detectedKind: 'pdf' | 'image' | 'word' | 'spreadsheet' | 'data' | 'audio' | 'video' | 'other';
  detectedLabel: string;
  summary: string;
  recommendations: FileDropRecommendation[];
}

function getExt(name: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

function isPdfFile(f: FileSummaryInput): boolean {
  return f.type === 'application/pdf' || getExt(f.name) === 'pdf';
}

function isImageFile(f: FileSummaryInput): boolean {
  const ext = getExt(f.name);
  return (
    f.type.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'svg', 'bmp', 'gif', 'ico'].includes(ext)
  );
}

function isWordFile(f: FileSummaryInput): boolean {
  const ext = getExt(f.name);
  return (
    ext === 'docx' ||
    f.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
}

function isSpreadsheetFile(f: FileSummaryInput): boolean {
  const ext = getExt(f.name);
  return (
    ['xlsx', 'xls', 'ods'].includes(ext) ||
    f.type.includes('spreadsheet') ||
    f.type.includes('excel')
  );
}

function isDataFile(f: FileSummaryInput): boolean {
  const ext = getExt(f.name);
  return ['csv', 'json', 'xml', 'md', 'markdown', 'html', 'htm', 'txt'].includes(ext);
}

function isAudioFile(f: FileSummaryInput): boolean {
  const ext = getExt(f.name);
  return f.type.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext);
}

function isVideoFile(f: FileSummaryInput): boolean {
  const ext = getExt(f.name);
  return f.type.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext);
}

/**
 * Pure detector for the Homepage "Drop Any File" Auto-Router.
 * Inspects file count, MIME/extension, and size to recommend the top matching tools.
 */
export function detectFileDropRecommendations(
  files: FileSummaryInput[]
): FileDropInspection | null {
  if (!files || files.length === 0) return null;

  const count = files.length;
  const first = files[0];
  const ext = getExt(first.name);
  const allPdfs = files.every(isPdfFile);
  const allImages = files.every(isImageFile);

  if (allPdfs && count > 1) {
    return {
      detectedKind: 'pdf',
      detectedLabel: `${count} PDF Documents`,
      summary: 'Multiple PDFs detected — merge them, compress in bulk, or interleave pages.',
      recommendations: [
        { slug: 'merge-pdf', label: 'Merge PDFs into One', reason: 'Combine in exact order', primary: true },
        { slug: 'bulk-pdf-compressor', label: 'Bulk Compress All PDFs', reason: 'Shrink all into 1 ZIP' },
        { slug: 'files-to-zip', label: 'Bundle into ZIP', reason: 'Single compressed archive' },
      ],
    };
  }

  if (allPdfs && count === 1) {
    const isLarge = first.size > 120 * 1024;
    return {
      detectedKind: 'pdf',
      detectedLabel: 'PDF Document (.pdf)',
      summary: isLarge
        ? 'PDF is over 120 KB — compress for portals, edit text, convert to Word, or run OCR.'
        : 'PDF ready — edit text directly, convert to Word, extract scanned text, or sign.',
      recommendations: [
        {
          slug: isLarge ? 'compress-pdf-to-100kb' : 'edit-pdf',
          label: isLarge ? 'Compress PDF to 100 KB' : 'Edit PDF Text & Sign',
          reason: isLarge ? 'Hit strict portal limits' : 'Sejda-style visual editor',
          primary: true,
        },
        {
          slug: isLarge ? 'edit-pdf' : 'pdf-to-word',
          label: isLarge ? 'Edit PDF Text & Sign' : 'Convert PDF to Word',
          reason: isLarge ? 'Modify text cleanly' : 'Editable .docx output',
        },
        { slug: 'pdf-to-text-ocr', label: 'Scanned PDF to Text (OCR)', reason: 'Extract English/Hindi text' },
        { slug: 'compress-pdf', label: 'Compress PDF', reason: 'Custom quality preset' },
      ],
    };
  }

  if (allImages && count > 1) {
    return {
      detectedKind: 'image',
      detectedLabel: `${count} Images`,
      summary: 'Multiple images detected — batch convert/compress, join Photo + Sign, or create a PDF.',
      recommendations: [
        {
          slug: 'bulk-image-converter',
          label: `Bulk Convert ${count} Images`,
          reason: 'Resize, compress & ZIP all',
          primary: true,
        },
        { slug: 'jpg-to-pdf', label: 'Combine Images to PDF', reason: 'Single A4/Letter PDF' },
        ...(count === 2
          ? [{ slug: 'photo-signature-joiner', label: 'Photo + Signature Joiner', reason: 'Side-by-side or stacked' }]
          : []),
        { slug: 'files-to-zip', label: 'Bundle into ZIP', reason: 'Archive without re-encoding' },
      ],
    };
  }

  if (allImages && count === 1) {
    if (ext === 'svg') {
      return {
        detectedKind: 'image',
        detectedLabel: 'SVG Vector Image',
        summary: 'Vector graphic detected — export crisp Retina PNG or favicon ICO.',
        recommendations: [
          { slug: 'svg-to-png', label: 'SVG to PNG (Retina)', reason: 'Up to 4x sharp export', primary: true },
          { slug: 'image-to-ico', label: 'Image to Favicon ICO', reason: 'Multi-size browser icon' },
        ],
      };
    }
    if (ext === 'webp') {
      return {
        detectedKind: 'image',
        detectedLabel: 'WebP Image',
        summary: 'WebP image detected — convert to PNG/JPG, shrink to 50 KB, or extract text.',
        recommendations: [
          { slug: 'webp-to-png', label: 'WebP to PNG', reason: 'Universal lossless PNG', primary: true },
          { slug: 'webp-to-jpg', label: 'WebP to JPG', reason: 'Portal-ready JPG' },
          { slug: 'image-to-text-ocr', label: 'Image to Text (OCR)', reason: 'Extract English/Hindi text' },
          { slug: 'compress-photo-to-50kb', label: 'Compress Photo to 50 KB', reason: 'SSC / UPSC exam limit' },
        ],
      };
    }
    return {
      detectedKind: 'image',
      detectedLabel: `${ext ? ext.toUpperCase() : 'Image'} Photo`,
      summary: 'Image ready — stamp Name & Date, shrink to 20–50 KB, extract text via OCR, or convert.',
      recommendations: [
        { slug: 'compress-photo-to-50kb', label: 'Compress Photo to 50 KB', reason: 'Exact exam KB limit', primary: true },
        { slug: 'name-date-on-photo', label: 'Add Name & Date on Photo', reason: 'SSC / UPSC white band' },
        { slug: 'image-to-text-ocr', label: 'Image to Text (OCR)', reason: 'Copy text locally' },
        { slug: 'passport-photo-maker', label: 'Passport Photo Maker', reason: '35×45 mm + print sheet' },
      ],
    };
  }

  if (isWordFile(first)) {
    return {
      detectedKind: 'word',
      detectedLabel: 'Word Document (.docx)',
      summary: 'Word file detected — convert to clean PDF, HTML, or plain text locally.',
      recommendations: [
        { slug: 'word-to-pdf', label: 'Word to PDF', reason: 'Print-ready A4 PDF', primary: true },
        { slug: 'word-to-html', label: 'Word to Clean HTML', reason: 'Semantic web markup' },
        { slug: 'word-to-text', label: 'Word to Plain Text', reason: 'Strip all formatting' },
      ],
    };
  }

  if (isSpreadsheetFile(first)) {
    return {
      detectedKind: 'spreadsheet',
      detectedLabel: 'Excel Spreadsheet',
      summary: 'Spreadsheet detected — export to PDF, CSV, or structured JSON.',
      recommendations: [
        { slug: 'excel-to-pdf', label: 'Excel to PDF', reason: 'Formatted table PDF', primary: true },
        { slug: 'excel-to-csv', label: 'Excel to CSV', reason: 'Clean comma-separated' },
        { slug: 'excel-to-json', label: 'Excel to JSON', reason: 'Structured JSON array' },
      ],
    };
  }

  if (isDataFile(first)) {
    if (ext === 'csv') {
      return {
        detectedKind: 'data',
        detectedLabel: 'CSV Data File',
        summary: 'CSV detected — convert directly to Excel workbook or JSON.',
        recommendations: [
          { slug: 'csv-to-excel', label: 'CSV to Excel (.xlsx)', reason: 'Styled worksheet', primary: true },
          { slug: 'csv-to-json', label: 'CSV to JSON', reason: 'Clean JSON records' },
          { slug: 'excel-to-pdf', label: 'CSV to PDF Table', reason: 'Shareable PDF report' },
        ],
      };
    }
    if (ext === 'json') {
      return {
        detectedKind: 'data',
        detectedLabel: 'JSON File',
        summary: 'JSON detected — convert to CSV or Excel spreadsheet.',
        recommendations: [
          { slug: 'json-to-csv', label: 'JSON to CSV', reason: 'Tabular spreadsheet CSV', primary: true },
          { slug: 'json-to-excel', label: 'JSON to Excel (.xlsx)', reason: 'Native workbook' },
        ],
      };
    }
    if (ext === 'xml') {
      return {
        detectedKind: 'data',
        detectedLabel: 'XML File',
        summary: 'XML document detected — transform cleanly to JSON.',
        recommendations: [
          { slug: 'xml-to-json', label: 'XML to JSON', reason: 'Structured JSON object', primary: true },
          { slug: 'files-to-zip', label: 'Bundle into ZIP', reason: 'Compress archive' },
        ],
      };
    }
    if (ext === 'md' || ext === 'markdown') {
      return {
        detectedKind: 'data',
        detectedLabel: 'Markdown Document',
        summary: 'Markdown detected — convert to styled HTML or A4 PDF.',
        recommendations: [
          { slug: 'markdown-to-html', label: 'Markdown to HTML', reason: 'Clean HTML markup', primary: true },
          { slug: 'html-to-pdf', label: 'Markdown to PDF', reason: 'Printable PDF document' },
        ],
      };
    }
    return {
      detectedKind: 'data',
      detectedLabel: `${ext ? ext.toUpperCase() : 'Text'} Document`,
      summary: 'Text/HTML document detected — generate a clean PDF or ZIP archive.',
      recommendations: [
        { slug: 'html-to-pdf', label: 'HTML / Text to PDF', reason: 'Paginated A4 PDF', primary: true },
        { slug: 'files-to-zip', label: 'Bundle into ZIP', reason: 'Compress archive' },
      ],
    };
  }

  if (isAudioFile(first)) {
    return {
      detectedKind: 'audio',
      detectedLabel: 'Audio File',
      summary: 'Audio track detected — compress size or export standard PCM WAV.',
      recommendations: [
        { slug: 'compress-audio', label: 'Compress Audio', reason: 'Smaller voice/music file', primary: true },
        { slug: 'audio-to-wav', label: 'Convert Audio to WAV', reason: '16-bit PCM WAV' },
      ],
    };
  }

  if (isVideoFile(first)) {
    return {
      detectedKind: 'video',
      detectedLabel: 'Video File',
      summary: 'Video detected — shrink file size or extract clean audio track.',
      recommendations: [
        { slug: 'compress-video', label: 'Compress Video', reason: '720p / 480p / 360p WebM', primary: true },
        { slug: 'video-to-audio', label: 'Extract Audio from Video', reason: 'Export WAV track' },
      ],
    };
  }

  return {
    detectedKind: 'other',
    detectedLabel: `${count} ${count === 1 ? 'File' : 'Files'}`,
    summary: 'Bundle any file types cleanly into a local ZIP archive.',
    recommendations: [
      { slug: 'files-to-zip', label: 'Bundle Files to ZIP', reason: 'Zero-upload local archive', primary: true },
    ],
  };
}

export interface ChainToolSuggestion {
  slug: string;
  label: string;
}

/**
 * Pure mapper for ResultPanel One-Click Tool Chaining ("Continue with this file →").
 * Never suggests the tool the user just ran.
 */
export function getNextChainTools(
  currentSlug: string,
  filename: string,
  mimeType: string
): ChainToolSuggestion[] {
  const ext = getExt(filename);
  const isPdf = mimeType === 'application/pdf' || ext === 'pdf';
  const isImg =
    mimeType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
  const isDocx =
    ext === 'docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isXlsx = ext === 'xlsx' || mimeType.includes('spreadsheet');
  const isCsv = ext === 'csv' || mimeType === 'text/csv';
  const isJson = ext === 'json' || mimeType === 'application/json';
  const isAudio = mimeType.startsWith('audio/') || ['wav', 'mp3', 'ogg'].includes(ext);
  const isVideo = mimeType.startsWith('video/') || ['webm', 'mp4'].includes(ext);

  let candidates: ChainToolSuggestion[] = [];

  if (isPdf) {
    if (
      currentSlug === 'resume-builder' ||
      currentSlug === 'biodata-maker' ||
      currentSlug === 'invoice-generator'
    ) {
      candidates = [
        { slug: 'compress-pdf-to-100kb', label: 'Compress to 100 KB' },
        { slug: 'sign-pdf', label: 'Add Signature' },
        { slug: 'edit-pdf', label: 'Edit PDF' },
        { slug: 'watermark-pdf', label: 'Add Watermark' },
      ];
    } else if (currentSlug.startsWith('compress-pdf')) {
      candidates = [
        { slug: 'sign-pdf', label: 'Sign PDF' },
        { slug: 'edit-pdf', label: 'Edit PDF' },
        { slug: 'merge-pdf', label: 'Merge with Another PDF' },
        { slug: 'pdf-to-jpg', label: 'Convert to JPG' },
      ];
    } else {
      candidates = [
        { slug: 'compress-pdf-to-100kb', label: 'Compress to 100 KB' },
        { slug: 'edit-pdf', label: 'Edit PDF' },
        { slug: 'sign-pdf', label: 'Sign PDF' },
        { slug: 'pdf-to-word', label: 'PDF to Word' },
      ];
    }
  } else if (isImg) {
    if (currentSlug === 'name-date-on-photo') {
      candidates = [
        { slug: 'photo-signature-joiner', label: 'Join with Signature' },
        { slug: 'compress-photo-to-50kb', label: 'Shrink to 50 KB' },
        { slug: 'compress-image-to-20kb', label: 'Shrink to 20 KB' },
        { slug: 'jpg-to-pdf', label: 'Save as PDF' },
      ];
    } else if (currentSlug === 'passport-photo-maker') {
      candidates = [
        { slug: 'name-date-on-photo', label: 'Add Name & Date' },
        { slug: 'photo-signature-joiner', label: 'Join with Signature' },
        { slug: 'compress-photo-to-50kb', label: 'Shrink to 50 KB' },
        { slug: 'jpg-to-pdf', label: 'Convert to PDF' },
      ];
    } else if (currentSlug === 'remove-background') {
      candidates = [
        { slug: 'passport-photo-maker', label: 'Passport Photo' },
        { slug: 'name-date-on-photo', label: 'Add Name & Date' },
        { slug: 'compress-photo-to-50kb', label: 'Shrink to 50 KB' },
        { slug: 'png-to-jpg', label: 'Convert to JPG' },
      ];
    } else {
      candidates = [
        { slug: 'compress-photo-to-50kb', label: 'Shrink to 50 KB' },
        { slug: 'name-date-on-photo', label: 'Add Name & Date' },
        { slug: 'image-to-text-ocr', label: 'Extract Text (OCR)' },
        { slug: 'jpg-to-pdf', label: 'Convert to PDF' },
      ];
    }
  } else if (isDocx) {
    candidates = [
      { slug: 'word-to-pdf', label: 'Convert Back to PDF' },
      { slug: 'word-to-html', label: 'Export to HTML' },
      { slug: 'files-to-zip', label: 'Bundle in ZIP' },
    ];
  } else if (isXlsx) {
    candidates = [
      { slug: 'excel-to-pdf', label: 'Export to PDF' },
      { slug: 'excel-to-csv', label: 'Convert to CSV' },
      { slug: 'excel-to-json', label: 'Convert to JSON' },
    ];
  } else if (isCsv) {
    candidates = [
      { slug: 'csv-to-excel', label: 'Convert to Excel' },
      { slug: 'csv-to-json', label: 'Convert to JSON' },
      { slug: 'excel-to-pdf', label: 'Export as PDF' },
    ];
  } else if (isJson) {
    candidates = [
      { slug: 'json-to-csv', label: 'Convert to CSV' },
      { slug: 'json-to-excel', label: 'Convert to Excel' },
    ];
  } else if (isAudio) {
    candidates = [
      { slug: 'compress-audio', label: 'Compress Audio' },
      { slug: 'files-to-zip', label: 'Archive in ZIP' },
    ];
  } else if (isVideo) {
    candidates = [
      { slug: 'video-to-audio', label: 'Extract Audio' },
      { slug: 'files-to-zip', label: 'Archive in ZIP' },
    ];
  }

  return candidates.filter((c) => c.slug !== currentSlug).slice(0, 4);
}
