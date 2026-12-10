import { useEffect, useState } from 'react';
import type { ToolSpec } from '../../data/tools';
import { FileDropzone } from '../FileDropzone';
import { ResultPanel, type ProcessedOutput } from '../ResultPanel';
import {
  compressAudioLocal,
  compressVideoLocal,
  extractAudioFromVideoLocal,
} from '../../utils/imageMediaOps';
import { createSampleAudioFile, createSampleVideoFile } from '../../utils/sampleFiles';
import { useAppState } from '../../context/AppStateContext';

export function MediaWorkspace({ tool }: { tool: ToolSpec }) {
  const { consumeFilesForTool } = useAppState();
  const [files, setFiles] = useState<File[]>([]);
  const [loadingSample, setLoadingSample] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  // Audio options
  const [sampleRate, setSampleRate] = useState<11025 | 16000 | 22050 | 32000>(16000);
  const [mono, setMono] = useState(true);

  // Video options
  const [maxHeight, setMaxHeight] = useState<720 | 480 | 360>(480);
  const [bitrateKbps, setBitrateKbps] = useState(650);

  // Video to audio options
  const [extractRate, setExtractRate] = useState<22050 | 44100>(22050);

  useEffect(() => {
    const incoming = consumeFilesForTool(tool.slug);
    setFiles(incoming && incoming.files.length > 0 ? incoming.files : []);
    setResult(null);
    setError(null);
    setProgress(0);
  }, [tool.slug, consumeFilesForTool]);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      const sample =
        tool.slug === 'compress-audio' || tool.slug === 'audio-to-wav'
          ? await createSampleAudioFile()
          : await createSampleVideoFile();
      setFiles([sample]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to synthesize sample media.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRun = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setProgress(5);
    setError(null);
    try {
      const file = files[0];
      const base = file.name.replace(/\.[^.]+$/, '');

      if (tool.slug === 'compress-audio' || tool.slug === 'audio-to-wav') {
        const targetRate = tool.slug === 'audio-to-wav' ? extractRate : sampleRate;
        const isMono = tool.slug === 'audio-to-wav' ? false : mono;
        const res = await compressAudioLocal(file, {
          targetSampleRate: targetRate as 11025 | 16000 | 22050 | 32000,
          mono: isMono,
        });
        setProgress(100);
        setResult({
          blob: res.blob,
          filename:
            tool.slug === 'audio-to-wav'
              ? `${base}-converted.wav`
              : `${base}-compressed-${sampleRate}hz.wav`,
          originalBytes: file.size,
          summaryNote: `${res.durationSec}s · ${res.sampleRate} Hz · ${
            res.channels === 1 ? 'Mono' : 'Stereo'
          } 16-bit PCM WAV`,
          previewAudioUrl: URL.createObjectURL(res.blob),
        });
      } else if (tool.slug === 'video-to-audio') {
        const res = await extractAudioFromVideoLocal(file, {
          sampleRate: extractRate,
          mono,
        });
        setProgress(100);
        setResult({
          blob: res.blob,
          filename: `${base}-audio.wav`,
          originalBytes: file.size,
          summaryNote: `Extracted ${res.durationSec}s clean audio track (${extractRate} Hz).`,
          previewAudioUrl: URL.createObjectURL(res.blob),
        });
      } else {
        const res = await compressVideoLocal(
          file,
          { maxHeight, videoBitsPerSecond: bitrateKbps * 1000 },
          (pct) => setProgress(pct)
        );
        setResult({
          blob: res.blob,
          filename: `${base}-${res.height}p-compressed.webm`,
          originalBytes: file.size,
          summaryNote: `${res.width} × ${res.height} · ${bitrateKbps} kbps WebM · ${res.durationSec}s`,
          previewVideoUrl: URL.createObjectURL(res.blob),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media processing failed in this browser.');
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
          setProgress(0);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <FileDropzone
        accept={tool.accept}
        files={files}
        onFilesChange={setFiles}
        onLoadSample={handleLoadSample}
        sampleButtonLabel={
          tool.slug === 'compress-audio' || tool.slug === 'audio-to-wav'
            ? 'Load Sample Audio Clip'
            : 'Load Sample Video Clip'
        }
        loadingSample={loadingSample}
      />

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {files.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-5 space-y-5">
          {tool.slug === 'compress-audio' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="aud-rate" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Target Sample Rate
                </label>
                <select
                  id="aud-rate"
                  value={sampleRate}
                  onChange={(e) => setSampleRate(Number(e.target.value) as 11025 | 16000 | 22050 | 32000)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={11025}>11 kHz — Ultra-Small Speech</option>
                  <option value={16000}>16 kHz — Clear Voice Memo (Recommended)</option>
                  <option value={22050}>22 kHz — Balanced Podcast</option>
                  <option value={32000}>32 kHz — High Clarity Music</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={mono}
                    onChange={(e) => setMono(e.target.checked)}
                  />
                  Downmix Stereo to Mono (cuts file size in half)
                </label>
              </div>
            </div>
          )}

          {(tool.slug === 'video-to-audio' || tool.slug === 'audio-to-wav') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="v2a-rate" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Output WAV Sample Rate
                </label>
                <select
                  id="v2a-rate"
                  value={extractRate}
                  onChange={(e) => setExtractRate(Number(e.target.value) as 22050 | 44100)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={22050}>22.05 kHz — Compact Voice / Lecture</option>
                  <option value={44100}>44.1 kHz — Full CD Quality</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={mono}
                    onChange={(e) => setMono(e.target.checked)}
                  />
                  Export as compact Mono channel
                </label>
              </div>
            </div>
          )}

          {tool.slug === 'compress-video' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="vid-res" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Target Max Resolution
                </label>
                <select
                  id="vid-res"
                  value={maxHeight}
                  onChange={(e) => setMaxHeight(Number(e.target.value) as 720 | 480 | 360)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={720}>720p HD (Balanced)</option>
                  <option value={480}>480p Web &amp; WhatsApp (Recommended)</option>
                  <option value={360}>360p Compact Email Size</option>
                </select>
              </div>
              <div>
                <label htmlFor="vid-br" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Target Video Bitrate ({bitrateKbps} kbps)
                </label>
                <input
                  id="vid-br"
                  type="range"
                  min={250}
                  max={2500}
                  step={50}
                  value={bitrateKbps}
                  onChange={(e) => setBitrateKbps(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
            </div>
          )}

          {processing && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-600 font-mono tabular-nums">
                <span>Processing locally in browser...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-zinc-200 overflow-hidden">
                <div
                  className="h-full bg-red-600 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            data-testid="run-tool-btn"
            onClick={handleRun}
            disabled={processing}
            className="px-6 py-3 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
          >
            {processing ? 'Encoding locally...' : `Run ${tool.name}`}
          </button>
        </div>
      )}
    </div>
  );
}
