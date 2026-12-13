import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Link } from 'react-router-dom';
import type { ToolSpec } from '../../data/tools';
import { FileDropzone } from '../FileDropzone';
import { ResultPanel, triggerBlobDownload, type ProcessedOutput } from '../ResultPanel';
import {
  mergePdfs,
  splitPdfByRanges,
  splitPdfEveryN,
  splitPdfByMaxBytes,
  extractPdfPages,
  deletePdfPages,
  alternateMixPdfs,
  splitPdfInHalf,
  rotatePdfPages,
  cropPdfPages,
  resizePdfPages,
  watermarkPdf,
  addPageNumbersPdf,
  addHeaderFooterPdf,
  applyBatesNumbering,
  imposeNupPdf,
  readPdfMetadata,
  updatePdfMetadata,
  readPdfFormFields,
  fillPdfFormFields,
  flattenPdfForms,
  repairPdfStructure,
  imagesToPdf,
  textBlocksToPdf,
  getPdfPageCount,
  type StampPosition,
  type PdfMetadataValues,
  type DetectedFormField,
} from '../../utils/pdfLibOps';
import {
  compressPdfLocal,
  grayscalePdfLocal,
  flattenPdfVisualLocal,
  deskewPdfLocal,
  pdfToImagesLocal,
  pdfToWordDocxLocal,
  pdfToExcelXlsxLocal,
  pdfToPowerPointPptxLocal,
  pdfToTextAndMarkdownLocal,
  wordDocxToPdfLocal,
  excelToPdfLocal,
  compareTwoPdfsLocal,
  extractPdfBundleZipLocal,
  renderPdfPageCanvas,
} from '../../utils/pdfRenderOps';
import {
  formatBatesLabel,
  stripHtmlToBlocks,
  bytesToBlob,
  type DiffSummary,
} from '../../utils/toolMath';
import {
  createSamplePdfFile,
  createSampleDocxFile,
  createSampleExcelFile,
  createSampleImageFile,
} from '../../utils/sampleFiles';
import { useAppState } from '../../context/AppStateContext';
import { PdfWithoutSelectableTextError } from '../../utils/pdfWordExport';

