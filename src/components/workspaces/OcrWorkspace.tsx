import { useEffect, useState } from 'react';
import { createWorker } from 'tesseract.js';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { Check, CheckCircle2, Copy, Download, RotateCcw, ScanText } from 'lucide-react';
import type { ToolSpec } from '../../data/tools';
import { FileDropzone } from '../FileDropzone';
import { triggerBlobDownload } from '../ResultPanel';
import { renderPdfPageCanvas } from '../../utils/pdfRenderOps';
import { getPdfPageCount } from '../../utils/pdfLibOps';
import { createSamplePdfFile } from '../../utils/sampleFiles';
import { useAppState } from '../../context/AppStateContext';

type OcrLang = 'eng' | 'hin' | 'eng+hin';

async function createSampleOcrImage(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 34px Arial, Helvetica, sans-serif';
  ctx.fillText('FORMATMITRA LOCAL OCR RECEIPT', 64, 96);

  ctx.fillStyle = '#374151';
  ctx.font = '24px Arial, Helvetica, sans-serif';
  const lines = [
    'Candidate Name: Aarav Sharma',
    'Application Number: SSC-2026-48109',
    'Document Verification Status: Approved Locally',
    'Privacy Notice: Zero files uploaded to remote servers.',
    'Total Amount Paid: Rs. 100.00 (Online UPI)',
  ];
  lines.forEach((line, idx) => {
    ctx.fillText(line, 64, 170 + idx * 58);
  });

  return new Promise((resolve) => {
    canvas.toBlob(
      (b) => resolve(new File([b!], 'sample-ocr-notice.png', { type: 'image/png' })),
      'image/png'
    );
  });
}

async function textToDocxBlob(title: string, text: string): Promise<Blob> {
  const lines = text.split(/\r?\n/);
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            children: [new TextRun({ text: title, bold: true, size: 28 })],
          }),
          ...lines.map(
            (line) =>
              new Paragraph({
                children: [new TextRun({ text: line || ' ', size: 22 })],
              })
          ),
        ],
      },
    ],
  });
  return Packer.toBlob(doc);
}

