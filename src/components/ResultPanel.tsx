import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, Download, RotateCcw } from 'lucide-react';
import { formatBytes, calcSavingsPercent } from '../utils/toolMath';
import { getNextChainTools } from '../utils/fileRouting';
import { TOOL_BY_SLUG } from '../data/tools';
import { ToolIcon } from './ToolIcon';
import { getCategoryTheme } from '../utils/categoryTheme';
import { useAppState } from '../context/AppStateContext';

export interface ProcessedOutput {
  blob: Blob;
  filename: string;
  originalBytes?: number;
  summaryNote?: string;
  secondaryDownload?: {
    blob: Blob;
    filename: string;
    label: string;
  };
  previewImageUrl?: string;
  previewAudioUrl?: string;
  previewVideoUrl?: string;
  previewText?: string;
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function ResultPanel({
  result,
  onReset,
  currentSlug,
}: {
  result: ProcessedOutput;
  onReset: () => void;
  currentSlug?: string;
}) {
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  const { queueFilesForTool } = useAppState();

  const savings =
    result.originalBytes && result.originalBytes > 0
      ? calcSavingsPercent(result.originalBytes, result.blob.size)
      : null;

  const chainSuggestions = getNextChainTools(
    currentSlug ?? '',
    result.filename,
    result.blob.type
  ).filter((rec) => Boolean(TOOL_BY_SLUG[rec.slug]));

  const handleCopyText = async () => {
    if (!result.previewText) return;
    try {
      await navigator.clipboard?.writeText(result.previewText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard permissions are restricted
    }
  };

  const handleChainTool = (targetSlug: string) => {
    const file = new File([result.blob], result.filename, {
      type: result.blob.type || 'application/octet-stream',
    });
    const sourceLabel = (currentSlug && TOOL_BY_SLUG[currentSlug]?.name) || 'Previous Tool';
    queueFilesForTool(targetSlug, [file], sourceLabel);
    navigate(`/${targetSlug}`);
  };

  return (
    <div
      data-testid="tool-result-panel"
      className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/25 p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Ready to download
            </h3>
            <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-0.5 break-all">
              {result.filename}
            </p>
            {result.summaryNote && (
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{result.summaryNote}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => triggerBlobDownload(result.blob, result.filename)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-zinc-950 dark:bg-emerald-600 rounded-lg hover:bg-zinc-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Download File
          </button>

          {result.secondaryDownload && (
            <button
              type="button"
              onClick={() =>
                triggerBlobDownload(
                  result.secondaryDownload!.blob,
                  result.secondaryDownload!.filename
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              {result.secondaryDownload.label}
            </button>
          )}

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Exact Tabular Size Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-emerald-200/80 dark:border-emerald-900/60 text-sm">
        {result.originalBytes !== undefined && (
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Original Size</p>
            <p className="font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
              {formatBytes(result.originalBytes)}
            </p>
          </div>
        )}
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Output Size</p>
          <p className="font-mono tabular-nums font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5">
            {formatBytes(result.blob.size)}
          </p>
        </div>
        {savings !== null && (
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Size Change</p>
            <p
              className={`font-mono tabular-nums font-semibold mt-0.5 ${
                savings >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-zinc-700 dark:text-zinc-300'
              }`}
            >
              {savings >= 0 ? `Saved ${savings}%` : `+${Math.abs(savings)}%`}
            </p>
          </div>
        )}
      </div>

      {/* One-Click Tool Chaining Bar: Send this output directly to the next tool */}
      {chainSuggestions.length > 0 && (
        <div
          data-testid="tool-chain-strip"
          className="pt-4 border-t border-emerald-200/80 dark:border-emerald-900/60 space-y-2.5"
        >
          <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            Continue with this file → <span className="font-normal text-zinc-500 dark:text-zinc-400">(no re-upload needed)</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {chainSuggestions.map((rec) => {
              const targetTool = TOOL_BY_SLUG[rec.slug];
              if (!targetTool) return null;
              const theme = getCategoryTheme(targetTool.category);
              return (
                <button
                  key={rec.slug}
                  type="button"
                  data-testid={`chain-to-${rec.slug}`}
                  onClick={() => handleChainTool(rec.slug)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 ${theme.cardHoverBorder} text-xs font-semibold text-zinc-900 dark:text-zinc-100 transition-colors`}
                >
                  <span
                    className={`w-5 h-5 rounded ${theme.iconBg} ${theme.iconText} flex items-center justify-center shrink-0`}
                  >
                    <ToolIcon name={targetTool.iconName} className="w-3 h-3" />
                  </span>
                  <span>{rec.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Live Previews */}
      {result.previewImageUrl && (
        <div className="pt-2">
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
            Output Preview
          </p>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white p-3 inline-block max-w-full">
            <img
              src={result.previewImageUrl}
              alt="Processed output preview"
              className="max-h-64 w-auto object-contain rounded"
            />
          </div>
        </div>
      )}

      {result.previewAudioUrl && (
        <div className="pt-2">
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
            Audio Preview
          </p>
          <audio controls src={result.previewAudioUrl} className="w-full max-w-md" />
        </div>
      )}

      {result.previewVideoUrl && (
        <div className="pt-2">
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
            Video Preview
          </p>
          <video
            controls
            src={result.previewVideoUrl}
            className="w-full max-w-lg rounded-lg border border-zinc-200 dark:border-zinc-700 bg-black"
          />
        </div>
      )}

      {result.previewText !== undefined && (
        <div className="pt-2 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Extracted Text Preview
            </p>
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:text-red-700"
            >
              {copied && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy to Clipboard'}
            </button>
          </div>
          <textarea
            readOnly
            value={result.previewText}
            rows={8}
            aria-label="Extracted text preview"
            className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3 font-mono text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed"
          />
        </div>
      )}
    </div>
  );
}
