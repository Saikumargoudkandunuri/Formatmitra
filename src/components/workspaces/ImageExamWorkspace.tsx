import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import type { ToolSpec } from '../../data/tools';
import { FileDropzone } from '../FileDropzone';
import { ResultPanel, triggerBlobDownload, type ProcessedOutput } from '../ResultPanel';
import {
  compressImageLocal,
  createPassportPhotosLocal,
  processSignatureLocal,
  removeBackgroundLocal,
  generateQrCodeAssets,
  svgToPngLocal,
  imageToIcoLocal,
  PASSPORT_PRESETS,
} from '../../utils/imageMediaOps';
import { buildUpiPayload, buildWifiPayload } from '../../utils/toolMath';
import {
  createSampleImageFile,
  createSampleImageByMime,
  createSampleSvgFile,
} from '../../utils/sampleFiles';
import { useAppState } from '../../context/AppStateContext';

const IMAGE_PAIR_TARGET: Record<string, 'image/jpeg' | 'image/webp' | 'image/png'> = {
  'convert-image': 'image/png',
  'webp-to-png': 'image/png',
  'webp-to-jpg': 'image/jpeg',
  'png-to-jpg': 'image/jpeg',
  'jpg-to-png': 'image/png',
  'png-to-webp': 'image/webp',
  'jpg-to-webp': 'image/webp',
};