export function OcrWorkspace({ tool }: { tool: ToolSpec }) {
  const { consumeFilesForTool } = useAppState();
  const isPdfOcr = tool.slug === 'pdf-to-text-ocr';

  const [files, setFiles] = useState<File[]>([]);
  const [handoffNotice, setHandoffNotice] = useState<string | null>(null);
  const [lang, setLang] = useState<OcrLang>('eng');
  const [maxPdfPages, setMaxPdfPages] = useState(5);
  const [totalPdfPages, setTotalPdfPages] = useState<number | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setExtractedText(null);
    setConfidence(null);
    setError(null);
    setProgress(0);
    setStatusLabel('');
    setTotalPdfPages(null);
    const incoming = consumeFilesForTool(tool.slug);
    if (incoming && incoming.files.length > 0) {
      setFiles([incoming.files[0]]);
      setHandoffNotice(`Loaded from ${incoming.sourceLabel}`);
    } else {
      setFiles([]);
      setHandoffNotice(null);
    }
  }, [tool.slug, consumeFilesForTool]);

  useEffect(() => {
    if (!isPdfOcr || files.length === 0) {
      setTotalPdfPages(null);
      return;
    }
    let cancelled = false;
    files[0]
      .arrayBuffer()
      .then((ab) => getPdfPageCount(new Uint8Array(ab)))
      .then((count) => {
        if (!cancelled) {
          setTotalPdfPages(count);
          setMaxPdfPages(Math.min(count, 5));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isPdfOcr, files]);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setError(null);
    try {
      if (isPdfOcr) {
        setFiles([await createSamplePdfFile('primary')]);
      } else {
        setFiles([await createSampleOcrImage()]);
      }
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRunOcr = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError(null);
    setProgress(5);
    setStatusLabel(
      lang === 'eng'
        ? 'Loading local English OCR engine...'
        : lang === 'hin'
          ? 'Loading local Hindi OCR engine...'
          : 'Loading local English + Hindi OCR engine...'
    );

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      worker = await createWorker(lang, 1, {
        logger: (msg) => {
          if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
            setProgress((prev) => Math.max(prev, Math.round(20 + msg.progress * 75)));
          }
        },
      });

      if (!isPdfOcr) {
        setStatusLabel('Recognizing text locally inside browser...');
        const ret = await worker.recognize(files[0]);
        setExtractedText(ret.data.text.trim() || 'No readable text detected in this image.');
        setConfidence(Math.round(ret.data.confidence));
        setProgress(100);
      } else {
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        const count = await getPdfPageCount(bytes);
        const pagesToScan = Math.min(count, Math.max(1, maxPdfPages));
        const pageTexts: string[] = [];
        let confSum = 0;

        for (let p = 1; p <= pagesToScan; p++) {
          setStatusLabel(`Scanning page ${p} of ${pagesToScan} locally...`);
          setProgress(Math.round(((p - 1) / pagesToScan) * 90) + 5);
          const canvas = await renderPdfPageCanvas(bytes, p, 2.0);
          const ret = await worker.recognize(canvas);
          pageTexts.push(`--- Page ${p} ---\n${ret.data.text.trim()}`);
          confSum += ret.data.confidence;
        }
        setExtractedText(pageTexts.join('\n\n'));
        setConfidence(Math.round(confSum / pagesToScan));
        setProgress(100);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Local OCR failed. Please check internet once to cache the OCR language pack.'
      );
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch {
          // ignore
        }
      }
      setProcessing(false);
    }
  };

  const handleCopy = async () => {
    if (!extractedText) return;
    try {
      await navigator.clipboard?.writeText(extractedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadTxt = () => {
    if (!extractedText) return;
    const base = (files[0]?.name || 'ocr-output').replace(/\.[^.]+$/, '');
    triggerBlobDownload(new Blob([extractedText], { type: 'text/plain;charset=utf-8' }), `${base}-ocr.txt`);
  };

  const handleDownloadDocx = async () => {
    if (!extractedText) return;
    const base = (files[0]?.name || 'ocr-output').replace(/\.[^.]+$/, '');
    const blob = await textToDocxBlob(base, extractedText);
    triggerBlobDownload(blob, `${base}-ocr.docx`);
  };

  return (
    <div className="space-y-6">
      {handoffNotice && (
        <div
          data-testid="handoff-banner"
          className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-4 py-2.5 text-xs font-medium text-blue-800 dark:text-blue-200"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            {handoffNotice} — click Extract Text below.
          </span>
          <button
            type="button"
            onClick={() => setHandoffNotice(null)}
            className="underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {extractedText !== null ? (
        <div
          data-testid="ocr-result-panel"
          className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                OCR Text Extracted Locally
              </h3>
              <p className="text-xs text-zinc-600 dark:text-slate-400 mt-0.5">
                {extractedText.trim().split(/\s+/).filter(Boolean).length} words
                {confidence !== null ? ` · Confidence ${confidence}%` : ''} · Edit freely below before saving.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-zinc-950 dark:bg-blue-600 text-white hover:bg-zinc-800 dark:hover:bg-blue-500 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Text'}
              </button>
              <button
                type="button"
                onClick={handleDownloadTxt}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                .TXT
              </button>
              <button
                type="button"
                onClick={handleDownloadDocx}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                Word (.DOCX)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExtractedText(null);
                  setConfidence(null);
                  setFiles([]);
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          <textarea
            value={extractedText}
            onChange={(e) => setExtractedText(e.target.value)}
            rows={11}
            aria-label="Editable OCR extracted text"
            className="w-full rounded-xl border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 font-mono text-xs sm:text-sm text-zinc-900 dark:text-slate-100 leading-relaxed"
          />
        </div>
      ) : (
        <>
          <FileDropzone
            accept={tool.accept}
            files={files}
            onFilesChange={setFiles}
            label={
              isPdfOcr
                ? 'Select a scanned PDF document'
                : 'Select a photo, screenshot, or scanned page'
            }
            onLoadSample={handleLoadSample}
            sampleButtonLabel={isPdfOcr ? 'Load Sample 3-Page PDF' : 'Load Sample Receipt Image'}
            loadingSample={loadingSample}
          />

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200"
            >
              {error}
            </div>
          )}

          {files.length > 0 && (
            <div className="rounded-xl border border-zinc-200 dark:border-slate-700 bg-zinc-50/80 dark:bg-slate-800/50 p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <p className="text-xs font-medium text-zinc-700 dark:text-slate-300 mb-2">
                    Document Recognition Language
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'eng', label: 'English' },
                        { id: 'hin', label: 'हिन्दी (Hindi)' },
                        { id: 'eng+hin', label: 'English + हिन्दी' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLang(opt.id)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                          lang === opt.id
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-200 border-zinc-300 dark:border-slate-600 hover:bg-zinc-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {isPdfOcr && totalPdfPages !== null && (
                  <div>
                    <label
                      htmlFor="ocr-pdf-pages"
                      className="block text-xs font-medium text-zinc-700 dark:text-slate-300 mb-1"
                    >
                      Pages to OCR (Detected {totalPdfPages} {totalPdfPages === 1 ? 'page' : 'pages'})
                    </label>
                    <input
                      id="ocr-pdf-pages"
                      type="number"
                      min={1}
                      max={Math.min(20, totalPdfPages)}
                      value={maxPdfPages}
                      onChange={(e) =>
                        setMaxPdfPages(
                          Math.min(totalPdfPages, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                      className="w-32 rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-zinc-950 dark:text-white"
                    />
                  </div>
                )}
              </div>

              {processing && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-slate-300">
                    <span>{statusLabel}</span>
                    <span className="font-mono tabular-nums">{progress}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  data-testid="run-tool-btn"
                  onClick={handleRunOcr}
                  disabled={processing}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  <ScanText className="w-4 h-4" aria-hidden="true" />
                  {processing ? 'Extracting Text Locally...' : 'Extract Text Locally (OCR)'}
                </button>
                <p className="text-xs text-zinc-500 dark:text-slate-400">
                  First run caches the language model in your browser for offline reuse.
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
