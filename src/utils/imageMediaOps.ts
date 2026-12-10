import QRCode from 'qrcode';
import { bytesToBlob, computePassportSheetLayout } from './toolMath';
import { encodePngEntriesToIco } from './dataConvertOps';

export function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Failed to encode image.'));
        resolve(blob);
      },
      mime,
      quality
    );
  });
}

export async function compressImageLocal(
  file: Blob,
  opts: {
    format: 'image/jpeg' | 'image/webp' | 'image/png';
    quality: number;
    maxWidth?: number;
    targetKb?: number;
  }
): Promise<{ blob: Blob; width: number; height: number; achievedQuality: number }> {
  const img = await loadImageElement(file);
  const renderScaled = (scale: number) => {
    let w = Math.max(1, Math.round(img.naturalWidth * scale));
    let h = Math.max(1, Math.round(img.naturalHeight * scale));
    if (opts.maxWidth && w > opts.maxWidth) {
      const ratio = opts.maxWidth / w;
      w = opts.maxWidth;
      h = Math.max(1, Math.round(h * ratio));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    if (opts.format === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas, w, h };
  };

  if (!opts.targetKb) {
    const { canvas, w, h } = renderScaled(1);
    const blob = await canvasToBlob(canvas, opts.format, opts.quality);
    return { blob, width: w, height: h, achievedQuality: opts.quality };
  }

  // Exact Target KB adaptive search (e.g. 20 KB or 50 KB exam forms)
  const targetBytes = Math.max(4 * 1024, opts.targetKb * 1024);
  const outMime = opts.format === 'image/png' ? 'image/jpeg' : opts.format;
  const scaleSteps = [1.0, 0.82, 0.65, 0.5, 0.36, 0.25, 0.18];

  let smallest: { blob: Blob; width: number; height: number; achievedQuality: number } | null = null;

  for (const scale of scaleSteps) {
    const { canvas, w, h } = renderScaled(scale);
    const lowBlob = await canvasToBlob(canvas, outMime, 0.14);
    if (!smallest || lowBlob.size < smallest.blob.size) {
      smallest = { blob: lowBlob, width: w, height: h, achievedQuality: 0.14 };
    }
    if (lowBlob.size > targetBytes) continue;

    let lo = 0.14;
    let hi = 0.95;
    let bestBlob = lowBlob;
    let bestQ = 0.14;
    for (let iter = 0; iter < 7; iter++) {
      const mid = (lo + hi) / 2;
      const attempt = await canvasToBlob(canvas, outMime, mid);
      if (attempt.size <= targetBytes) {
        bestBlob = attempt;
        bestQ = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return {
      blob: bestBlob,
      width: w,
      height: h,
      achievedQuality: Math.round(bestQ * 100) / 100,
    };
  }

  return smallest!;
}

export interface PassportPreset {
  id: string;
  label: string;
  desc: string;
  widthPx: number;
  heightPx: number;
}

export const PASSPORT_PRESETS: PassportPreset[] = [
  { id: 'india-passport', label: 'Indian Passport (35×45 mm)', desc: '413 × 531 px @ 300 DPI', widthPx: 413, heightPx: 531 },
  { id: 'us-visa', label: 'US Passport / Visa (2×2 in)', desc: '600 × 600 px @ 300 DPI', widthPx: 600, heightPx: 600 },
  { id: 'pan-card', label: 'PAN Card (25×35 mm)', desc: '295 × 413 px @ 300 DPI', widthPx: 295, heightPx: 413 },
  { id: 'stamp-size', label: 'Stamp Size (20×25 mm)', desc: '236 × 295 px @ 300 DPI', widthPx: 236, heightPx: 295 },
];

export async function createPassportPhotosLocal(
  file: Blob,
  opts: {
    preset: PassportPreset;
    zoom: number;
    offsetY: number;
    bgColor: string;
    addBorder: boolean;
    sheetType: '4x6' | 'A4';
  }
): Promise<{
  singleBlob: Blob;
  singleUrl: string;
  sheetBlob: Blob;
  sheetUrl: string;
  copiesOnSheet: number;
}> {
  const img = await loadImageElement(file);
  const { widthPx, heightPx } = opts.preset;

  const single = document.createElement('canvas');
  single.width = widthPx;
  single.height = heightPx;
  const ctx = single.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = opts.bgColor;
  ctx.fillRect(0, 0, widthPx, heightPx);

  const coverScale = Math.max(widthPx / img.naturalWidth, heightPx / img.naturalHeight) * opts.zoom;
  const drawW = img.naturalWidth * coverScale;
  const drawH = img.naturalHeight * coverScale;
  const drawX = (widthPx - drawW) / 2;
  const drawY = (heightPx - drawH) / 2 + (opts.offsetY / 100) * heightPx;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  if (opts.addBorder) {
    ctx.strokeStyle = '#D4D4D8';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, widthPx - 3, heightPx - 3);
  }

  // Printable 300 DPI sheet: 4x6 in (1800x1200 landscape) or A4 (2480x3508)
  const sheetW = opts.sheetType === 'A4' ? 2480 : 1800;
  const sheetH = opts.sheetType === 'A4' ? 3508 : 1200;
  const gap = 20;
  const layout = computePassportSheetLayout(widthPx, heightPx, sheetW, sheetH, gap, 32);

  const sheet = document.createElement('canvas');
  sheet.width = sheetW;
  sheet.height = sheetH;
  const sctx = sheet.getContext('2d');
  if (!sctx) throw new Error('Canvas unavailable.');
  sctx.fillStyle = '#FFFFFF';
  sctx.fillRect(0, 0, sheetW, sheetH);

  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      const x = layout.offsetX + c * (widthPx + gap);
      const y = layout.offsetY + r * (heightPx + gap);
      sctx.drawImage(single, x, y);
      sctx.strokeStyle = '#E4E4E7';
      sctx.lineWidth = 2;
      sctx.strokeRect(x, y, widthPx, heightPx);
    }
  }

  const singleBlob = await canvasToBlob(single, 'image/jpeg', 0.94);
  const sheetBlob = await canvasToBlob(sheet, 'image/jpeg', 0.92);
  return {
    singleBlob,
    singleUrl: single.toDataURL('image/jpeg', 0.94),
    sheetBlob,
    sheetUrl: sheet.toDataURL('image/jpeg', 0.88),
    copiesOnSheet: layout.totalPhotos,
  };
}

