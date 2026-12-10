import { useEffect, useState } from 'react';
import type { ToolSpec } from '../../data/tools';
import { FileDropzone } from '../FileDropzone';
import { ResultPanel, type ProcessedOutput } from '../ResultPanel';
import {
  excelToCsv,
  csvToExcel,
  jsonToCsv,
  csvToJson,
  excelToJson,
  jsonToExcel,
  xmlToJson,
  wordToHtml,
  wordToText,
  markdownToHtml,
  filesToZip,
} from '../../utils/dataConvertOps';
import { bytesToBlob } from '../../utils/toolMath';
import {
  createSampleCsvFile,
  createSampleDocxFile,
  createSampleExcelFile,
  createSampleJsonFile,
  createSampleMarkdownFile,
  createSampleXmlFile,
} from '../../utils/sampleFiles';
import { useAppState } from '../../context/AppStateContext';

export function DataConvertWorkspace({ tool }: { tool: ToolSpec }) {
  const { consumeFilesForTool } = useAppState();
  const [files, setFiles] = useState<File[]>([]);
  const [loadingSample, setLoadingSample] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  // Format-specific controls
  const [sheetName, setSheetName] = useState('ConvertedData');
  const [prettyJson, setPrettyJson] = useState(true);
  const [zipLevel, setZipLevel] = useState(6);

  useEffect(() => {
    const incoming = consumeFilesForTool(tool.slug);
    setFiles(incoming && incoming.files.length > 0 ? incoming.files : []);
    setResult(null);
    setError(null);
  }, [tool.slug, consumeFilesForTool]);

  const sampleLabel = (() => {
    switch (tool.slug) {
      case 'excel-to-csv':
      case 'excel-to-json':
        return 'Load Sample Excel (.xlsx)';
      case 'csv-to-excel':
      case 'csv-to-json':
        return 'Load Sample CSV';
      case 'json-to-csv':
      case 'json-to-excel':
        return 'Load Sample JSON';
      case 'xml-to-json':
        return 'Load Sample XML';
      case 'word-to-html':
      case 'word-to-text':
        return 'Load Sample Word (.docx)';
      case 'markdown-to-html':
        return 'Load Sample Markdown (.md)';
      case 'files-to-zip':
        return 'Load 3 Sample Files';
      default:
        return 'Load Sample File';
    }
  })();

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setError(null);
    try {
      switch (tool.slug) {
        case 'excel-to-csv':
        case 'excel-to-json':
          setFiles([await createSampleExcelFile()]);
          break;
        case 'csv-to-excel':
        case 'csv-to-json':
          setFiles([createSampleCsvFile()]);
          break;
        case 'json-to-csv':
        case 'json-to-excel':
          setFiles([createSampleJsonFile()]);
          break;
        case 'xml-to-json':
          setFiles([createSampleXmlFile()]);
          break;
        case 'word-to-html':
        case 'word-to-text':
          setFiles([await createSampleDocxFile()]);
          break;
        case 'markdown-to-html':
          setFiles([createSampleMarkdownFile()]);
          break;
        case 'files-to-zip':
          setFiles([createSampleCsvFile(), createSampleJsonFile(), createSampleMarkdownFile()]);
          break;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample file.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRun = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError(null);
    try {
      const first = files[0];
      const base = first.name.replace(/\.[^.]+$/, '') || 'converted';

      switch (tool.slug) {
        case 'excel-to-csv': {
          const bytes = new Uint8Array(await first.arrayBuffer());
          const out = excelToCsv(bytes, 0);
          setResult({
            blob: new Blob([out.csv], { type: 'text/csv;charset=utf-8' }),
            filename: `${base}.csv`,
            originalBytes: first.size,
            summaryNote: `Sheet "${out.activeSheet}" · ${out.rowCount} rows exported to UTF-8 CSV.`,
            previewText: out.csv,
          });
          break;
        }
        case 'csv-to-excel': {
          const text = await first.text();
          const out = csvToExcel(text, sheetName);
          setResult({
            blob: bytesToBlob(
              out.bytes,
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            ),
            filename: `${base}.xlsx`,
            originalBytes: first.size,
            summaryNote: `Created Excel workbook "${sheetName}" · ${out.rowCount} rows × ${out.colCount} columns.`,
          });
          break;
        }
        case 'json-to-csv': {
          const text = await first.text();
          const out = jsonToCsv(text);
          setResult({
            blob: new Blob([out.csv], { type: 'text/csv;charset=utf-8' }),
            filename: `${base}.csv`,
            originalBytes: first.size,
            summaryNote: `Converted ${out.rowCount} JSON records across ${out.headers.length} columns.`,
            previewText: out.csv,
          });
          break;
        }
        case 'csv-to-json': {
          const text = await first.text();
          const out = csvToJson(text, prettyJson);
          setResult({
            blob: new Blob([out.json], { type: 'application/json;charset=utf-8' }),
            filename: `${base}.json`,
            originalBytes: first.size,
            summaryNote: `Parsed ${out.rowCount} CSV rows into ${prettyJson ? 'formatted' : 'minified'} JSON.`,
            previewText: out.json,
          });
          break;
        }
        case 'excel-to-json': {
          const bytes = new Uint8Array(await first.arrayBuffer());
          const out = excelToJson(bytes, 0, prettyJson);
          setResult({
            blob: new Blob([out.json], { type: 'application/json;charset=utf-8' }),
            filename: `${base}.json`,
            originalBytes: first.size,
            summaryNote: `Sheet "${out.activeSheet}" · ${out.rowCount} objects exported to JSON.`,
            previewText: out.json,
          });
          break;
        }
        case 'json-to-excel': {
          const text = await first.text();
          const out = jsonToExcel(text, sheetName);
          setResult({
            blob: bytesToBlob(
              out.bytes,
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            ),
            filename: `${base}.xlsx`,
            originalBytes: first.size,
            summaryNote: `Exported ${out.rowCount} JSON records across ${out.colCount} Excel columns.`,
          });
          break;
        }
        case 'xml-to-json': {
          const text = await first.text();
          const out = xmlToJson(text, prettyJson);
          setResult({
            blob: new Blob([out.json], { type: 'application/json;charset=utf-8' }),
            filename: `${base}.json`,
            originalBytes: first.size,
            summaryNote: `Parsed root <${out.rootTag}> into structured JSON locally.`,
            previewText: out.json,
          });
          break;
        }
        case 'word-to-html': {
          const ab = await first.arrayBuffer();
          const out = await wordToHtml(ab, base);
          setResult({
            blob: new Blob([out.html], { type: 'text/html;charset=utf-8' }),
            filename: `${base}.html`,
            originalBytes: first.size,
            summaryNote: `Converted .docx to clean responsive HTML5 (${out.snippetHtml.length} chars body markup).`,
            previewText: out.html,
          });
          break;
        }
        case 'word-to-text': {
          const ab = await first.arrayBuffer();
          const out = await wordToText(ab);
          setResult({
            blob: new Blob([out.text], { type: 'text/plain;charset=utf-8' }),
            filename: `${base}.txt`,
            originalBytes: first.size,
            summaryNote: `Extracted ${out.wordCount} words of clean UTF-8 plain text.`,
            previewText: out.text,
          });
          break;
        }
        case 'markdown-to-html': {
          const text = await first.text();
          const out = markdownToHtml(text, base);
          setResult({
            blob: new Blob([out.html], { type: 'text/html;charset=utf-8' }),
            filename: `${base}.html`,
            originalBytes: first.size,
            summaryNote: 'Compiled Markdown headings, lists, code blocks, and links into standalone HTML.',
            previewText: out.html,
          });
          break;
        }
        case 'files-to-zip': {
          const items = await Promise.all(
            files.map(async (f) => ({
              name: f.name,
              data: new Uint8Array(await f.arrayBuffer()),
            }))
          );
          const totalOrig = files.reduce((sum, f) => sum + f.size, 0);
          const zipBytes = await filesToZip(items, zipLevel);
          setResult({
            blob: bytesToBlob(zipBytes, 'application/zip'),
            filename: `formatmitra-archive-${files.length}-files.zip`,
            originalBytes: totalOrig,
            summaryNote: `Bundled ${files.length} file(s) with DEFLATE level ${zipLevel}.`,
          });
          break;
        }
        default:
          throw new Error(`Unsupported converter: ${tool.slug}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed. Please check the file format.');
    } finally {
      setProcessing(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        result={result}
        currentSlug={tool.slug}
        onReset={() => {
          setResult(null);
          setFiles([]);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <FileDropzone
        accept={tool.accept}
        multiple={tool.multiple}
        files={files}
        onFilesChange={setFiles}
        onLoadSample={handleLoadSample}
        sampleButtonLabel={sampleLabel}
        loadingSample={loadingSample}
      />

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {files.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-5 space-y-5">
          {(tool.slug === 'csv-to-excel' || tool.slug === 'json-to-excel') && (
            <div className="max-w-sm">
              <label htmlFor="sheet-name" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Worksheet Tab Name
              </label>
              <input
                id="sheet-name"
                type="text"
                value={sheetName}
                onChange={(e) => setSheetName(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          )}

          {(tool.slug === 'csv-to-json' || tool.slug === 'excel-to-json' || tool.slug === 'xml-to-json') && (
            <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={prettyJson}
                onChange={(e) => setPrettyJson(e.target.checked)}
                className="rounded border-zinc-300"
              />
              Pretty-print JSON with 2-space indentation
            </label>
          )}

          {tool.slug === 'files-to-zip' && (
            <div className="max-w-sm">
              <label htmlFor="zip-level" className="block text-xs font-medium text-zinc-700 mb-1.5">
                DEFLATE Compression Strength (Level {zipLevel})
              </label>
              <input
                id="zip-level"
                type="range"
                min={1}
                max={9}
                value={zipLevel}
                onChange={(e) => setZipLevel(Number(e.target.value))}
                className="w-full accent-red-600"
              />
            </div>
          )}

          <div>
            <button
              type="button"
              data-testid="run-tool-btn"
              onClick={handleRun}
              disabled={processing}
              className="px-6 py-3 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
            >
              {processing ? 'Converting locally...' : `Run ${tool.name}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