async function fileToImageItem(
  file: File
): Promise<{ bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }> {
  if (file.type === 'image/jpeg' || file.type === 'image/png') {
    return {
      bytes: new Uint8Array(await file.arrayBuffer()),
      mime: file.type,
    };
  }
  // Transcode WebP/BMP via Canvas to PNG
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(`Unable to decode ${file.name}`));
      i.src = url;
    });
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d')?.drawImage(img, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) => {
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
    });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/png' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PdfStandardWorkspace({ tool }: { tool: ToolSpec }) {
  const { consumeFilesForTool } = useAppState();
  const [files, setFiles] = useState<File[]>([]);
  const [handoffBanner, setHandoffBanner] = useState<string | null>(null);
  const [secondFiles, setSecondFiles] = useState<File[]>([]);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [firstPagePreview, setFirstPagePreview] = useState<string | null>(null);

  const [loadingSample, setLoadingSample] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [offerPdfOcr, setOfferPdfOcr] = useState(false);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  // Split / Extract / Delete options
  const [splitMode, setSplitMode] = useState<'ranges' | 'every-n' | 'burst'>('ranges');
  const [rangeSpec, setRangeSpec] = useState('1-2');
  const [everyN, setEveryN] = useState(1);
  const [maxSizeKb, setMaxSizeKb] = useState(150);

  // Alternate & Mix options
  const [mixStep, setMixStep] = useState(1);
  const [mixReverseB, setMixReverseB] = useState(true);

  // Split in Half options
  const [halfDirection, setHalfDirection] = useState<'vertical' | 'horizontal'>('vertical');
  const [halfRatio, setHalfRatio] = useState(50);
  const [halfRtl, setHalfRtl] = useState(false);

  // Compress PDF options
  const [compressMode, setCompressMode] = useState<'preset' | 'target-kb'>(
    tool.targetKb ? 'target-kb' : 'preset'
  );
  const [compressPreset, setCompressPreset] = useState<'extreme' | 'recommended' | 'high'>('recommended');
  const [targetKb, setTargetKb] = useState(tool.targetKb ?? 100);
  const [compressGrayscale, setCompressGrayscale] = useState(Boolean(tool.targetKb && tool.targetKb <= 100));

  // Grayscale / Flatten / Repair / Deskew
  const [contrastBoost, setContrastBoost] = useState(true);
  const [flattenVisual, setFlattenVisual] = useState(false);
  const [repairDeep, setRepairDeep] = useState(false);
  const [deskewAngle, setDeskewAngle] = useState(2.0);

  // Convert From PDF
  const [docxPageBreaks, setDocxPageBreaks] = useState(true);
  const [docxHeadings, setDocxHeadings] = useState(true);
  const [excelCombine, setExcelCombine] = useState(false);
  const [pptxRatio, setPptxRatio] = useState<'LAYOUT_16x9' | 'LAYOUT_4x3'>('LAYOUT_16x9');
  const [pptxNotes, setPptxNotes] = useState(true);
  const [imgScale, setImgScale] = useState(2);
  const [imgQuality, setImgQuality] = useState(90);
  const [txtPageMarkers, setTxtPageMarkers] = useState(true);
  const [renderedGallery, setRenderedGallery] = useState<{ name: string; dataUrl: string; blob: Blob }[]>([]);

  // Convert To PDF
  const [imgPageSize, setImgPageSize] = useState<'A4' | 'LETTER' | 'FIT'>('A4');
  const [docOrientation, setDocOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [docMargin, setDocMargin] = useState(24);
  const [htmlTitle, setHtmlTitle] = useState('FormatMitra Document');
  const [htmlInput, setHtmlInput] = useState(
    '# Quarterly Operations Summary\n\nAll files processed through FormatMitra remain strictly inside your browser memory.\n\n## Key Deliverables\n- Dedicated indexable URLs for every PDF, image, and media tool\n- Zero server upload latency and full document confidentiality\n- Clean A4 or US Letter pagination ready for printing'
  );
  const [htmlFontSize, setHtmlFontSize] = useState(11);

  // Rotate / Crop / Resize / Watermark / Page Numbers / Header-Footer / Bates / N-Up
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [rotateTarget, setRotateTarget] = useState<'all' | 'odd' | 'even' | 'custom'>('all');
  const [cropMargins, setCropMargins] = useState({ top: 8, right: 8, bottom: 8, left: 8 });
  const [resizeKey, setResizeKey] = useState<'A4' | 'LETTER' | 'LEGAL' | 'A3'>('A4');
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmSize, setWmSize] = useState(42);
  const [wmOpacity, setWmOpacity] = useState(25);
  const [wmAngle, setWmAngle] = useState(45);
  const [wmColor, setWmColor] = useState('#DC2626');
  const [wmTiled, setWmTiled] = useState(false);

  const [pnPos, setPnPos] = useState<StampPosition>('bottom-center');
  const [pnFormat, setPnFormat] = useState<'number' | 'of-total' | 'slash'>('of-total');
  const [pnStart, setPnStart] = useState(1);
  const [pnSkipFirst, setPnSkipFirst] = useState(false);
  const [pnSize, setPnSize] = useState(10);

  const [hf, setHf] = useState({
    headerLeft: 'FormatMitra',
    headerCenter: '',
    headerRight: 'Confidential',
    footerLeft: '',
    footerCenter: 'Page {page} of {total}',
    footerRight: '',
    fontSize: 9,
    skipFirst: false,
  });

  const [bates, setBates] = useState({
    prefix: 'CASE-2026-',
    suffix: '',
    startNumber: 1,
    digits: 6,
    position: 'bottom-right' as StampPosition,
    fontSize: 10,
  });

  const [nUpVal, setNUpVal] = useState<2 | 4>(2);
  const [nUpBorder, setNUpBorder] = useState(true);

  // Metadata state
  const [meta, setMeta] = useState<PdfMetadataValues>({
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: '',
    producer: '',
  });

  // Form fields state
  const [formFields, setFormFields] = useState<DetectedFormField[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [formFlatten, setFormFlatten] = useState(false);

  // Compare PDF state
  const [diffResult, setDiffResult] = useState<DiffSummary | null>(null);
  const [diffOnlyChanges, setDiffOnlyChanges] = useState(false);

  // Extract PDF bundle options
  const [bundleOpts, setBundleOpts] = useState({
    includeText: true,
    includeMeta: true,
    includeImages: true,
  });

  // Reset state on slug change and pick up any handoff files
  useEffect(() => {
    const incoming = consumeFilesForTool(tool.slug);
    if (incoming && incoming.files.length > 0) {
      setFiles(incoming.files);
      setHandoffBanner(
        `Loaded ${incoming.files.length} file${incoming.files.length === 1 ? '' : 's'} directly from ${incoming.sourceLabel}.`
      );
    } else {
      setFiles([]);
      setHandoffBanner(null);
    }
    setSecondFiles([]);
    setPageCount(null);
    setFirstPagePreview(null);
    setResult(null);
    setError(null);
    setOfferPdfOcr(false);
    setProgress(0);
    setRenderedGallery([]);
    setDiffResult(null);
    setFormFields([]);
    setCompressMode(tool.targetKb ? 'target-kb' : 'preset');
    setTargetKb(tool.targetKb ?? 100);
    setCompressGrayscale(Boolean(tool.targetKb && tool.targetKb <= 100));
    setDocOrientation(tool.slug === 'excel-to-pdf' ? 'landscape' : 'portrait');
  }, [tool.slug, tool.targetKb, consumeFilesForTool]);

  // Inspect first PDF automatically (page count, metadata, form fields, live visual preview for Crop/Deskew)
  useEffect(() => {
    let cancelled = false;
    async function inspectPdf() {
      if (files.length === 0 || !files[0].name.toLowerCase().endsWith('.pdf')) {
        setPageCount(null);
        setFirstPagePreview(null);
        setFormFields([]);
        return;
      }
      try {
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        const count = await getPdfPageCount(bytes);
        if (cancelled) return;
        setPageCount(count);
        if (count >= 2) setRangeSpec(`1-${Math.min(2, count)}`);
        else setRangeSpec('1');

        if (tool.slug === 'edit-metadata') {
          const m = await readPdfMetadata(bytes);
          if (!cancelled) setMeta(m);
        }
        if (tool.slug === 'fill-pdf-forms') {
          const detected = await readPdfFormFields(bytes);
          if (!cancelled) {
            setFormFields(detected);
            const initVals: Record<string, string | boolean> = {};
            detected.forEach((f) => (initVals[f.name] = f.value));
            setFormValues(initVals);
          }
        }
        if (tool.slug === 'crop-pdf' || tool.slug === 'deskew-pdf') {
          const canvas = await renderPdfPageCanvas(bytes, 1, 1.0);
          if (!cancelled) setFirstPagePreview(canvas.toDataURL('image/jpeg', 0.85));
        }
      } catch {
        // Lenient for repair-pdf
      }
    }
    inspectPdf();
    return () => {
      cancelled = true;
    };
  }, [files, tool.slug]);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setError(null);
    setOfferPdfOcr(false);
    try {
      if (tool.slug === 'word-to-pdf') {
        setFiles([await createSampleDocxFile()]);
      } else if (tool.slug === 'excel-to-pdf') {
        setFiles([await createSampleExcelFile()]);
      } else if (tool.slug === 'jpg-to-pdf') {
        setFiles([await createSampleImageFile('photo')]);
      } else if (tool.slug === 'fill-pdf-forms') {
        setFiles([await createSamplePdfFile('form')]);
      } else if (tool.slug === 'merge-pdf') {
        const [a, b] = await Promise.all([
          createSamplePdfFile('primary'),
          createSamplePdfFile('secondary'),
        ]);
        setFiles([a, b]);
      } else if (tool.requiresTwoInputs) {
        const [a, b] = await Promise.all([
          createSamplePdfFile('primary'),
          createSamplePdfFile('secondary'),
        ]);
        setFiles([a]);
        setSecondFiles([b]);
      } else {
        setFiles([await createSamplePdfFile('primary')]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate sample file.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRun = async () => {
    setProcessing(true);
    setProgress(8);
    setError(null);
    setOfferPdfOcr(false);
    setRenderedGallery([]);
    setDiffResult(null);

    try {
      // HTML / Text to PDF does not require uploaded file
      if (tool.slug === 'html-to-pdf') {
        let content = htmlInput;
        if (files.length > 0) {
          content = await files[0].text();
        }
        const blocks = stripHtmlToBlocks(content);
        if (blocks.length === 0) throw new Error('Enter some text or HTML content first.');
        const outBytes = await textBlocksToPdf(blocks, {
          title: htmlTitle,
          pageSize: imgPageSize === 'LETTER' ? 'LETTER' : 'A4',
          marginPt: 48,
          baseFontSize: htmlFontSize,
        });
        setResult({
          blob: bytesToBlob(outBytes, 'application/pdf'),
          filename: `${htmlTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'document'}.pdf`,
          summaryNote: `Generated clean ${imgPageSize === 'LETTER' ? 'Letter' : 'A4'} PDF from ${blocks.length} content blocks.`,
        });
        return;
      }

      if (files.length === 0) {
        throw new Error('Select a file first or click Load Sample File.');
      }

      const first = files[0];
      const base = first.name.replace(/\.[^.]+$/, '');
      const totalOrigBytes = files.reduce((s, f) => s + f.size, 0);

      // Two-file tools
      if (tool.requiresTwoInputs) {
        if (secondFiles.length === 0) {
          throw new Error('Select the second PDF file as well.');
        }
        const [bufA, bufB] = await Promise.all([
          first.arrayBuffer().then((b) => new Uint8Array(b)),
          secondFiles[0].arrayBuffer().then((b) => new Uint8Array(b)),
        ]);

        if (tool.slug === 'alternate-mix-pdf') {
          const out = await alternateMixPdfs(bufA, bufB, mixStep, mixReverseB);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-mixed.pdf`,
            originalBytes: bufA.byteLength + bufB.byteLength,
            summaryNote: `Interleaved pages from both PDFs (${mixReverseB ? 'second PDF reversed' : 'forward order'}).`,
          });
          return;
        }

        if (tool.slug === 'compare-pdf') {
          const summary = await compareTwoPdfsLocal(bufA, bufB);
          setDiffResult(summary);
          return;
        }
      }

      // Non-PDF inputs -> Convert to PDF
      if (tool.slug === 'jpg-to-pdf') {
        const items = await Promise.all(files.map(fileToImageItem));
        const out = await imagesToPdf(items, {
          pageSize: imgPageSize,
          orientation: docOrientation,
          marginPt: docMargin,
        });
        setResult({
          blob: bytesToBlob(out, 'application/pdf'),
          filename: `${base}-images.pdf`,
          originalBytes: totalOrigBytes,
          summaryNote: `Combined ${files.length} image(s) into a crisp ${imgPageSize} PDF.`,
        });
        return;
      }

      if (tool.slug === 'word-to-pdf') {
        const out = await wordDocxToPdfLocal(await first.arrayBuffer(), {
          pageSize: imgPageSize === 'LETTER' ? 'LETTER' : 'A4',
          marginPt: 48,
        });
        setResult({
          blob: bytesToBlob(out, 'application/pdf'),
          filename: `${base}.pdf`,
          originalBytes: first.size,
          summaryNote: 'Converted Microsoft Word (.docx) locally to PDF.',
        });
        return;
      }

      if (tool.slug === 'excel-to-pdf') {
        const out = await excelToPdfLocal(await first.arrayBuffer(), docOrientation);
        setResult({
          blob: bytesToBlob(out, 'application/pdf'),
          filename: `${base}.pdf`,
          originalBytes: first.size,
          summaryNote: `Converted spreadsheet to formatted ${docOrientation} table PDF.`,
        });
        return;
      }

      // Multi-PDF tools
      if (tool.slug === 'merge-pdf') {
        if (files.length < 2) throw new Error('Select at least 2 PDF files to merge.');
        const bufs = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
        const out = await mergePdfs(bufs);
        const totalP = await getPdfPageCount(out);
        setResult({
          blob: bytesToBlob(out, 'application/pdf'),
          filename: `${base}-merged.pdf`,
          originalBytes: totalOrigBytes,
          summaryNote: `Merged ${files.length} files into 1 PDF (${totalP} total pages).`,
        });
        return;
      }

      if (tool.slug === 'bates-numbering') {
        const payload = await Promise.all(
          files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))
        );
        const outputs = await applyBatesNumbering(payload, bates);
        if (outputs.length === 1) {
          setResult({
            blob: bytesToBlob(outputs[0].bytes, 'application/pdf'),
            filename: outputs[0].name,
            originalBytes: totalOrigBytes,
            summaryNote: `Bates range applied: ${outputs[0].firstLabel} → ${outputs[0].lastLabel}`,
          });
        } else {
          const zip = new JSZip();
          outputs.forEach((o) => zip.file(o.name, o.bytes));
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          setResult({
            blob: zipBlob,
            filename: 'bates-numbered-pdfs.zip',
            originalBytes: totalOrigBytes,
            summaryNote: `${outputs.length} files numbered: ${outputs[0].firstLabel} → ${outputs[outputs.length - 1].lastLabel}`,
          });
        }
        return;
      }

      // Single PDF tools
      const bytes = new Uint8Array(await first.arrayBuffer());

      switch (tool.slug) {
        case 'split-pdf': {
          const parts =
            splitMode === 'burst'
              ? await splitPdfEveryN(bytes, 1)
              : splitMode === 'every-n'
                ? await splitPdfEveryN(bytes, everyN)
                : await splitPdfByRanges(bytes, rangeSpec);
          if (parts.length === 1) {
            setResult({
              blob: bytesToBlob(parts[0].bytes, 'application/pdf'),
              filename: parts[0].name,
              originalBytes: bytes.byteLength,
              summaryNote: 'Split into 1 extracted PDF.',
            });
          } else {
            const zip = new JSZip();
            parts.forEach((p) => zip.file(p.name, p.bytes));
            setResult({
              blob: await zip.generateAsync({ type: 'blob' }),
              filename: `${base}-split-${parts.length}-parts.zip`,
              originalBytes: bytes.byteLength,
              summaryNote: `Created ${parts.length} PDF files bundled inside one ZIP archive.`,
            });
          }
          break;
        }

        case 'split-pdf-by-size': {
          const parts = await splitPdfByMaxBytes(bytes, maxSizeKb * 1024);
          const zip = new JSZip();
          parts.forEach((p) => zip.file(p.name, p.bytes));
          setResult({
            blob: await zip.generateAsync({ type: 'blob' }),
            filename: `${base}-under-${maxSizeKb}kb.zip`,
            originalBytes: bytes.byteLength,
            summaryNote: `Divided into ${parts.length} chunk(s) targeting ≤ ${maxSizeKb} KB each.`,
          });
          break;
        }

        case 'extract-pages': {
          const out = await extractPdfPages(bytes, rangeSpec);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-extracted.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Extracted ${await getPdfPageCount(out)} page(s) matching "${rangeSpec}".`,
          });
          break;
        }

        case 'delete-pages': {
          const out = await deletePdfPages(bytes, rangeSpec);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-cleaned.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Remaining document contains ${await getPdfPageCount(out)} page(s).`,
          });
          break;
        }

        case 'split-pdf-in-half': {
          const out = await splitPdfInHalf(bytes, halfDirection, halfRatio / 100, halfRtl);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-split-halves.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Split spreads into ${await getPdfPageCount(out)} single pages.`,
          });
          break;
        }

        case 'compress-pdf':
        case 'compress-pdf-to-100kb':
        case 'compress-pdf-to-200kb': {
          const res = await compressPdfLocal(
            bytes,
            {
              mode: compressMode,
              preset: compressPreset,
              targetKb,
              grayscale: compressGrayscale,
            },
            (p) => setProgress(p)
          );
          setResult({
            blob: bytesToBlob(res.bytes, 'application/pdf'),
            filename: `${base}-compressed.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Optimized at ${Math.round(res.achievedScale * 100)}% scale & ${Math.round(res.achievedQuality * 100)}% quality.`,
          });
          break;
        }

        case 'grayscale-pdf': {
          const out = await grayscalePdfLocal(bytes, contrastBoost, 1.5);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-grayscale.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: 'Converted all pages to crisp black-and-white grayscale.',
          });
          break;
        }

        case 'flatten-pdf': {
          const out = flattenVisual
            ? await flattenPdfVisualLocal(bytes, 1.6)
            : await flattenPdfForms(bytes);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-flattened.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: flattenVisual
              ? 'All layers flattened visually into non-editable static pages.'
              : 'Interactive form fields flattened while preserving crisp vector text.',
          });
          break;
        }

        case 'repair-pdf': {
          const out = repairDeep
            ? await flattenPdfVisualLocal(bytes, 1.6)
            : await repairPdfStructure(bytes);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-repaired.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Reconstructed clean PDF structure (${await getPdfPageCount(out)} pages recovered).`,
          });
          break;
        }

        case 'deskew-pdf': {
          const out = await deskewPdfLocal(bytes, deskewAngle, 1.5);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-deskewed.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Straightened all pages by ${deskewAngle > 0 ? '+' : ''}${deskewAngle}°.`,
          });
          break;
        }

        case 'pdf-to-word': {
          const res = await pdfToWordDocxLocal(bytes, {
            includePageBreaks: docxPageBreaks,
            detectHeadings: docxHeadings,
          });
          setResult({
            blob: res.blob,
            filename: `${base}.docx`,
            originalBytes: bytes.byteLength,
            summaryNote: res.pagesWithoutText
              ? `Extracted ${res.wordCount} words. ${res.pagesWithoutText} of ${res.pageCount} pages had no selectable text; if those pages are scanned, use PDF OCR for their text.`
              : `Extracted ${res.wordCount} words across ${res.pageCount} page(s) into an editable .docx file.`,
          });
          break;
        }

        case 'pdf-to-excel': {
          const res = await pdfToExcelXlsxLocal(bytes, excelCombine);
          setResult({
            blob: res.blob,
            filename: `${base}.xlsx`,
            originalBytes: bytes.byteLength,
            summaryNote: `Extracted ${res.rowCount} rows across ${res.sheetCount} worksheet(s).`,
          });
          break;
        }

        case 'pdf-to-powerpoint': {
          const res = await pdfToPowerPointPptxLocal(bytes, pptxRatio, pptxNotes);
          setResult({
            blob: res.blob,
            filename: `${base}.pptx`,
            originalBytes: bytes.byteLength,
            summaryNote: `Built ${res.slideCount} presentation slide(s) locally.`,
          });
          break;
        }

        case 'pdf-to-jpg':
        case 'pdf-to-png': {
          const fmt = tool.slug === 'pdf-to-png' ? 'png' : 'jpeg';
          const res = await pdfToImagesLocal(bytes, fmt, imgScale, imgQuality / 100);
          setRenderedGallery(res.images);
          if (res.images.length === 1) {
            setResult({
              blob: res.images[0].blob,
              filename: `${base}.${fmt === 'png' ? 'png' : 'jpg'}`,
              originalBytes: bytes.byteLength,
              summaryNote: `Rendered 1 page at ${imgScale}x resolution.`,
              previewImageUrl: res.images[0].dataUrl,
            });
          } else {
            setResult({
              blob: res.zipBlob,
              filename: `${base}-${fmt === 'png' ? 'png' : 'jpg'}-pages.zip`,
              originalBytes: bytes.byteLength,
              summaryNote: `Rendered ${res.images.length} pages at ${imgScale}x resolution in one ZIP.`,
              previewImageUrl: res.images[0].dataUrl,
            });
          }
          break;
        }

        case 'pdf-to-text':
        case 'pdf-to-markdown': {
          const res = await pdfToTextAndMarkdownLocal(bytes, txtPageMarkers);
          const isMd = tool.slug === 'pdf-to-markdown';
          const content = isMd ? res.markdown : res.plainText;
          setResult({
            blob: new Blob([content], { type: isMd ? 'text/markdown' : 'text/plain' }),
            filename: `${base}.${isMd ? 'md' : 'txt'}`,
            originalBytes: bytes.byteLength,
            summaryNote: `Extracted ${res.wordCount} words across ${res.pageCount} page(s).`,
            previewText: content || 'No selectable text detected in this PDF.',
          });
          break;
        }

        case 'rotate-pdf': {
          const out = await rotatePdfPages(bytes, rotateAngle, rotateTarget, rangeSpec);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-rotated.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Rotated ${rotateTarget} pages permanently by ${rotateAngle}°.`,
          });
          break;
        }

        case 'crop-pdf': {
          const out = await cropPdfPages(bytes, cropMargins);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-cropped.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Trimmed margins (T:${cropMargins.top}% R:${cropMargins.right}% B:${cropMargins.bottom}% L:${cropMargins.left}%).`,
          });
          break;
        }

        case 'resize-pdf': {
          const out = await resizePdfPages(bytes, resizeKey, docMargin);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-${resizeKey.toLowerCase()}.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Standardized all pages proportionally to ${resizeKey}.`,
          });
          break;
        }

        case 'watermark-pdf': {
          const out = await watermarkPdf(bytes, {
            text: wmText,
            fontSize: wmSize,
            opacity: wmOpacity / 100,
            angle: wmAngle,
            colorHex: wmColor,
            tiled: wmTiled,
          });
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-watermarked.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Stamped "${wmText}" watermark (${wmTiled ? 'tiled' : 'centered'}).`,
          });
          break;
        }

        case 'page-numbers': {
          const out = await addPageNumbersPdf(bytes, {
            position: pnPos,
            format: pnFormat,
            startNumber: pnStart,
            skipFirst: pnSkipFirst,
            fontSize: pnSize,
          });
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-numbered.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Added page numbers at ${pnPos.replace('-', ' ')}.`,
          });
          break;
        }

        case 'header-footer': {
          const out = await addHeaderFooterPdf(bytes, hf);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-header-footer.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: 'Applied custom headers and footers across your document.',
          });
          break;
        }

        case 'nup-pdf': {
          const out = await imposeNupPdf(bytes, nUpVal, nUpBorder);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-${nUpVal}up.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: `Combined ${nUpVal} pages per sheet into ${await getPdfPageCount(out)} sheet(s).`,
          });
          break;
        }

        case 'edit-metadata': {
          const out = await updatePdfMetadata(bytes, meta);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-metadata.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: 'Updated embedded PDF document properties cleanly.',
          });
          break;
        }

        case 'fill-pdf-forms': {
          const out = await fillPdfFormFields(bytes, formValues, formFlatten);
          setResult({
            blob: bytesToBlob(out, 'application/pdf'),
            filename: `${base}-filled.pdf`,
            originalBytes: bytes.byteLength,
            summaryNote: formFlatten
              ? 'Filled form fields and locked them permanently.'
              : 'Saved filled interactive PDF form.',
          });
          break;
        }

        case 'extract-pdf-data': {
          const res = await extractPdfBundleZipLocal(bytes, bundleOpts);
          setResult({
            blob: res.zipBlob,
            filename: `${base}-extracted-assets.zip`,
            originalBytes: bytes.byteLength,
            summaryNote: `Bundled ${res.pageCount} page(s) and ${res.wordCount} words into a ZIP archive.`,
          });
          break;
        }

        default:
          throw new Error(`Unsupported tool slug: ${tool.slug}`);
      }
    } catch (err) {
      setOfferPdfOcr(err instanceof PdfWithoutSelectableTextError);
      setError(err instanceof Error ? err.message : 'Something went wrong processing your file.');
    } finally {
      setProcessing(false);
    }
  };

  if (result) {
    return (
      <div className="space-y-6">
        <ResultPanel
          result={result}
          currentSlug={tool.slug}
          onReset={() => {
            setResult(null);
            setFiles([]);
            setSecondFiles([]);
            setRenderedGallery([]);
            setProgress(0);
          }}
        />
        {renderedGallery.length > 1 && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900">
              Individual Page Downloads ({renderedGallery.length} pages)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {renderedGallery.map((img) => (
                <div
                  key={img.name}
                  className="rounded-lg border border-zinc-200 bg-white p-2.5 flex flex-col items-center gap-2"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="h-32 w-auto object-contain rounded border border-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => triggerBlobDownload(img.blob, img.name)}
                    className="text-xs font-medium text-red-600 hover:text-red-700"
                  >
                    Download {img.name}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {handoffBanner && (
        <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-4 py-2.5 text-xs font-medium text-blue-900 dark:text-blue-200">
          {handoffBanner}
        </div>
      )}
      {/* HTML / Text to PDF inline composer */}
      {tool.slug === 'html-to-pdf' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="html-title" className="block text-xs font-medium text-zinc-700 mb-1">
                Document Title
              </label>
              <input
                id="html-title"
                type="text"
                value={htmlTitle}
                onChange={(e) => setHtmlTitle(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="html-psize" className="block text-xs font-medium text-zinc-700 mb-1">
                Page Size &amp; Font
              </label>
              <div className="flex gap-2">
                <select
                  id="html-psize"
                  value={imgPageSize}
                  onChange={(e) => setImgPageSize(e.target.value as 'A4' | 'LETTER')}
                  className="flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm"
                >
                  <option value="A4">A4</option>
                  <option value="LETTER">Letter</option>
                </select>
                <input
                  type="number"
                  aria-label="Base font size"
                  min={8}
                  max={20}
                  value={htmlFontSize}
                  onChange={(e) => setHtmlFontSize(Number(e.target.value) || 11)}
                  className="w-16 rounded-lg border border-zinc-300 bg-white px-2 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="html-editor" className="block text-xs font-medium text-zinc-700 mb-1">
              Paste HTML, Markdown, or Plain Text
            </label>
            <textarea
              id="html-editor"
              rows={9}
              value={htmlInput}
              onChange={(e) => setHtmlInput(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-white p-3.5 font-mono text-xs leading-relaxed"
            />
          </div>

          <FileDropzone
            accept={tool.accept}
            files={files}
            onFilesChange={setFiles}
            label="Or load an .html, .md, or .txt file instead"
          />

          <button
            type="button"
            data-testid="run-tool-btn"
            onClick={handleRun}
            disabled={processing}
            className="px-6 py-3 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
          >
            {processing ? 'Generating PDF...' : 'Generate PDF Document'}
          </button>
        </div>
      ) : tool.requiresTwoInputs ? (
        /* Two-PDF Dropzones for Alternate & Mix and Compare PDF */
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FileDropzone
              inputId="pdf-input-a"
              accept=".pdf,application/pdf"
              files={files}
              onFilesChange={setFiles}
              label={tool.slug === 'compare-pdf' ? 'Original PDF (Version A)' : 'First PDF (Odd / Front Pages)'}
              helperText="Local browser processing — zero uploads."
              onLoadSample={handleLoadSample}
              sampleButtonLabel="Load Both Sample PDFs"
              loadingSample={loadingSample}
            />
            <FileDropzone
              inputId="pdf-input-b"
              accept=".pdf,application/pdf"
              files={secondFiles}
              onFilesChange={setSecondFiles}
              label={tool.slug === 'compare-pdf' ? 'Revised PDF (Version B)' : 'Second PDF (Even / Back Pages)'}
              helperText="Matched directly in browser RAM."
            />
          </div>

          {tool.slug === 'alternate-mix-pdf' && files.length > 0 && secondFiles.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 flex flex-wrap items-center gap-6">
              <div>
                <label htmlFor="mix-step" className="block text-xs font-medium text-zinc-700 mb-1">
                  Pages per alternation step
                </label>
                <input
                  id="mix-step"
                  type="number"
                  min={1}
                  max={10}
                  value={mixStep}
                  onChange={(e) => setMixStep(Number(e.target.value) || 1)}
                  className="w-24 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-zinc-800 pt-4">
                <input
                  type="checkbox"
                  checked={mixReverseB}
                  onChange={(e) => setMixReverseB(e.target.checked)}
                />
                Reverse order of Second PDF (standard back-side stack scan)
              </label>
            </div>
          )}

          {files.length > 0 && secondFiles.length > 0 && (
            <button
              type="button"
              data-testid="run-tool-btn"
              onClick={handleRun}
              disabled={processing}
              className="px-6 py-3 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
            >
              {processing
                ? 'Processing locally...'
                : tool.slug === 'compare-pdf'
                  ? 'Compare PDFs'
                  : 'Alternate & Mix PDFs'}
            </button>
          )}
        </div>
      ) : (
        /* Standard Single or Multi-file Dropzone */
        <FileDropzone
          accept={tool.accept}
          multiple={tool.multiple}
          files={files}
          onFilesChange={setFiles}
          onLoadSample={handleLoadSample}
          sampleButtonLabel={
            tool.slug === 'merge-pdf'
              ? 'Load 2 Sample PDFs'
              : tool.slug === 'word-to-pdf'
                ? 'Load Sample .docx'
                : tool.slug === 'excel-to-pdf'
                  ? 'Load Sample .xlsx'
                  : tool.slug === 'jpg-to-pdf'
                    ? 'Load Sample Image'
                    : tool.slug === 'fill-pdf-forms'
                      ? 'Load Sample Fillable Form'
                      : 'Load Sample 3-Page PDF'
          }
          loadingSample={loadingSample}
        />
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
          {offerPdfOcr && (
            <Link to="/pdf-to-text-ocr" className="ml-2 font-semibold underline underline-offset-2">
              Open PDF OCR
            </Link>
          )}
        </div>
      )}

      {/* COMPARE PDF LIVE DIFF VIEWER */}
      {diffResult && (
        <div
          data-testid="compare-pdf-results"
          className="rounded-xl border border-zinc-200 bg-white overflow-hidden"
        >
          <div className="p-4 sm:p-5 bg-zinc-50 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5 text-sm">
              <span>
                Similarity:{' '}
                <strong className="font-mono tabular-nums text-zinc-950">
                  {diffResult.similarityPercent}%
                </strong>
              </span>
              <span className="text-emerald-700 font-mono tabular-nums">
                +{diffResult.addedCount} added
              </span>
              <span className="text-red-700 font-mono tabular-nums">
                −{diffResult.removedCount} removed
              </span>
              <span className="text-zinc-600 font-mono tabular-nums">
                {diffResult.sameCount} unchanged
              </span>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={diffOnlyChanges}
                  onChange={(e) => setDiffOnlyChanges(e.target.checked)}
                />
                Show differences only
              </label>
              <button
                type="button"
                onClick={() => {
                  const text = diffResult.lines
                    .map((l) => `${l.type === 'added' ? '+ ' : l.type === 'removed' ? '- ' : '  '}${l.text}`)
                    .join('\n');
                  triggerBlobDownload(new Blob([text], { type: 'text/plain' }), 'pdf-comparison-diff.txt');
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-950 rounded-lg hover:bg-zinc-800"
              >
                Download Diff (.txt)
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-auto divide-y divide-zinc-100 font-mono text-xs">
            {diffResult.lines
              .filter((l) => !diffOnlyChanges || l.type !== 'same')
              .map((line, i) => (
                <div
                  key={i}
                  className={`px-4 py-2 flex gap-3 ${
                    line.type === 'added'
                      ? 'bg-emerald-50 text-emerald-950'
                      : line.type === 'removed'
                        ? 'bg-red-50 text-red-950'
                        : 'text-zinc-700'
                  }`}
                >
                  <span className="w-4 shrink-0 font-bold select-none">
                    {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                  </span>
                  <span className="break-words">{line.text}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TOOL-SPECIFIC OPTIONS PANEL WHEN FILES ARE LOADED */}
      {!tool.noFileInput && !tool.requiresTwoInputs && files.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-5 space-y-5">
          {pageCount !== null && (
            <p className="text-xs text-zinc-600">
              Detected <strong className="font-mono tabular-nums text-zinc-950">{pageCount}</strong>{' '}
              {pageCount === 1 ? 'page' : 'pages'} in <span className="font-medium">{files[0].name}</span>
            </p>
          )}

          {/* Split PDF */}
          {tool.slug === 'split-pdf' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1 p-1 bg-white border border-zinc-200 rounded-lg w-fit">
                {(
                  [
                    { id: 'ranges', label: 'Custom Page Ranges' },
                    { id: 'every-n', label: 'Every N Pages' },
                    { id: 'burst', label: 'Burst Every Page' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSplitMode(m.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                      splitMode === m.id ? 'bg-zinc-950 text-white' : 'text-zinc-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {splitMode === 'ranges' && (
                <div>
                  <label htmlFor="split-range" className="block text-xs font-medium text-zinc-700 mb-1">
                    Page ranges (comma-separated parts, e.g. 1-2, 3)
                  </label>
                  <input
                    id="split-range"
                    type="text"
                    value={rangeSpec}
                    onChange={(e) => setRangeSpec(e.target.value)}
                    className="w-full max-w-md rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}
              {splitMode === 'every-n' && (
                <div>
                  <label htmlFor="split-everyn" className="block text-xs font-medium text-zinc-700 mb-1">
                    Pages per split file
                  </label>
                  <input
                    id="split-everyn"
                    type="number"
                    min={1}
                    max={pageCount ?? 100}
                    value={everyN}
                    onChange={(e) => setEveryN(Number(e.target.value) || 1)}
                    className="w-28 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              )}
            </div>
          )}

          {/* Split by size */}
          {tool.slug === 'split-pdf-by-size' && (
            <div>
              <label htmlFor="max-kb" className="block text-xs font-medium text-zinc-700 mb-1">
                Maximum size per output PDF (KB)
              </label>
              <input
                id="max-kb"
                type="number"
                min={20}
                max={50000}
                value={maxSizeKb}
                onChange={(e) => setMaxSizeKb(Number(e.target.value) || 150)}
                className="w-40 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          )}

          {/* Extract / Delete pages */}
          {(tool.slug === 'extract-pages' || tool.slug === 'delete-pages') && (
            <div>
              <label htmlFor="page-spec" className="block text-xs font-medium text-zinc-700 mb-1">
                {tool.slug === 'extract-pages'
                  ? 'Pages to extract (e.g. 1, 3 or 1-2)'
                  : 'Pages to delete (e.g. 2 or 2-3)'}
              </label>
              <input
                id="page-spec"
                type="text"
                value={rangeSpec}
                onChange={(e) => setRangeSpec(e.target.value)}
                className="w-full max-w-md rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono"
              />
            </div>
          )}

          {/* Split in half */}
          {tool.slug === 'split-pdf-in-half' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="half-dir" className="block text-xs font-medium text-zinc-700 mb-1">
                  Split Orientation
                </label>
                <select
                  id="half-dir"
                  value={halfDirection}
                  onChange={(e) => setHalfDirection(e.target.value as 'vertical' | 'horizontal')}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="vertical">Vertical (Left &amp; Right halves)</option>
                  <option value="horizontal">Horizontal (Top &amp; Bottom halves)</option>
                </select>
              </div>
              <div>
                <label htmlFor="half-ratio" className="block text-xs font-medium text-zinc-700 mb-1">
                  Gutter Split Position ({halfRatio}%)
                </label>
                <input
                  id="half-ratio"
                  type="range"
                  min={30}
                  max={70}
                  value={halfRatio}
                  onChange={(e) => setHalfRatio(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={halfRtl}
                    onChange={(e) => setHalfRtl(e.target.checked)}
                  />
                  Right-to-left page order
                </label>
              </div>
            </div>
          )}

          {/* Compress PDF / 100 KB / 200 KB */}
          {(tool.slug === 'compress-pdf' ||
            tool.slug === 'compress-pdf-to-100kb' ||
            tool.slug === 'compress-pdf-to-200kb') && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1 p-1 bg-white border border-zinc-200 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setCompressMode('preset')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    compressMode === 'preset' ? 'bg-zinc-950 text-white' : 'text-zinc-700'
                  }`}
                >
                  Quality Presets
                </button>
                <button
                  type="button"
                  onClick={() => setCompressMode('target-kb')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    compressMode === 'target-kb' ? 'bg-zinc-950 text-white' : 'text-zinc-700'
                  }`}
                >
                  Exact Target KB
                </button>
              </div>

              {compressMode === 'preset' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'extreme', title: 'Extreme Compression', desc: 'Smallest file, web-screen DPI' },
                      { id: 'recommended', title: 'Recommended', desc: 'Best balance of clarity & size' },
                      { id: 'high', title: 'High Quality', desc: 'Crisp reading with moderate savings' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCompressPreset(p.id)}
                      className={`text-left p-3.5 rounded-lg border transition-colors ${
                        compressPreset === p.id
                          ? 'border-zinc-950 bg-white'
                          : 'border-zinc-200 bg-white/60 hover:border-zinc-400'
                      }`}
                    >
                      <p className="text-sm font-semibold text-zinc-950">{p.title}</p>
                      <p className="text-xs text-zinc-600 mt-0.5">{p.desc}</p>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-end gap-5">
                  <div>
                    <label htmlFor="pdf-target-kb" className="block text-xs font-medium text-zinc-700 mb-1">
                      Maximum Target Size (KB)
                    </label>
                    <input
                      id="pdf-target-kb"
                      type="number"
                      min={20}
                      max={10000}
                      value={targetKb}
                      onChange={(e) => setTargetKb(Number(e.target.value) || 100)}
                      className="w-36 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-zinc-800 pb-2">
                    <input
                      type="checkbox"
                      checked={compressGrayscale}
                      onChange={(e) => setCompressGrayscale(e.target.checked)}
                    />
                    Convert to grayscale for stronger KB reduction
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Grayscale / Flatten / Repair */}
          {tool.slug === 'grayscale-pdf' && (
            <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={contrastBoost}
                onChange={(e) => setContrastBoost(e.target.checked)}
              />
              Boost text contrast (brightens dim paper scans)
            </label>
          )}
          {tool.slug === 'flatten-pdf' && (
            <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={flattenVisual}
                onChange={(e) => setFlattenVisual(e.target.checked)}
              />
              Full visual raster flatten (locks all annotations, layers &amp; fonts permanently)
            </label>
          )}
          {tool.slug === 'repair-pdf' && (
            <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={repairDeep}
                onChange={(e) => setRepairDeep(e.target.checked)}
              />
              Deep visual recovery mode (for heavily corrupted content streams)
            </label>
          )}

          {/* Deskew with Live Tilted Preview */}
          {tool.slug === 'deskew-pdf' && (
            <div className="space-y-4">
              <div className="max-w-sm">
                <label htmlFor="deskew-ang" className="block text-xs font-medium text-zinc-700 mb-1">
                  Correction Angle ({deskewAngle > 0 ? `+${deskewAngle}°` : `${deskewAngle}°`})
                </label>
                <input
                  id="deskew-ang"
                  type="range"
                  min={-15}
                  max={15}
                  step={0.5}
                  value={deskewAngle}
                  onChange={(e) => setDeskewAngle(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
              {firstPagePreview && (
                <div className="inline-block rounded-lg border border-zinc-200 bg-white p-3 overflow-hidden">
                  <img
                    src={firstPagePreview}
                    alt="Deskew alignment preview"
                    style={{ transform: `rotate(${deskewAngle}deg)` }}
                    className="max-h-56 w-auto transition-transform"
                  />
                </div>
              )}
            </div>
          )}

          {/* Convert From PDF options */}
          {tool.slug === 'pdf-to-word' && (
            <div className="flex flex-wrap gap-6 text-sm text-zinc-800">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={docxHeadings}
                  onChange={(e) => setDocxHeadings(e.target.checked)}
                />
                Detect Word headings from typography
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={docxPageBreaks}
                  onChange={(e) => setDocxPageBreaks(e.target.checked)}
                />
                Preserve PDF page breaks
              </label>
            </div>
          )}

          {tool.slug === 'pdf-to-excel' && (
            <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={excelCombine}
                onChange={(e) => setExcelCombine(e.target.checked)}
              />
              Combine all PDF pages into a single worksheet
            </label>
          )}

          {tool.slug === 'pdf-to-powerpoint' && (
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <label htmlFor="ppt-ratio" className="block text-xs font-medium text-zinc-700 mb-1">
                  Slide Aspect Ratio
                </label>
                <select
                  id="ppt-ratio"
                  value={pptxRatio}
                  onChange={(e) => setPptxRatio(e.target.value as 'LAYOUT_16x9' | 'LAYOUT_4x3')}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="LAYOUT_16x9">Widescreen (16:9)</option>
                  <option value="LAYOUT_4x3">Standard (4:3)</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-zinc-800 pt-4">
                <input
                  type="checkbox"
                  checked={pptxNotes}
                  onChange={(e) => setPptxNotes(e.target.checked)}
                />
                Attach extracted PDF text to Speaker Notes
              </label>
            </div>
          )}

          {(tool.slug === 'pdf-to-jpg' || tool.slug === 'pdf-to-png') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
              <div>
                <label htmlFor="p2i-scale" className="block text-xs font-medium text-zinc-700 mb-1">
                  Render Resolution
                </label>
                <select
                  id="p2i-scale"
                  value={imgScale}
                  onChange={(e) => setImgScale(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={1}>1x — Screen (72 DPI)</option>
                  <option value={2}>2x — Crisp Print (150 DPI)</option>
                  <option value={3}>3x — Ultra Sharp (220 DPI)</option>
                </select>
              </div>
              {tool.slug === 'pdf-to-jpg' && (
                <div>
                  <label htmlFor="p2i-q" className="block text-xs font-medium text-zinc-700 mb-1">
                    JPG Quality ({imgQuality}%)
                  </label>
                  <input
                    id="p2i-q"
                    type="range"
                    min={50}
                    max={100}
                    value={imgQuality}
                    onChange={(e) => setImgQuality(Number(e.target.value))}
                    className="w-full accent-red-600"
                  />
                </div>
              )}
            </div>
          )}

          {(tool.slug === 'pdf-to-text' || tool.slug === 'pdf-to-markdown') && (
            <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={txtPageMarkers}
                onChange={(e) => setTxtPageMarkers(e.target.checked)}
              />
              Include page boundary markers
            </label>
          )}

          {/* Convert To PDF options */}
          {(tool.slug === 'jpg-to-pdf' || tool.slug === 'word-to-pdf' || tool.slug === 'excel-to-pdf') && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {tool.slug !== 'excel-to-pdf' && (
                <div>
                  <label htmlFor="to-psize" className="block text-xs font-medium text-zinc-700 mb-1">
                    Page Size
                  </label>
                  <select
                    id="to-psize"
                    value={imgPageSize}
                    onChange={(e) => setImgPageSize(e.target.value as 'A4' | 'LETTER' | 'FIT')}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="A4">A4 (Standard)</option>
                    <option value="LETTER">US Letter</option>
                    {tool.slug === 'jpg-to-pdf' && <option value="FIT">Fit to Image Size</option>}
                  </select>
                </div>
              )}
              {tool.slug !== 'word-to-pdf' && (
                <div>
                  <label htmlFor="to-orient" className="block text-xs font-medium text-zinc-700 mb-1">
                    Orientation
                  </label>
                  <select
                    id="to-orient"
                    value={docOrientation}
                    onChange={(e) => setDocOrientation(e.target.value as 'portrait' | 'landscape')}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </div>
              )}
              {tool.slug === 'jpg-to-pdf' && (
                <div>
                  <label htmlFor="to-margin" className="block text-xs font-medium text-zinc-700 mb-1">
                    Margin ({docMargin} pt)
                  </label>
                  <input
                    id="to-margin"
                    type="range"
                    min={0}
                    max={60}
                    value={docMargin}
                    onChange={(e) => setDocMargin(Number(e.target.value))}
                    className="w-full accent-red-600"
                  />
                </div>
              )}
            </div>
          )}

          {/* Rotate PDF */}
          {tool.slug === 'rotate-pdf' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="rot-ang" className="block text-xs font-medium text-zinc-700 mb-1">
                  Rotation Angle
                </label>
                <select
                  id="rot-ang"
                  value={rotateAngle}
                  onChange={(e) => setRotateAngle(Number(e.target.value) as 90 | 180 | 270)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={90}>90° Clockwise</option>
                  <option value={180}>180° Flip</option>
                  <option value={270}>90° Counter-Clockwise</option>
                </select>
              </div>
              <div>
                <label htmlFor="rot-tgt" className="block text-xs font-medium text-zinc-700 mb-1">
                  Apply To
                </label>
                <select
                  id="rot-tgt"
                  value={rotateTarget}
                  onChange={(e) => setRotateTarget(e.target.value as 'all' | 'odd' | 'even' | 'custom')}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All Pages</option>
                  <option value="odd">Odd Pages Only</option>
                  <option value="even">Even Pages Only</option>
                  <option value="custom">Custom Page Range</option>
                </select>
              </div>
              {rotateTarget === 'custom' && (
                <div>
                  <label htmlFor="rot-rng" className="block text-xs font-medium text-zinc-700 mb-1">
                    Page Range
                  </label>
                  <input
                    id="rot-rng"
                    type="text"
                    value={rangeSpec}
                    onChange={(e) => setRangeSpec(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}
            </div>
          )}

          {/* Crop PDF with Live Frame Preview */}
          {tool.slug === 'crop-pdf' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              <div className="grid grid-cols-2 gap-4">
                {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                  <div key={side}>
                    <label htmlFor={`crop-${side}`} className="block text-xs font-medium text-zinc-700 mb-1 capitalize">
                      Trim {side} ({cropMargins[side]}%)
                    </label>
                    <input
                      id={`crop-${side}`}
                      type="range"
                      min={0}
                      max={40}
                      value={cropMargins[side]}
                      onChange={(e) =>
                        setCropMargins((prev) => ({ ...prev, [side]: Number(e.target.value) }))
                      }
                      className="w-full accent-red-600"
                    />
                  </div>
                ))}
              </div>
              {firstPagePreview && (
                <div className="relative inline-block border border-zinc-200 bg-white rounded-lg overflow-hidden w-fit">
                  <img src={firstPagePreview} alt="Crop preview" className="max-h-60 w-auto block" />
                  <div
                    style={{
                      top: `${cropMargins.top}%`,
                      right: `${cropMargins.right}%`,
                      bottom: `${cropMargins.bottom}%`,
                      left: `${cropMargins.left}%`,
                    }}
                    className="absolute border-2 border-red-600 bg-red-600/5 pointer-events-none"
                  />
                </div>
              )}
            </div>
          )}

          {/* Resize PDF */}
          {tool.slug === 'resize-pdf' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
              <div>
                <label htmlFor="res-sz" className="block text-xs font-medium text-zinc-700 mb-1">
                  Target Paper Standard
                </label>
                <select
                  id="res-sz"
                  value={resizeKey}
                  onChange={(e) => setResizeKey(e.target.value as 'A4' | 'LETTER' | 'LEGAL' | 'A3')}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="A4">A4 (210 × 297 mm)</option>
                  <option value="LETTER">US Letter (8.5 × 11 in)</option>
                  <option value="LEGAL">US Legal (8.5 × 14 in)</option>
                  <option value="A3">A3 (297 × 420 mm)</option>
                </select>
              </div>
              <div>
                <label htmlFor="res-m" className="block text-xs font-medium text-zinc-700 mb-1">
                  Margin Padding ({docMargin} pt)
                </label>
                <input
                  id="res-m"
                  type="range"
                  min={0}
                  max={60}
                  value={docMargin}
                  onChange={(e) => setDocMargin(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
            </div>
          )}

          {/* Watermark PDF */}
          {tool.slug === 'watermark-pdf' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="wm-text" className="block text-xs font-medium text-zinc-700 mb-1">
                  Watermark Text
                </label>
                <input
                  id="wm-text"
                  type="text"
                  value={wmText}
                  onChange={(e) => setWmText(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="wm-color" className="block text-xs font-medium text-zinc-700 mb-1">
                  Color
                </label>
                <input
                  id="wm-color"
                  type="color"
                  value={wmColor}
                  onChange={(e) => setWmColor(e.target.value)}
                  className="h-9 w-20 rounded border border-zinc-300 bg-white p-0.5"
                />
              </div>
              <div>
                <label htmlFor="wm-size" className="block text-xs font-medium text-zinc-700 mb-1">
                  Font Size ({wmSize} pt)
                </label>
                <input
                  id="wm-size"
                  type="range"
                  min={14}
                  max={96}
                  value={wmSize}
                  onChange={(e) => setWmSize(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
              <div>
                <label htmlFor="wm-op" className="block text-xs font-medium text-zinc-700 mb-1">
                  Opacity ({wmOpacity}%)
                </label>
                <input
                  id="wm-op"
                  type="range"
                  min={5}
                  max={100}
                  value={wmOpacity}
                  onChange={(e) => setWmOpacity(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
              <div>
                <label htmlFor="wm-ang" className="block text-xs font-medium text-zinc-700 mb-1">
                  Rotation ({wmAngle}°)
                </label>
                <input
                  id="wm-ang"
                  type="range"
                  min={-60}
                  max={60}
                  value={wmAngle}
                  onChange={(e) => setWmAngle(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={wmTiled}
                    onChange={(e) => setWmTiled(e.target.checked)}
                  />
                  Repeat tiled across entire page
                </label>
              </div>
            </div>
          )}

          {/* Page Numbers */}
          {tool.slug === 'page-numbers' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="pn-pos" className="block text-xs font-medium text-zinc-700 mb-1">
                  Position
                </label>
                <select
                  id="pn-pos"
                  value={pnPos}
                  onChange={(e) => setPnPos(e.target.value as StampPosition)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="bottom-center">Bottom Center</option>
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-center">Top Center</option>
                  <option value="top-right">Top Right</option>
                  <option value="top-left">Top Left</option>
                </select>
              </div>
              <div>
                <label htmlFor="pn-fmt" className="block text-xs font-medium text-zinc-700 mb-1">
                  Format
                </label>
                <select
                  id="pn-fmt"
                  value={pnFormat}
                  onChange={(e) => setPnFormat(e.target.value as 'number' | 'of-total' | 'slash')}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="of-total">Page 1 of N</option>
                  <option value="slash">1 / N</option>
                  <option value="number">1, 2, 3...</option>
                </select>
              </div>
              <div>
                <label htmlFor="pn-start" className="block text-xs font-medium text-zinc-700 mb-1">
                  Start Number / Font Size
                </label>
                <div className="flex gap-2">
                  <input
                    id="pn-start"
                    type="number"
                    min={1}
                    value={pnStart}
                    onChange={(e) => setPnStart(Number(e.target.value) || 1)}
                    className="w-1/2 rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm font-mono tabular-nums"
                  />
                  <input
                    type="number"
                    aria-label="Font size"
                    min={7}
                    max={24}
                    value={pnSize}
                    onChange={(e) => setPnSize(Number(e.target.value) || 10)}
                    className="w-1/2 rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={pnSkipFirst}
                    onChange={(e) => setPnSkipFirst(e.target.checked)}
                  />
                  Skip cover page
                </label>
              </div>
            </div>
          )}

          {/* Header & Footer */}
          {tool.slug === 'header-footer' && (
            <div className="space-y-4">
              <p className="text-xs text-zinc-600">
                Tip: Use <code className="font-mono bg-zinc-200/80 px-1 rounded">{'{page}'}</code> and{' '}
                <code className="font-mono bg-zinc-200/80 px-1 rounded">{'{total}'}</code> inside any slot.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    ['headerLeft', 'Header Left'],
                    ['headerCenter', 'Header Center'],
                    ['headerRight', 'Header Right'],
                    ['footerLeft', 'Footer Left'],
                    ['footerCenter', 'Footer Center'],
                    ['footerRight', 'Footer Right'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label htmlFor={`hf-${key}`} className="block text-xs font-medium text-zinc-700 mb-1">
                      {label}
                    </label>
                    <input
                      id={`hf-${key}`}
                      type="text"
                      value={hf[key]}
                      onChange={(e) => setHf((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
                <input
                  type="checkbox"
                  checked={hf.skipFirst}
                  onChange={(e) => setHf((prev) => ({ ...prev, skipFirst: e.target.checked }))}
                />
                Skip Page 1 (cover sheet)
              </label>
            </div>
          )}

          {/* Bates Numbering */}
          {tool.slug === 'bates-numbering' && (
            <div className="space-y-4">
              <p className="text-xs text-zinc-600">
                First stamp preview:{' '}
                <strong className="font-mono text-zinc-950">
                  {formatBatesLabel(bates.prefix, bates.startNumber, bates.digits, bates.suffix)}
                </strong>
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label htmlFor="b-pre" className="block text-xs font-medium text-zinc-700 mb-1">
                    Prefix
                  </label>
                  <input
                    id="b-pre"
                    type="text"
                    value={bates.prefix}
                    onChange={(e) => setBates((p) => ({ ...p, prefix: e.target.value }))}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="b-start" className="block text-xs font-medium text-zinc-700 mb-1">
                    Start #
                  </label>
                  <input
                    id="b-start"
                    type="number"
                    min={0}
                    value={bates.startNumber}
                    onChange={(e) => setBates((p) => ({ ...p, startNumber: Number(e.target.value) || 0 }))}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="b-dig" className="block text-xs font-medium text-zinc-700 mb-1">
                    Digits
                  </label>
                  <input
                    id="b-dig"
                    type="number"
                    min={1}
                    max={10}
                    value={bates.digits}
                    onChange={(e) => setBates((p) => ({ ...p, digits: Number(e.target.value) || 6 }))}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="b-suf" className="block text-xs font-medium text-zinc-700 mb-1">
                    Suffix
                  </label>
                  <input
                    id="b-suf"
                    type="text"
                    value={bates.suffix}
                    onChange={(e) => setBates((p) => ({ ...p, suffix: e.target.value }))}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="b-pos" className="block text-xs font-medium text-zinc-700 mb-1">
                    Corner
                  </label>
                  <select
                    id="b-pos"
                    value={bates.position}
                    onChange={(e) => setBates((p) => ({ ...p, position: e.target.value as StampPosition }))}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-right">Top Right</option>
                    <option value="top-left">Top Left</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* N-Up PDF */}
          {tool.slug === 'nup-pdf' && (
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <label htmlFor="nup-cnt" className="block text-xs font-medium text-zinc-700 mb-1">
                  Pages Per Sheet
                </label>
                <select
                  id="nup-cnt"
                  value={nUpVal}
                  onChange={(e) => setNUpVal(Number(e.target.value) as 2 | 4)}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={2}>2-Up (2 pages per landscape sheet)</option>
                  <option value={4}>4-Up (4 pages per portrait sheet)</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-zinc-800 pt-4">
                <input
                  type="checkbox"
                  checked={nUpBorder}
                  onChange={(e) => setNUpBorder(e.target.checked)}
                />
                Draw thin hairline border around each page
              </label>
            </div>
          )}

          {/* Edit Metadata */}
          {tool.slug === 'edit-metadata' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setMeta({
                      title: '',
                      author: '',
                      subject: '',
                      keywords: '',
                      creator: '',
                      producer: '',
                    })
                  }
                  className="text-xs font-medium text-red-600 hover:text-red-700"
                >
                  Strip All Metadata Fields
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    ['title', 'Title'],
                    ['author', 'Author'],
                    ['subject', 'Subject'],
                    ['keywords', 'Keywords (comma-separated)'],
                    ['creator', 'Creator Application'],
                    ['producer', 'PDF Producer'],
                  ] as const
                ).map(([k, label]) => (
                  <div key={k}>
                    <label htmlFor={`meta-${k}`} className="block text-xs font-medium text-zinc-700 mb-1">
                      {label}
                    </label>
                    <input
                      id={`meta-${k}`}
                      type="text"
                      value={meta[k]}
                      onChange={(e) => setMeta((prev) => ({ ...prev, [k]: e.target.value }))}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Fill PDF Forms */}
          {tool.slug === 'fill-pdf-forms' && (
            <div className="space-y-4">
              {formFields.length === 0 ? (
                <div className="rounded-lg border border-zinc-200 bg-white p-4 text-sm text-zinc-700">
                  No interactive AcroForm fields were detected inside this PDF. To type directly
                  onto a flat non-interactive form, use{' '}
                  <Link to="/edit-pdf" className="font-semibold text-red-600 hover:underline">
                    Edit &amp; Annotate PDF
                  </Link>{' '}
                  or click <strong>Load Sample Fillable Form</strong> above to test AcroForm filling.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {formFields.map((field) => (
                      <div key={field.name}>
                        {field.type === 'checkbox' ? (
                          <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-800 pt-5">
                            <input
                              type="checkbox"
                              checked={Boolean(formValues[field.name])}
                              onChange={(e) =>
                                setFormValues((prev) => ({ ...prev, [field.name]: e.target.checked }))
                              }
                            />
                            {field.name.replace(/_/g, ' ')}
                          </label>
                        ) : field.type === 'dropdown' ? (
                          <>
                            <label htmlFor={`ff-${field.name}`} className="block text-xs font-medium text-zinc-700 mb-1">
                              {field.name.replace(/_/g, ' ')}
                            </label>
                            <select
                              id={`ff-${field.name}`}
                              value={String(formValues[field.name] ?? '')}
                              onChange={(e) =>
                                setFormValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                              }
                              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                            >
                              {(field.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </>
                        ) : (
                          <>
                            <label htmlFor={`ff-${field.name}`} className="block text-xs font-medium text-zinc-700 mb-1">
                              {field.name.replace(/_/g, ' ')}
                            </label>
                            <input
                              id={`ff-${field.name}`}
                              type="text"
                              value={String(formValues[field.name] ?? '')}
                              onChange={(e) =>
                                setFormValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                              }
                              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                            />
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
                    <input
                      type="checkbox"
                      checked={formFlatten}
                      onChange={(e) => setFormFlatten(e.target.checked)}
                    />
                    Flatten filled values so they cannot be accidentally edited
                  </label>
                </>
              )}
            </div>
          )}

          {/* Extract PDF Data bundle */}
          {tool.slug === 'extract-pdf-data' && (
            <div className="flex flex-wrap gap-6 text-sm text-zinc-800">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={bundleOpts.includeText}
                  onChange={(e) => setBundleOpts((p) => ({ ...p, includeText: e.target.checked }))}
                />
                Include extracted TXT &amp; Markdown
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={bundleOpts.includeMeta}
                  onChange={(e) => setBundleOpts((p) => ({ ...p, includeMeta: e.target.checked }))}
                />
                Include JSON metadata report
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={bundleOpts.includeImages}
                  onChange={(e) => setBundleOpts((p) => ({ ...p, includeImages: e.target.checked }))}
                />
                Include rendered page PNGs
              </label>
            </div>
          )}

          {/* Progress Bar when processing */}
          {processing && progress > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-600 font-mono tabular-nums">
                <span>Processing locally in browser...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-zinc-200 overflow-hidden">
                <div className="h-full bg-red-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <div className="pt-1">
            <button
              type="button"
              data-testid="run-tool-btn"
              onClick={handleRun}
              disabled={processing || (tool.slug === 'fill-pdf-forms' && formFields.length === 0)}
              className="px-6 py-3 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
            >
              {processing ? 'Processing locally...' : `Run ${tool.name}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