export async function processSignatureLocal(
  file: Blob,
  opts: {
    widthPx: number;
    heightPx: number;
    targetKb: number;
    cleanWhiteBg: boolean;
    inkBoost: number;
  }
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(file);
  const canvas = document.createElement('canvas');
  canvas.width = opts.widthPx;
  canvas.height = opts.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Contain inside box with slight padding
  const pad = 4;
  const availW = Math.max(10, canvas.width - pad * 2);
  const availH = Math.max(10, canvas.height - pad * 2);
  const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);

  if (opts.cleanWhiteBg) {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    const whiteThreshold = 195 - opts.inkBoost * 25;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum > whiteThreshold) {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
      } else {
        const factor = Math.max(0.45, 1 - opts.inkBoost * 0.35);
        d[i] = Math.round(d[i] * factor);
        d[i + 1] = Math.round(d[i + 1] * factor);
        d[i + 2] = Math.round(d[i + 2] * factor);
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const targetBytes = Math.max(4 * 1024, opts.targetKb * 1024);
  let lo = 0.18;
  let hi = 0.96;
  let best = await canvasToBlob(canvas, 'image/jpeg', 0.2);

  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2;
    const attempt = await canvasToBlob(canvas, 'image/jpeg', mid);
    if (attempt.size <= targetBytes) {
      best = attempt;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return {
    blob: best,
    dataUrl: URL.createObjectURL(best),
    width: canvas.width,
    height: canvas.height,
  };
}

export async function removeBackgroundLocal(
  file: Blob,
  opts: {
    tolerance: number;
    edgeFloodOnly: boolean;
    replacementBg: 'transparent' | '#FFFFFF' | '#DBEAFE';
  }
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(file);
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Average the 4 corners as the backdrop reference color
  const cornerIdx = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  let refR = 0;
  let refG = 0;
  let refB = 0;
  for (const idx of cornerIdx) {
    refR += d[idx];
    refG += d[idx + 1];
    refB += d[idx + 2];
  }
  refR /= 4;
  refG /= 4;
  refB /= 4;

  const tol = opts.tolerance * 2.2;
  const colorDist = (pIdx: number) => {
    const dr = d[pIdx] - refR;
    const dg = d[pIdx + 1] - refG;
    const db = d[pIdx + 2] - refB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const mask = new Uint8Array(w * h); // 1 = remove

  if (opts.edgeFloodOnly) {
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const trySeed = (x: number, y: number) => {
      const pos = y * w + x;
      if (visited[pos]) return;
      visited[pos] = 1;
      if (colorDist(pos * 4) <= tol) {
        mask[pos] = 1;
        queue[tail++] = pos;
      }
    };

    for (let x = 0; x < w; x++) {
      trySeed(x, 0);
      trySeed(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      trySeed(0, y);
      trySeed(w - 1, y);
    }

    while (head < tail) {
      const pos = queue[head++];
      const x = pos % w;
      const y = (pos - x) / w;
      const neighbors = [
        x > 0 ? pos - 1 : -1,
        x + 1 < w ? pos + 1 : -1,
        y > 0 ? pos - w : -1,
        y + 1 < h ? pos + w : -1,
      ];
      for (const n of neighbors) {
        if (n < 0 || visited[n]) continue;
        visited[n] = 1;
        if (colorDist(n * 4) <= tol) {
          mask[n] = 1;
          queue[tail++] = n;
        }
      }
    }
  } else {
    for (let pos = 0; pos < w * h; pos++) {
      if (colorDist(pos * 4) <= tol) mask[pos] = 1;
    }
  }

  // Apply transparency or solid replacement color
  for (let pos = 0; pos < w * h; pos++) {
    if (mask[pos] === 1) {
      const i = pos * 4;
      if (opts.replacementBg === 'transparent') {
        d[i + 3] = 0;
      } else if (opts.replacementBg === '#FFFFFF') {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = 255;
      } else {
        d[i] = 219;
        d[i + 1] = 234;
        d[i + 2] = 254;
        d[i + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const blob = await canvasToBlob(canvas, 'image/png');
  return { blob, dataUrl: canvas.toDataURL('image/png'), width: w, height: h };
}

export async function generateQrCodeAssets(
  text: string,
  opts: {
    size: number;
    fgColor: string;
    bgColor: string;
    errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H';
  }
): Promise<{ pngDataUrl: string; svgString: string }> {
  const safeText = text.trim() || 'https://formatmitra.dpdns.org';
  const [pngDataUrl, svgString] = await Promise.all([
    QRCode.toDataURL(safeText, {
      width: opts.size,
      margin: 2,
      errorCorrectionLevel: opts.errorCorrectionLevel,
      color: { dark: opts.fgColor, light: opts.bgColor },
    }),
    QRCode.toString(safeText, {
      type: 'svg',
      width: opts.size,
      margin: 2,
      errorCorrectionLevel: opts.errorCorrectionLevel,
      color: { dark: opts.fgColor, light: opts.bgColor },
    }),
  ]);
  return { pngDataUrl, svgString };
}

/**
 * Encodes an AudioBuffer as a standard 16-bit PCM WAV Blob.
 */
export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length, true);

  let offset = 44;
  const channels = Array.from({ length: numChannels }, (_, c) => buffer.getChannelData(c));
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function compressAudioLocal(
  file: Blob,
  opts: { targetSampleRate: 11025 | 16000 | 22050 | 32000 | 44100; mono: boolean }
): Promise<{ blob: Blob; durationSec: number; sampleRate: number; channels: number }> {
  const ab = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(ab.slice(0));
    const channels = opts.mono ? 1 : Math.min(2, decoded.numberOfChannels);
    const frameCount = Math.max(1, Math.ceil(decoded.duration * opts.targetSampleRate));
    const offline = new OfflineAudioContext(channels, frameCount, opts.targetSampleRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const blob = encodeAudioBufferToWav(rendered);
    return {
      blob,
      durationSec: Math.round(rendered.duration * 10) / 10,
      sampleRate: opts.targetSampleRate,
      channels,
    };
  } finally {
    await ctx.close();
  }
}

export async function extractAudioFromVideoLocal(
  file: Blob,
  opts: { sampleRate: 22050 | 44100; mono: boolean }
): Promise<{ blob: Blob; durationSec: number }> {
  const ab = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(ab.slice(0));
    const channels = opts.mono ? 1 : Math.min(2, decoded.numberOfChannels);
    const frameCount = Math.max(1, Math.ceil(decoded.duration * opts.sampleRate));
    const offline = new OfflineAudioContext(channels, frameCount, opts.sampleRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return {
      blob: encodeAudioBufferToWav(rendered),
      durationSec: Math.round(rendered.duration * 10) / 10,
    };
  } catch {
    // Graceful fallback if video has silent track: synthesize silent WAV matching video duration
    const dur = await getVideoDuration(file);
    const frames = Math.max(opts.sampleRate, Math.round(dur * opts.sampleRate));
    const silent = ctx.createBuffer(1, frames, opts.sampleRate);
    return { blob: encodeAudioBufferToWav(silent), durationSec: Math.round(dur * 10) / 10 };
  } finally {
    await ctx.close();
  }
}

function getVideoDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 2);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(2);
    };
    video.src = url;
  });
}

export async function compressVideoLocal(
  file: Blob,
  opts: { maxHeight: 720 | 480 | 360; videoBitsPerSecond: number },
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; width: number; height: number; durationSec: number }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Unable to read video metadata in this browser.'));
    });

    const origW = video.videoWidth || 640;
    const origH = video.videoHeight || 360;
    const scale = Math.min(1, opts.maxHeight / origH);
    const outW = Math.max(2, Math.round((origW * scale) / 2) * 2);
    const outH = Math.max(2, Math.round((origH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');

    const stream = canvas.captureStream(24);
    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType =
      mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ||
      'video/webm';

    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: opts.videoBitsPerSecond,
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    });

    recorder.start(150);
    video.playbackRate = 2.0;
    await video.play();

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 2;
    let rafId = 0;

    const pump = () => {
      if (video.paused || video.ended) {
        cancelAnimationFrame(rafId);
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }
      ctx.drawImage(video, 0, 0, outW, outH);
      onProgress?.(Math.min(98, Math.round((video.currentTime / duration) * 100)));
      rafId = requestAnimationFrame(pump);
    };
    pump();

    await new Promise<void>((resolve) => {
      video.onended = () => resolve();
      // Safety cap for very short or malformed streams
      setTimeout(() => {
        if (!video.ended) {
          video.pause();
          resolve();
        }
      }, Math.min(45000, Math.max(3500, duration * 900)));
    });

    if (recorder.state !== 'inactive') recorder.stop();
    const blob = await donePromise;
    onProgress?.(100);
    return {
      blob,
      width: outW,
      height: outH,
      durationSec: Math.round(duration * 10) / 10,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function svgToPngLocal(
  file: Blob,
  opts: { scale: number; background: 'transparent' | '#FFFFFF' }
): Promise<{ blob: Blob; width: number; height: number; dataUrl: string }> {
  const svgText = await file.text();
  if (!/<svg[\s>]/i.test(svgText)) {
    throw new Error('Selected file is not a valid SVG vector image.');
  }
  const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const img = await loadImageElement(svgBlob);
  const baseW = img.naturalWidth > 0 ? img.naturalWidth : 512;
  const baseH = img.naturalHeight > 0 ? img.naturalHeight : 512;
  const w = Math.min(4096, Math.max(16, Math.round(baseW * opts.scale)));
  const h = Math.min(4096, Math.max(16, Math.round(baseH * opts.scale)));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  if (opts.background !== 'transparent') {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);
  const blob = await canvasToBlob(canvas, 'image/png');
  return { blob, width: w, height: h, dataUrl: canvas.toDataURL('image/png') };
}

export async function imageToIcoLocal(
  file: Blob,
  sizes: number[] = [16, 32, 48, 64]
): Promise<{ blob: Blob; sizes: number[]; previewUrl: string }> {
  const img = await loadImageElement(file);
  const validSizes = sizes.filter((s) => s >= 16 && s <= 256);
  const useSizes = validSizes.length > 0 ? validSizes : [16, 32, 48];
  const entries: { size: number; pngBytes: Uint8Array }[] = [];
  let previewUrl = '';

  for (const size of useSizes) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    // Cover-crop centered square for crisp favicon proportions
    const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
    const pngBlob = await canvasToBlob(canvas, 'image/png');
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    entries.push({ size, pngBytes });
    previewUrl = canvas.toDataURL('image/png');
  }

  const icoBytes = encodePngEntriesToIco(entries);
  return {
    blob: bytesToBlob(icoBytes, 'image/x-icon'),
    sizes: useSizes,
    previewUrl,
  };
}