export function ImageExamWorkspace({ tool }: { tool: ToolSpec }) {
  const { consumeFilesForTool } = useAppState();
  const [files, setFiles] = useState<File[]>([]);
  const [handoffBanner, setHandoffBanner] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  // Image compress / convert options
  const [quality, setQuality] = useState(78);
  const [useTargetKb, setUseTargetKb] = useState(Boolean(tool.targetKb));
  const [targetKb, setTargetKb] = useState(tool.targetKb ?? 50);
  const [outFormat, setOutFormat] = useState<'image/jpeg' | 'image/webp' | 'image/png'>(
    IMAGE_PAIR_TARGET[tool.slug] ?? 'image/jpeg'
  );
  const [maxWidth, setMaxWidth] = useState<number>(0);

  // SVG to PNG options
  const [svgScale, setSvgScale] = useState<number>(2);
  const [svgBg, setSvgBg] = useState<'transparent' | '#FFFFFF'>('transparent');

  // Image to ICO options
  const [icoSizes, setIcoSizes] = useState<number[]>([16, 32, 48, 64]);

  // Passport maker options
  const [passportPresetId, setPassportPresetId] = useState('india-passport');
  const [passportZoom, setPassportZoom] = useState(1.0);
  const [passportOffsetY, setPassportOffsetY] = useState(0);
  const [passportBg, setPassportBg] = useState('#FFFFFF');
  const [passportBorder, setPassportBorder] = useState(true);
  const [passportSheet, setPassportSheet] = useState<'4x6' | 'A4'>('4x6');

  // Signature resizer options
  const [sigPreset, setSigPreset] = useState('ssc');
  const [sigW, setSigW] = useState(140);
  const [sigH, setSigH] = useState(60);
  const [sigTargetKb, setSigTargetKb] = useState(20);
  const [sigCleanWhite, setSigCleanWhite] = useState(true);
  const [sigInkBoost, setSigInkBoost] = useState(0.5);

  // Background remover options
  const [bgTolerance, setBgTolerance] = useState(28);
  const [bgEdgeOnly, setBgEdgeOnly] = useState(true);
  const [bgReplace, setBgReplace] = useState<'transparent' | '#FFFFFF' | '#DBEAFE'>('transparent');

  // QR Code Generator state
  const [qrMode, setQrMode] = useState<'url' | 'upi' | 'wifi' | 'text'>('url');
  const [qrText, setQrText] = useState('https://formatmitra.dpdns.org');
  const [upiVpa, setUpiVpa] = useState('formatmitra@upi');
  const [upiName, setUpiName] = useState('FormatMitra');
  const [upiAmount, setUpiAmount] = useState('');
  const [wifiSsid, setWifiSsid] = useState('OfficeWiFi');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiSec, setWifiSec] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [qrSize, setQrSize] = useState(512);
  const [qrFg, setQrFg] = useState('#09090B');
  const [qrBg, setQrBg] = useState('#FFFFFF');
  const [qrEc, setQrEc] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [qrOutput, setQrOutput] = useState<{ pngDataUrl: string; svgString: string } | null>(null);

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
    setResult(null);
    setError(null);
    setUseTargetKb(Boolean(tool.targetKb));
    setTargetKb(tool.targetKb ?? 50);
    setOutFormat(IMAGE_PAIR_TARGET[tool.slug] ?? 'image/jpeg');
  }, [tool.slug, tool.targetKb, consumeFilesForTool]);

  // Live QR Code generation
  useEffect(() => {
    if (tool.slug !== 'qr-code-generator') return;
    let cancelled = false;
    const payload =
      qrMode === 'upi'
        ? buildUpiPayload(upiVpa, upiName, upiAmount)
        : qrMode === 'wifi'
          ? buildWifiPayload(wifiSsid, wifiPass, wifiSec)
          : qrText;

    generateQrCodeAssets(payload, {
      size: qrSize,
      fgColor: qrFg,
      bgColor: qrBg,
      errorCorrectionLevel: qrEc,
    })
      .then((res) => {
        if (!cancelled) setQrOutput(res);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [tool.slug, qrMode, qrText, upiVpa, upiName, upiAmount, wifiSsid, wifiPass, wifiSec, qrSize, qrFg, qrBg, qrEc]);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      if (tool.slug === 'svg-to-png') {
        setFiles([createSampleSvgFile()]);
      } else if (tool.slug === 'webp-to-png' || tool.slug === 'webp-to-jpg') {
        setFiles([await createSampleImageByMime('image/webp')]);
      } else if (tool.slug === 'png-to-jpg' || tool.slug === 'png-to-webp' || tool.slug === 'image-to-ico') {
        setFiles([await createSampleImageByMime('image/png')]);
      } else if (tool.slug === 'jpg-to-png' || tool.slug === 'jpg-to-webp') {
        setFiles([await createSampleImageByMime('image/jpeg')]);
      } else {
        const sample = await createSampleImageFile(
          tool.slug === 'signature-resizer' ? 'signature' : 'photo'
        );
        setFiles([sample]);
      }
    } finally {
      setLoadingSample(false);
    }
  };

  const applySigPreset = (preset: string) => {
    setSigPreset(preset);
    if (preset === 'ssc') {
      setSigW(140);
      setSigH(60);
      setSigTargetKb(20);
    } else if (preset === 'ibps') {
      setSigW(200);
      setSigH(80);
      setSigTargetKb(20);
    } else if (preset === 'gate') {
      setSigW(560);
      setSigH(160);
      setSigTargetKb(100);
    }
  };

  const handleProcess = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError(null);
    try {
      const first = files[0];
      const base = first.name.replace(/\.[^.]+$/, '');

      if (tool.slug === 'passport-photo-maker') {
        const preset = PASSPORT_PRESETS.find((p) => p.id === passportPresetId) ?? PASSPORT_PRESETS[0];
        const res = await createPassportPhotosLocal(first, {
          preset,
          zoom: passportZoom,
          offsetY: passportOffsetY,
          bgColor: passportBg,
          addBorder: passportBorder,
          sheetType: passportSheet,
        });
        setResult({
          blob: res.singleBlob,
          filename: `${base}-${preset.id}.jpg`,
          originalBytes: first.size,
          summaryNote: `${preset.label} (${preset.desc}) · Printable ${passportSheet} sheet includes ${res.copiesOnSheet} ready-to-cut copies.`,
          previewImageUrl: res.sheetUrl,
          secondaryDownload: {
            blob: res.sheetBlob,
            filename: `${base}-${passportSheet}-sheet-${res.copiesOnSheet}copies.jpg`,
            label: `Download ${passportSheet} Print Sheet (${res.copiesOnSheet} copies)`,
          },
        });
        return;
      }

      if (tool.slug === 'signature-resizer') {
        const res = await processSignatureLocal(first, {
          widthPx: sigW,
          heightPx: sigH,
          targetKb: sigTargetKb,
          cleanWhiteBg: sigCleanWhite,
          inkBoost: sigInkBoost,
        });
        setResult({
          blob: res.blob,
          filename: `${base}-${sigW}x${sigH}-signature.jpg`,
          originalBytes: first.size,
          summaryNote: `Resized to ${res.width} × ${res.height} px · Target ≤ ${sigTargetKb} KB.`,
          previewImageUrl: res.dataUrl,
        });
        return;
      }

      if (tool.slug === 'remove-background') {
        const res = await removeBackgroundLocal(first, {
          tolerance: bgTolerance,
          edgeFloodOnly: bgEdgeOnly,
          replacementBg: bgReplace,
        });
        setResult({
          blob: res.blob,
          filename: `${base}-no-bg.png`,
          originalBytes: first.size,
          summaryNote: `${res.width} × ${res.height} px PNG · ${
            bgReplace === 'transparent' ? 'Transparent alpha channel' : 'Solid backdrop applied'
          }.`,
          previewImageUrl: res.dataUrl,
        });
        return;
      }

      if (tool.slug === 'svg-to-png') {
        const res = await svgToPngLocal(first, { scale: svgScale, background: svgBg });
        setResult({
          blob: res.blob,
          filename: `${base}-${res.width}x${res.height}.png`,
          originalBytes: first.size,
          summaryNote: `Rendered crisp ${res.width} × ${res.height} px PNG at ${svgScale}× vector scale.`,
          previewImageUrl: res.dataUrl,
        });
        return;
      }

      if (tool.slug === 'image-to-ico') {
        const res = await imageToIcoLocal(first, icoSizes);
        setResult({
          blob: res.blob,
          filename: `${base}-favicon.ico`,
          originalBytes: first.size,
          summaryNote: `Multi-size ICO bundle containing ${res.sizes.map((s) => `${s}×${s}`).join(', ')} px layers.`,
          previewImageUrl: res.previewUrl,
        });
        return;
      }

      // Compress Image / 20 KB / 50 KB / Format Converters
      const isPairConverter = tool.slug in IMAGE_PAIR_TARGET;
      const ext = outFormat === 'image/png' ? 'png' : outFormat === 'image/webp' ? 'webp' : 'jpg';
      if (files.length === 1) {
        const res = await compressImageLocal(first, {
          format: outFormat,
          quality: quality / 100,
          maxWidth: maxWidth > 0 ? maxWidth : undefined,
          targetKb: !isPairConverter && useTargetKb ? targetKb : undefined,
        });
        setResult({
          blob: res.blob,
          filename: `${base}-${isPairConverter ? 'converted' : 'compressed'}.${ext}`,
          originalBytes: first.size,
          summaryNote: `${res.width} × ${res.height} px · ${ext.toUpperCase()} · Quality ${Math.round(res.achievedQuality * 100)}%`,
          previewImageUrl: URL.createObjectURL(res.blob),
        });
      } else {
        const zip = new JSZip();
        let totalOrig = 0;
        let firstPreviewUrl: string | undefined;
        for (const f of files) {
          totalOrig += f.size;
          const res = await compressImageLocal(f, {
            format: outFormat,
            quality: quality / 100,
            maxWidth: maxWidth > 0 ? maxWidth : undefined,
            targetKb: useTargetKb ? targetKb : undefined,
          });
          if (!firstPreviewUrl) firstPreviewUrl = URL.createObjectURL(res.blob);
          zip.file(`${f.name.replace(/\.[^.]+$/, '')}.${ext}`, res.blob);
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        setResult({
          blob: zipBlob,
          filename: `formatmitra-images-${files.length}.zip`,
          originalBytes: totalOrig,
          summaryNote: `${files.length} images exported cleanly in one ZIP archive.`,
          previewImageUrl: firstPreviewUrl,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setProcessing(false);
    }
  };

  // Dedicated Live QR Code Generator UI
  if (tool.slug === 'qr-code-generator') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap gap-1 p-1 bg-zinc-100 rounded-lg w-fit">
            {(
              [
                { id: 'url', label: 'Website URL' },
                { id: 'upi', label: 'UPI Payment' },
                { id: 'wifi', label: 'Wi-Fi' },
                { id: 'text', label: 'Plain Text' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQrMode(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  qrMode === tab.id ? 'bg-white text-zinc-950 shadow-sm' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {qrMode === 'url' || qrMode === 'text' ? (
            <div>
              <label htmlFor="qr-text" className="block text-sm font-medium text-zinc-800 mb-1.5">
                {qrMode === 'url' ? 'Destination URL' : 'Text Content'}
              </label>
              <textarea
                id="qr-text"
                rows={3}
                value={qrText}
                onChange={(e) => setQrText(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm"
                placeholder="https://formatmitra.dpdns.org"
              />
            </div>
          ) : qrMode === 'upi' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="upi-vpa" className="block text-xs font-medium text-zinc-700 mb-1">
                  UPI ID (VPA)
                </label>
                <input
                  id="upi-vpa"
                  type="text"
                  value={upiVpa}
                  onChange={(e) => setUpiVpa(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="upi-name" className="block text-xs font-medium text-zinc-700 mb-1">
                  Payee Name
                </label>
                <input
                  id="upi-name"
                  type="text"
                  value={upiName}
                  onChange={(e) => setUpiName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="upi-amt" className="block text-xs font-medium text-zinc-700 mb-1">
                  Fixed Amount in ₹ (Optional)
                </label>
                <input
                  id="upi-amt"
                  type="number"
                  min={0}
                  value={upiAmount}
                  onChange={(e) => setUpiAmount(e.target.value)}
                  placeholder="Leave blank for open amount"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="wifi-ssid" className="block text-xs font-medium text-zinc-700 mb-1">
                  Network Name (SSID)
                </label>
                <input
                  id="wifi-ssid"
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="wifi-sec" className="block text-xs font-medium text-zinc-700 mb-1">
                  Security
                </label>
                <select
                  id="wifi-sec"
                  value={wifiSec}
                  onChange={(e) => setWifiSec(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open (No Password)</option>
                </select>
              </div>
              {wifiSec !== 'nopass' && (
                <div className="sm:col-span-2">
                  <label htmlFor="wifi-pass" className="block text-xs font-medium text-zinc-700 mb-1">
                    Password
                  </label>
                  <input
                    id="wifi-pass"
                    type="text"
                    value={wifiPass}
                    onChange={(e) => setWifiPass(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
            <div>
              <label htmlFor="qr-size" className="block text-xs font-medium text-zinc-700 mb-1">
                PNG Size (px)
              </label>
              <select
                id="qr-size"
                value={qrSize}
                onChange={(e) => setQrSize(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm font-mono tabular-nums"
              >
                <option value={256}>256 px</option>
                <option value={512}>512 px</option>
                <option value={1024}>1024 px</option>
              </select>
            </div>
            <div>
              <label htmlFor="qr-ec" className="block text-xs font-medium text-zinc-700 mb-1">
                Error Correction
              </label>
              <select
                id="qr-ec"
                value={qrEc}
                onChange={(e) => setQrEc(e.target.value as 'L' | 'M' | 'Q' | 'H')}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm"
              >
                <option value="L">Low (7%)</option>
                <option value="M">Medium (15%)</option>
                <option value="Q">Quartile (25%)</option>
                <option value="H">High (30%)</option>
              </select>
            </div>
            <div>
              <label htmlFor="qr-fg" className="block text-xs font-medium text-zinc-700 mb-1">
                Foreground
              </label>
              <input
                id="qr-fg"
                type="color"
                value={qrFg}
                onChange={(e) => setQrFg(e.target.value)}
                className="h-9 w-full rounded-lg border border-zinc-300 bg-white p-1"
              />
            </div>
            <div>
              <label htmlFor="qr-bg" className="block text-xs font-medium text-zinc-700 mb-1">
                Background
              </label>
              <input
                id="qr-bg"
                type="color"
                value={qrBg}
                onChange={(e) => setQrBg(e.target.value)}
                className="h-9 w-full rounded-lg border border-zinc-300 bg-white p-1"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-zinc-200 bg-zinc-50 p-6 flex flex-col items-center gap-5">
          {qrOutput ? (
            <img
              src={qrOutput.pngDataUrl}
              alt="Generated QR code"
              className="w-56 h-56 rounded-lg border border-zinc-200 bg-white p-2"
            />
          ) : (
            <div className="w-56 h-56 rounded-lg border border-zinc-200 bg-white" />
          )}
          <div className="flex flex-wrap justify-center gap-2.5 w-full">
            <button
              type="button"
              disabled={!qrOutput}
              onClick={async () => {
                if (!qrOutput) return;
                const resp = await fetch(qrOutput.pngDataUrl);
                const blob = await resp.blob();
                triggerBlobDownload(blob, `formatmitra-qr-${qrSize}px.png`);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-zinc-950 rounded-lg hover:bg-zinc-800 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Download PNG
            </button>
            <button
              type="button"
              disabled={!qrOutput}
              onClick={() => {
                if (!qrOutput) return;
                const blob = new Blob([qrOutput.svgString], { type: 'image/svg+xml' });
                triggerBlobDownload(blob, 'formatmitra-qr.svg');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Download SVG
            </button>
          </div>
        </div>
      </div>
    );
  }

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
      {handoffBanner && (
        <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-4 py-2.5 text-xs font-medium text-blue-900 dark:text-blue-200">
          {handoffBanner}
        </div>
      )}
      <FileDropzone
        accept={tool.accept}
        multiple={tool.multiple}
        files={files}
        onFilesChange={setFiles}
        onLoadSample={handleLoadSample}
        sampleButtonLabel={
          tool.slug === 'signature-resizer'
            ? 'Load Sample Signature'
            : tool.slug === 'svg-to-png'
              ? 'Load Sample SVG'
              : 'Load Sample Image'
        }
        loadingSample={loadingSample}
      />

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {files.length > 0 && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-5 space-y-5">
          {/* Options by tool */}
          {(tool.slug === 'compress-image' ||
            tool.slug === 'compress-image-to-20kb' ||
            tool.slug === 'compress-photo-to-50kb' ||
            tool.slug in IMAGE_PAIR_TARGET) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="img-format" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Output Format
                </label>
                <select
                  id="img-format"
                  value={outFormat}
                  onChange={(e) =>
                    setOutFormat(e.target.value as 'image/jpeg' | 'image/webp' | 'image/png')
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="image/jpeg">JPG (.jpg) — Exam &amp; Universal</option>
                  <option value="image/webp">WebP (.webp) — Smallest Web Size</option>
                  <option value="image/png">PNG (.png) — Lossless / Transparency</option>
                </select>
              </div>

              {!(tool.slug in IMAGE_PAIR_TARGET) && (
                <div>
                  <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 mb-1.5">
                    <input
                      type="checkbox"
                      checked={useTargetKb}
                      onChange={(e) => setUseTargetKb(e.target.checked)}
                      className="rounded border-zinc-300"
                    />
                    Exact Target Size (KB)
                  </label>
                  {useTargetKb ? (
                    <input
                      type="number"
                      aria-label="Target file size in kilobytes"
                      min={5}
                      max={2000}
                      value={targetKb}
                      onChange={(e) => setTargetKb(Number(e.target.value) || 20)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  ) : (
                    <div className="pt-1">
                      <input
                        type="range"
                        aria-label="Compression quality"
                        min={15}
                        max={98}
                        value={quality}
                        onChange={(e) => setQuality(Number(e.target.value))}
                        className="w-full accent-red-600"
                      />
                      <span className="text-xs font-mono tabular-nums text-zinc-600">
                        Quality: {quality}%
                      </span>
                    </div>
                  )}
                </div>
              )}

              {tool.slug in IMAGE_PAIR_TARGET && outFormat !== 'image/png' && (
                <div>
                  <label htmlFor="conv-q" className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Output Quality ({quality}%)
                  </label>
                  <input
                    id="conv-q"
                    type="range"
                    min={40}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-full accent-red-600"
                  />
                </div>
              )}

              <div>
                <label htmlFor="img-maxw" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Max Width px (0 = Keep Original)
                </label>
                <input
                  id="img-maxw"
                  type="number"
                  min={0}
                  max={6000}
                  value={maxWidth}
                  onChange={(e) => setMaxWidth(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          )}

          {tool.slug === 'passport-photo-maker' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pp-preset" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Official Standard Size
                </label>
                <select
                  id="pp-preset"
                  value={passportPresetId}
                  onChange={(e) => setPassportPresetId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  {PASSPORT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pp-sheet" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Printable Sheet Paper
                </label>
                <select
                  id="pp-sheet"
                  value={passportSheet}
                  onChange={(e) => setPassportSheet(e.target.value as '4x6' | 'A4')}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="4x6">4 × 6 inch Studio Sheet (8 copies)</option>
                  <option value="A4">A4 Full Print Sheet (30+ copies)</option>
                </select>
              </div>
              <div>
                <label htmlFor="pp-zoom" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Framing Zoom ({Math.round(passportZoom * 100)}%)
                </label>
                <input
                  id="pp-zoom"
                  type="range"
                  min={1}
                  max={1.8}
                  step={0.05}
                  value={passportZoom}
                  onChange={(e) => setPassportZoom(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
              <div>
                <label htmlFor="pp-offset" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Vertical Head Position ({passportOffsetY}%)
                </label>
                <input
                  id="pp-offset"
                  type="range"
                  min={-25}
                  max={25}
                  value={passportOffsetY}
                  onChange={(e) => setPassportOffsetY(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
              <div>
                <label htmlFor="pp-bg" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Matte Background
                </label>
                <input
                  id="pp-bg"
                  type="color"
                  value={passportBg}
                  onChange={(e) => setPassportBg(e.target.value)}
                  className="h-9 w-20 rounded border border-zinc-300 bg-white p-0.5"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={passportBorder}
                    onChange={(e) => setPassportBorder(e.target.checked)}
                    className="rounded border-zinc-300"
                  />
                  Add thin cut border
                </label>
              </div>
            </div>
          )}

          {tool.slug === 'signature-resizer' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'ssc', label: 'SSC / RRB (140×60 · ≤20 KB)' },
                  { id: 'ibps', label: 'IBPS / Banking (200×80 · ≤20 KB)' },
                  { id: 'gate', label: 'GATE / IIT (560×160 · ≤100 KB)' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applySigPreset(p.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      sigPreset === p.id
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label htmlFor="sig-w" className="block text-xs font-medium text-zinc-700 mb-1">
                    Width (px)
                  </label>
                  <input
                    id="sig-w"
                    type="number"
                    min={60}
                    max={1200}
                    value={sigW}
                    onChange={(e) => setSigW(Number(e.target.value) || 140)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="sig-h" className="block text-xs font-medium text-zinc-700 mb-1">
                    Height (px)
                  </label>
                  <input
                    id="sig-h"
                    type="number"
                    min={30}
                    max={800}
                    value={sigH}
                    onChange={(e) => setSigH(Number(e.target.value) || 60)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="sig-kb" className="block text-xs font-medium text-zinc-700 mb-1">
                    Max KB Limit
                  </label>
                  <input
                    id="sig-kb"
                    type="number"
                    min={5}
                    max={300}
                    value={sigTargetKb}
                    onChange={(e) => setSigTargetKb(Number(e.target.value) || 20)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="flex flex-col justify-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800">
                    <input
                      type="checkbox"
                      checked={sigCleanWhite}
                      onChange={(e) => setSigCleanWhite(e.target.checked)}
                    />
                    Clean white paper
                  </label>
                </div>
              </div>
              {sigCleanWhite && (
                <div>
                  <label htmlFor="sig-ink" className="block text-xs font-medium text-zinc-700 mb-1">
                    Ink Contrast Strength ({Math.round(sigInkBoost * 100)}%)
                  </label>
                  <input
                    id="sig-ink"
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={sigInkBoost}
                    onChange={(e) => setSigInkBoost(Number(e.target.value))}
                    className="w-full max-w-xs accent-red-600"
                  />
                </div>
              )}
            </div>
          )}

          {tool.slug === 'remove-background' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="bg-tol" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Color Tolerance ({bgTolerance})
                </label>
                <input
                  id="bg-tol"
                  type="range"
                  min={5}
                  max={75}
                  value={bgTolerance}
                  onChange={(e) => setBgTolerance(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
              <div>
                <label htmlFor="bg-repl" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Replacement Backdrop
                </label>
                <select
                  id="bg-repl"
                  value={bgReplace}
                  onChange={(e) =>
                    setBgReplace(e.target.value as 'transparent' | '#FFFFFF' | '#DBEAFE')
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="transparent">Transparent PNG</option>
                  <option value="#FFFFFF">Pure White (Passport Ready)</option>
                  <option value="#DBEAFE">Light Studio Blue</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={bgEdgeOnly}
                    onChange={(e) => setBgEdgeOnly(e.target.checked)}
                  />
                  Edge-connected flood fill (protects interior)
                </label>
              </div>
            </div>
          )}

          {tool.slug === 'svg-to-png' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="svg-scale" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Vector Render Scale
                </label>
                <select
                  id="svg-scale"
                  value={svgScale}
                  onChange={(e) => setSvgScale(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={1}>1× Original SVG Dimensions</option>
                  <option value={2}>2× Retina Crisp (Recommended)</option>
                  <option value={3}>3× High-DPI Print</option>
                  <option value={4}>4× Ultra Sharp</option>
                </select>
              </div>
              <div>
                <label htmlFor="svg-bg" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Canvas Background
                </label>
                <select
                  id="svg-bg"
                  value={svgBg}
                  onChange={(e) => setSvgBg(e.target.value as 'transparent' | '#FFFFFF')}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="transparent">Transparent Alpha Channel</option>
                  <option value="#FFFFFF">Pure White Backdrop</option>
                </select>
              </div>
            </div>
          )}

          {tool.slug === 'image-to-ico' && (
            <div>
              <p className="text-xs font-medium text-zinc-700 mb-2">
                Included Favicon Resolutions (multi-layer .ico)
              </p>
              <div className="flex flex-wrap gap-2">
                {[16, 32, 48, 64, 128, 256].map((sz) => {
                  const active = icoSizes.includes(sz);
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() =>
                        setIcoSizes((prev) =>
                          prev.includes(sz)
                            ? prev.length > 1
                              ? prev.filter((x) => x !== sz)
                              : prev
                            : [...prev, sz].sort((a, b) => a - b)
                        )
                      }
                      className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors ${
                        active
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                      }`}
                    >
                      {sz}×{sz}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-2">
            <button
              type="button"
              data-testid="run-tool-btn"
              onClick={handleProcess}
              disabled={processing}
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
