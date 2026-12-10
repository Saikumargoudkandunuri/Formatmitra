import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import {
  CheckCircle2,
  Download,
  FolderArchive,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { ToolSpec } from '../../data/tools';
import { FileDropzone } from '../FileDropzone';
import { triggerBlobDownload } from '../ResultPanel';
import { compressImageLocal } from '../../utils/imageMediaOps';
import { compressPdfLocal } from '../../utils/pdfRenderOps';
import { createSampleImageByMime, createSamplePdfFile } from '../../utils/sampleFiles';
import { bytesToBlob, calcSavingsPercent, formatBytes } from '../../utils/toolMath';
import { useAppState } from '../../context/AppStateContext';

interface BatchItemResult {
  id: string;
  sourceFile: File;
  status: 'pending' | 'processing' | 'done' | 'error';
  outputBlob?: Blob;
  outputFilename?: string;
  summary?: string;
  errorMessage?: string;
}

export function BulkBatchWorkspace({ tool }: { tool: ToolSpec }) {
  const { consumeFilesForTool } = useAppState();
  const isImageBatch = tool.slug === 'bulk-image-converter';

  const [files, setFiles] = useState<File[]>([]);
  const [handoffBanner, setHandoffBanner] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Image batch settings
  const [imgFormat, setImgFormat] = useState<'image/jpeg' | 'image/webp' | 'image/png'>('image/jpeg');
  const [imgQuality, setImgQuality] = useState(80);
  const [imgUseTargetKb, setImgUseTargetKb] = useState(false);
  const [imgTargetKb, setImgTargetKb] = useState(50);
  const [imgMaxWidth, setImgMaxWidth] = useState(0);

  // PDF batch settings
  const [pdfMode, setPdfMode] = useState<'recommended' | 'extreme' | '100kb' | '200kb'>('recommended');
  const [pdfGrayscale, setPdfGrayscale] = useState(false);

  // Per-file live queue state
  const [items, setItems] = useState<BatchItemResult[]>([]);
  const [zipBlob, setZipBlob] = useState<Blob | null>(null);
  const [zipFilename, setZipFilename] = useState('');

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
    setItems([]);
    setZipBlob(null);
    setZipFilename('');
    setError(null);
  }, [tool.slug, consumeFilesForTool]);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setError(null);
    try {
      if (isImageBatch) {
        const samples = await Promise.all([
          createSampleImageByMime('image/png'),
          createSampleImageByMime('image/jpeg'),
          createSampleImageByMime('image/webp'),
          createSampleImageByMime('image/png'),
          createSampleImageByMime('image/jpeg'),
        ]);
        const renamed = samples.map(
          (f, idx) =>
            new File([f], `batch-photo-0${idx + 1}.${f.name.split('.').pop() || 'jpg'}`, {
              type: f.type,
            })
        );
        setFiles(renamed);
      } else {
        const [a, b, c] = await Promise.all([
          createSamplePdfFile('primary'),
          createSamplePdfFile('secondary'),
          createSamplePdfFile('primary'),
        ]);
        setFiles([
          new File([a], 'certificate-01.pdf', { type: 'application/pdf' }),
          new File([b], 'marksheet-02.pdf', { type: 'application/pdf' }),
          new File([c], 'statement-03.pdf', { type: 'application/pdf' }),
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate sample batch files.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRunBatch = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError(null);
    setZipBlob(null);

    const initialItems: BatchItemResult[] = files.map((f, idx) => ({
      id: `${idx}-${f.name}-${f.size}`,
      sourceFile: f,
      status: 'pending',
    }));
    setItems(initialItems);

    const zip = new JSZip();
    const usedNames = new Map<string, number>();

    const uniqueName = (rawName: string) => {
      const count = usedNames.get(rawName) ?? 0;
      usedNames.set(rawName, count + 1);
      if (count === 0) return rawName;
      const dot = rawName.lastIndexOf('.');
      if (dot === -1) return `${rawName}-${count + 1}`;
      return `${rawName.slice(0, dot)}-${count + 1}${rawName.slice(dot)}`;
    };

    const ext =
      imgFormat === 'image/png' ? 'png' : imgFormat === 'image/webp' ? 'webp' : 'jpg';

    let succeeded = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const base = file.name.replace(/\.[^.]+$/, '') || `file-${i + 1}`;

      setItems((prev) =>
        prev.map((it, idx) => (idx === i ? { ...it, status: 'processing' } : it))
      );

      try {
        if (isImageBatch) {
          const res = await compressImageLocal(file, {
            format: imgFormat,
            quality: imgQuality / 100,
            maxWidth: imgMaxWidth > 0 ? imgMaxWidth : undefined,
            targetKb: imgUseTargetKb ? imgTargetKb : undefined,
          });
          const outName = uniqueName(`${base}.${ext}`);
          zip.file(outName, res.blob);
          succeeded += 1;
          setItems((prev) =>
            prev.map((it, idx) =>
              idx === i
                ? {
                    ...it,
                    status: 'done',
                    outputBlob: res.blob,
                    outputFilename: outName,
                    summary: `${res.width}×${res.height} px · ${ext.toUpperCase()}`,
                  }
                : it
            )
          );
        } else {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const modeCfg =
            pdfMode === '100kb'
              ? { mode: 'target-kb' as const, preset: 'recommended' as const, targetKb: 100, grayscale: pdfGrayscale || true }
              : pdfMode === '200kb'
                ? { mode: 'target-kb' as const, preset: 'recommended' as const, targetKb: 200, grayscale: pdfGrayscale }
                : { mode: 'preset' as const, preset: pdfMode, targetKb: 150, grayscale: pdfGrayscale };

          const res = await compressPdfLocal(bytes, modeCfg);
          const outBlob = bytesToBlob(res.bytes, 'application/pdf');
          const outName = uniqueName(`${base}-compressed.pdf`);
          zip.file(outName, outBlob);
          succeeded += 1;
          setItems((prev) =>
            prev.map((it, idx) =>
              idx === i
                ? {
                    ...it,
                    status: 'done',
                    outputBlob: outBlob,
                    outputFilename: outName,
                    summary: `${Math.round(res.achievedScale * 100)}% scale · Q${Math.round(res.achievedQuality * 100)}%`,
                  }
                : it
            )
          );
        }
      } catch (err) {
        setItems((prev) =>
          prev.map((it, idx) =>
            idx === i
              ? {
                  ...it,
                  status: 'error',
                  errorMessage: err instanceof Error ? err.message : 'Failed to process file.',
                }
              : it
          )
        );
      }
    }

    if (succeeded > 0) {
      try {
        const archive = await zip.generateAsync({ type: 'blob' });
        setZipBlob(archive);
        setZipFilename(
          isImageBatch
            ? `formatmitra-bulk-images-${succeeded}.zip`
            : `formatmitra-bulk-pdfs-${succeeded}.zip`
        );
      } catch {
        setError('Files processed, but ZIP packaging failed. Download items individually below.');
      }
    } else {
      setError('No files could be processed. Verify the file formats and try again.');
    }

    setProcessing(false);
  };

  const completedCount = items.filter((i) => i.status === 'done' || i.status === 'error').length;
  const doneItems = items.filter((i) => i.status === 'done' && i.outputBlob);
  const totalInputBytes = doneItems.reduce((s, i) => s + i.sourceFile.size, 0);
  const totalOutputBytes = doneItems.reduce((s, i) => s + (i.outputBlob?.size ?? 0), 0);
  const overallSavings = totalInputBytes > 0 ? calcSavingsPercent(totalInputBytes, totalOutputBytes) : 0;

  return (
    <div className="space-y-6">
      {handoffBanner && (
        <div className="rounded-lg border border-cyan-200 dark:border-cyan-800 bg-cyan-50/70 dark:bg-cyan-950/40 px-4 py-2.5 text-xs font-medium text-cyan-900 dark:text-cyan-200">
          {handoffBanner}
        </div>
      )}

      {items.length === 0 && (
        <>
          <FileDropzone
            accept={tool.accept}
            multiple
            files={files}
            onFilesChange={setFiles}
            label={
              isImageBatch
                ? 'Drop 20+ images here (JPG, PNG, WebP, BMP)'
                : 'Drop multiple PDF files here to compress in bulk'
            }
            helperText="Every file runs sequentially in browser memory so your device stays responsive — zero uploads."
            onLoadSample={handleLoadSample}
            sampleButtonLabel={isImageBatch ? 'Load 5 Sample Images' : 'Load 3 Sample PDFs'}
            loadingSample={loadingSample}
          />

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {files.length > 0 && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-5 space-y-5">
              {isImageBatch ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label
                      htmlFor="bulk-img-fmt"
                      className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                    >
                      Target Format
                    </label>
                    <select
                      id="bulk-img-fmt"
                      value={imgFormat}
                      onChange={(e) =>
                        setImgFormat(e.target.value as 'image/jpeg' | 'image/webp' | 'image/png')
                      }
                      className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100"
                    >
                      <option value="image/jpeg">JPG (.jpg) — Universal</option>
                      <option value="image/webp">WebP (.webp) — Smallest</option>
                      <option value="image/png">PNG (.png) — Lossless</option>
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      <input
                        type="checkbox"
                        checked={imgUseTargetKb}
                        onChange={(e) => setImgUseTargetKb(e.target.checked)}
                        className="rounded border-zinc-300"
                      />
                      Cap Each Image (KB)
                    </label>
                    {imgUseTargetKb ? (
                      <input
                        type="number"
                        aria-label="Max kilobytes per image"
                        min={10}
                        max={2000}
                        value={imgTargetKb}
                        onChange={(e) => setImgTargetKb(Number(e.target.value) || 50)}
                        className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm font-mono tabular-nums text-zinc-950 dark:text-zinc-100"
                      />
                    ) : (
                      <div>
                        <input
                          type="range"
                          aria-label="Batch image quality"
                          min={20}
                          max={98}
                          value={imgQuality}
                          onChange={(e) => setImgQuality(Number(e.target.value))}
                          className="w-full accent-cyan-600"
                        />
                        <span className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          Quality: {imgQuality}%
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="bulk-img-maxw"
                      className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                    >
                      Max Width px (0 = Keep)
                    </label>
                    <input
                      id="bulk-img-maxw"
                      type="number"
                      min={0}
                      max={6000}
                      value={imgMaxWidth}
                      onChange={(e) => setImgMaxWidth(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm font-mono tabular-nums text-zinc-950 dark:text-zinc-100"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="button"
                      data-testid="run-bulk-btn"
                      onClick={handleRunBatch}
                      disabled={processing}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-cyan-600 hover:bg-cyan-700 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <FolderArchive className="w-4 h-4" aria-hidden="true" />
                      Convert {files.length} Image{files.length === 1 ? '' : 's'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label
                      htmlFor="bulk-pdf-preset"
                      className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                    >
                      Compression Target
                    </label>
                    <select
                      id="bulk-pdf-preset"
                      value={pdfMode}
                      onChange={(e) =>
                        setPdfMode(
                          e.target.value as 'recommended' | 'extreme' | '100kb' | '200kb'
                        )
                      }
                      className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100"
                    >
                      <option value="recommended">Recommended (Balanced Size &amp; Clarity)</option>
                      <option value="extreme">Extreme Compression (Smallest Size)</option>
                      <option value="100kb">Exam Limit: ≤ 100 KB per PDF</option>
                      <option value="200kb">Portal Limit: ≤ 200 KB per PDF</option>
                    </select>
                  </div>

                  <div className="pb-1.5">
                    <label className="inline-flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200">
                      <input
                        type="checkbox"
                        checked={pdfGrayscale}
                        onChange={(e) => setPdfGrayscale(e.target.checked)}
                        className="rounded border-zinc-300"
                      />
                      Convert pages to grayscale (smaller size)
                    </label>
                  </div>

                  <div>
                    <button
                      type="button"
                      data-testid="run-bulk-btn"
                      onClick={handleRunBatch}
                      disabled={processing}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-cyan-600 hover:bg-cyan-700 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <FolderArchive className="w-4 h-4" aria-hidden="true" />
                      Compress {files.length} PDF{files.length === 1 ? '' : 's'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Live Queue Progress & ZIP Output */}
      {items.length > 0 && (
        <div
          data-testid="bulk-batch-results"
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden"
        >
          <div className="p-5 bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                {processing
                  ? `Processing batch (${completedCount}/${items.length})...`
                  : `Batch complete — ${doneItems.length} of ${items.length} ready`}
              </h3>
              {doneItems.length > 0 && (
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 font-mono tabular-nums">
                  {formatBytes(totalInputBytes)} → {formatBytes(totalOutputBytes)} (
                  {overallSavings >= 0
                    ? `Saved ${overallSavings}%`
                    : `+${Math.abs(overallSavings)}%`}
                  )
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {zipBlob && (
                <button
                  type="button"
                  data-testid="download-bulk-zip-btn"
                  onClick={() => triggerBlobDownload(zipBlob, zipFilename)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-zinc-950 dark:bg-cyan-600 rounded-lg hover:bg-zinc-800 dark:hover:bg-cyan-500 transition-colors"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Download All as ZIP ({formatBytes(zipBlob.size)})
                </button>
              )}
              {!processing && (
                <button
                  type="button"
                  onClick={() => {
                    setItems([]);
                    setZipBlob(null);
                    setFiles([]);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  New Batch
                </button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className="h-full bg-cyan-600 transition-all duration-200"
              style={{ width: `${Math.round((completedCount / items.length) * 100)}%` }}
            />
          </div>

          {/* Per-file Status List */}
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-96 overflow-y-auto">
            {items.map((item) => {
              const saved =
                item.outputBlob && item.sourceFile.size > 0
                  ? calcSavingsPercent(item.sourceFile.size, item.outputBlob.size)
                  : null;
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.status === 'done' && (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {item.status === 'processing' && (
                      <Loader2
                        className="w-4 h-4 text-cyan-600 animate-spin shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {item.status === 'error' && (
                      <XCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                    )}
                    {item.status === 'pending' && (
                      <span className="w-4 h-4 rounded-full border-2 border-zinc-300 dark:border-zinc-600 shrink-0" />
                    )}

                    <div className="min-w-0">
                      <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {item.outputFilename || item.sourceFile.name}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                        {formatBytes(item.sourceFile.size)}
                        {item.outputBlob && (
                          <>
                            {' → '}
                            <span className="text-zinc-800 dark:text-zinc-200 font-semibold">
                              {formatBytes(item.outputBlob.size)}
                            </span>
                            {saved !== null && (
                              <span
                                className={
                                  saved >= 0
                                    ? ' text-emerald-700 dark:text-emerald-400'
                                    : ' text-zinc-500'
                                }
                              >
                                {' '}
                                ({saved >= 0 ? `-${saved}%` : `+${Math.abs(saved)}%`})
                              </span>
                            )}
                          </>
                        )}
                        {item.summary && ` · ${item.summary}`}
                        {item.errorMessage && (
                          <span className="text-red-600 dark:text-red-400">
                            {' '}
                            · {item.errorMessage}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {item.outputBlob && item.outputFilename && (
                    <button
                      type="button"
                      onClick={() => triggerBlobDownload(item.outputBlob!, item.outputFilename!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-md shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Save
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
