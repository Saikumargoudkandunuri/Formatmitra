import { useRef, useState } from 'react';
import { Upload, FileText, Trash2, ArrowUp, ArrowDown, Sparkles } from 'lucide-react';
import { formatBytes } from '../utils/toolMath';

interface FileDropzoneProps {
  accept: string;
  multiple?: boolean;
  files: File[];
  onFilesChange: (files: File[]) => void;
  label?: string;
  helperText?: string;
  onLoadSample?: () => Promise<void>;
  sampleButtonLabel?: string;
  loadingSample?: boolean;
  inputId?: string;
  buttonLabel?: string;
  replaceButtonLabel?: string;
}

export function FileDropzone({
  accept,
  multiple = false,
  files,
  onFilesChange,
  label = 'Select files from your device',
  helperText = 'Processed locally in your browser — files never leave your device.',
  onLoadSample,
  sampleButtonLabel = 'Load Sample File',
  loadingSample = false,
  inputId = 'tool-file-input',
  buttonLabel = 'Choose File',
  replaceButtonLabel = 'Choose Another File',
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleIncoming = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const arr = Array.from(fileList);
    if (multiple) {
      onFilesChange([...files, ...arr]);
    } else {
      onFilesChange([arr[0]]);
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  const moveFile = (idx: number, delta: number) => {
    const next = [...files];
    const target = idx + delta;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    onFilesChange(next);
  };

  const removeFile = (idx: number) => {
    onFilesChange(files.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleIncoming(e.dataTransfer.files);
        }}
        className={`fm-dropzone rounded-xl border border-dashed transition-colors p-6 sm:p-8 text-center ${
          isDragging
            ? 'fm-dropzone-active border-red-600 bg-red-50/40 dark:bg-red-950/30'
            : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-900/50 hover:border-zinc-400 dark:hover:border-zinc-600'
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => handleIncoming(e.target.files)}
          className="sr-only"
        />

        <div className="mx-auto w-11 h-11 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-800 dark:text-zinc-200 mb-3">
          <Upload className="w-5 h-5" aria-hidden="true" />
        </div>

        <p className="text-base font-semibold text-zinc-950 dark:text-zinc-50">{label}</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{helperText}</p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap"
          >
            {files.length > 0 && multiple ? 'Add More Files' : files.length > 0 ? replaceButtonLabel : buttonLabel}
          </button>

          {onLoadSample && (
            <button
              type="button"
              data-testid="load-sample-btn"
              onClick={onLoadSample}
              disabled={loadingSample}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
              {loadingSample ? 'Creating Sample...' : sampleButtonLabel}
            </button>
          )}
        </div>
      </div>

      {files.length > 0 && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-800">
          <div className="px-4 py-2.5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>
              {files.length} {files.length === 1 ? 'file' : 'files'} selected ·{' '}
              <span className="font-mono tabular-nums">
                {formatBytes(files.reduce((s, f) => s + f.size, 0))}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onFilesChange([])}
              className="text-zinc-600 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 font-medium"
            >
              Clear all
            </button>
          </div>

          {files.map((file, idx) => (
            <div
              key={`${file.name}-${file.size}-${idx}`}
              className="px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{file.name}</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                    {formatBytes(file.size)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {multiple && files.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => moveFile(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move ${file.name} up`}
                      className="p-2 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFile(idx, 1)}
                      disabled={idx === files.length - 1}
                      aria-label={`Move ${file.name} down`}
                      className="p-2 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => removeFile(idx)}
                  aria-label={`Remove ${file.name}`}
                  className="p-2 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
