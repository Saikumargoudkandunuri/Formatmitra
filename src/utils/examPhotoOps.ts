import { loadImageElement } from './imageMediaOps';

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image encoding failed.'))),
      mime,
      quality
    );
  });
}

async function encodeCanvasUnderKb(
  canvas: HTMLCanvasElement,
  targetKb?: number
): Promise<{ blob: Blob; achievedQuality: number }> {
  if (!targetKb || targetKb <= 0) {
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.93);
    return { blob, achievedQuality: 0.93 };
  }

  const targetBytes = Math.max(5 * 1024, targetKb * 1024);
  const full = await canvasToBlob(canvas, 'image/jpeg', 0.94);
  if (full.size <= targetBytes) {
    return { blob: full, achievedQuality: 0.94 };
  }

  let lo = 0.16;
  let hi = 0.94;
  let best = await canvasToBlob(canvas, 'image/jpeg', lo);
  let bestQ = lo;

  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    const attempt = await canvasToBlob(canvas, 'image/jpeg', mid);
    if (attempt.size <= targetBytes) {
      best = attempt;
      bestQ = mid;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return { blob: best, achievedQuality: Math.round(bestQ * 100) / 100 };
}

export interface NameDatePhotoOptions {
  candidateName: string;
  dateText: string;
  uppercaseName: boolean;
  includeDopPrefix: boolean;
  preset: 'ssc' | 'upsc' | 'neet' | 'original';
  targetKb: number;
  addBorder: boolean;
}

/**
 * Draws an official Indian exam photo with a solid white bottom strip containing
 * crisp centered bold black Candidate Name and Date of Photo (DOP).
 */
export async function renderNameDatePhotoCanvas(
  file: Blob,
  opts: NameDatePhotoOptions
): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(file);

  // Standard target pixel dimensions for exam portals
  let width = img.naturalWidth;
  let height = img.naturalHeight;
  if (opts.preset === 'ssc') {
    width = 413; // 3.5 cm @ 300 DPI
    height = 531; // 4.5 cm @ 300 DPI
  } else if (opts.preset === 'upsc') {
    width = 550;
    height = 550;
  } else if (opts.preset === 'neet') {
    width = 420;
    height = 540;
  } else {
    const maxDim = 900;
    const sc = Math.min(1, maxDim / Math.max(width, height));
    width = Math.max(240, Math.round(width * sc));
    height = Math.max(280, Math.round(height * sc));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const stripH = Math.round(height * 0.21);
  const photoH = height - stripH;

  // Cover-crop portrait into top photo area (slightly biased upward so head stays centered)
  const scale = Math.max(width / img.naturalWidth, photoH / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const dx = (width - dw) / 2;
  const dy = (photoH - dh) * 0.28;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, photoH);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();

  // Official solid white band at bottom
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, photoH, width, stripH);

  // Subtle hairline separator between photo and white strip
  ctx.fillStyle = '#E4E4E7';
  ctx.fillRect(0, photoH, width, 1);

  const cleanName = (opts.candidateName.trim() || 'CANDIDATE NAME');
  const displayName = opts.uppercaseName ? cleanName.toUpperCase() : cleanName;
  const rawDate = opts.dateText.trim();
  const displayDate = rawDate
    ? opts.includeDopPrefix
      ? `DOP: ${rawDate}`
      : rawDate
    : '';

  const padX = Math.round(width * 0.05);
  const maxTextW = width - padX * 2;
  ctx.fillStyle = '#09090B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const fitFontSize = (text: string, initialPx: number, weight: '700' | '600') => {
    let px = initialPx;
    while (px > 10) {
      ctx.font = `${weight} ${px}px "DM Sans", Arial, Helvetica, sans-serif`;
      if (ctx.measureText(text).width <= maxTextW) break;
      px -= 1;
    }
    return px;
  };

  if (displayDate) {
    const namePx = fitFontSize(displayName, Math.round(stripH * 0.34), '700');
    ctx.font = `700 ${namePx}px "DM Sans", Arial, Helvetica, sans-serif`;
    ctx.fillText(displayName, width / 2, photoH + stripH * 0.34);

    const datePx = fitFontSize(displayDate, Math.round(stripH * 0.28), '600');
    ctx.font = `600 ${datePx}px "JetBrains Mono", Arial, Helvetica, sans-serif`;
    ctx.fillText(displayDate, width / 2, photoH + stripH * 0.72);
  } else {
    const namePx = fitFontSize(displayName, Math.round(stripH * 0.4), '700');
    ctx.font = `700 ${namePx}px "DM Sans", Arial, Helvetica, sans-serif`;
    ctx.fillText(displayName, width / 2, photoH + stripH * 0.52);
  }

  if (opts.addBorder) {
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = Math.max(2, Math.round(width * 0.005));
    ctx.strokeRect(
      ctx.lineWidth / 2,
      ctx.lineWidth / 2,
      width - ctx.lineWidth,
      height - ctx.lineWidth
    );
  }

  return canvas;
}

export async function stampNameAndDateOnPhotoLocal(
  file: Blob,
  opts: NameDatePhotoOptions
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number; achievedQuality: number }> {
  const canvas = await renderNameDatePhotoCanvas(file, opts);
  const { blob, achievedQuality } = await encodeCanvasUnderKb(canvas, opts.targetKb);
  return {
    blob,
    dataUrl: URL.createObjectURL(blob),
    width: canvas.width,
    height: canvas.height,
    achievedQuality,
  };
}

export interface PhotoSignatureJoinOptions {
  layout: 'stacked' | 'side-by-side';
  cleanWhiteSignature: boolean;
  addBorder: boolean;
  targetKb: number;
}

/**
 * Joins a candidate portrait photo and handwritten signature into one clean composite canvas.
 */
export async function renderPhotoSignatureJoinCanvas(
  photoFile: Blob,
  sigFile: Blob,
  opts: PhotoSignatureJoinOptions
): Promise<HTMLCanvasElement> {
  const [photo, sig] = await Promise.all([loadImageElement(photoFile), loadImageElement(sigFile)]);

  // Prepare cleaned signature canvas first
  const sigW = opts.layout === 'stacked' ? 400 : 320;
  const sigH = opts.layout === 'stacked' ? 140 : 140;
  const sigCanvas = document.createElement('canvas');
  sigCanvas.width = sigW;
  sigCanvas.height = sigH;
  const sctx = sigCanvas.getContext('2d')!;
  sctx.fillStyle = '#FFFFFF';
  sctx.fillRect(0, 0, sigW, sigH);

  const sScale = Math.min((sigW - 16) / sig.naturalWidth, (sigH - 16) / sig.naturalHeight);
  const sdw = sig.naturalWidth * sScale;
  const sdh = sig.naturalHeight * sScale;
  sctx.drawImage(sig, (sigW - sdw) / 2, (sigH - sdh) / 2, sdw, sdh);

  if (opts.cleanWhiteSignature) {
    const imgData = sctx.getImageData(0, 0, sigW, sigH);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum > 185) {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
      } else {
        d[i] = Math.round(d[i] * 0.68);
        d[i + 1] = Math.round(d[i + 1] * 0.68);
        d[i + 2] = Math.round(d[i + 2] * 0.68);
      }
    }
    sctx.putImageData(imgData, 0, 0);
  }

  const pad = 16;
  const gap = 14;
  const photoW = 400;
  const photoH = 500;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  if (opts.layout === 'stacked') {
    canvas.width = photoW + pad * 2;
    canvas.height = photoH + sigH + pad * 2 + gap;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw cover-cropped photo
    const pScale = Math.max(photoW / photo.naturalWidth, photoH / photo.naturalHeight);
    const pdw = photo.naturalWidth * pScale;
    const pdh = photo.naturalHeight * pScale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, photoW, photoH);
    ctx.clip();
    ctx.drawImage(photo, pad + (photoW - pdw) / 2, pad + (photoH - pdh) * 0.28, pdw, pdh);
    ctx.restore();

    // Draw signature centered underneath
    const sigY = pad + photoH + gap;
    ctx.drawImage(sigCanvas, pad, sigY, photoW, sigH);

    if (opts.addBorder) {
      ctx.strokeStyle = '#D4D4D8';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, photoW, photoH);
      ctx.strokeRect(pad, sigY, photoW, sigH);
    }
  } else {
    // Side-by-side: Photo Left + Signature Box Right
    const sidePhotoW = 360;
    const sidePhotoH = 440;
    const sideSigW = 320;
    canvas.width = sidePhotoW + sideSigW + pad * 2 + gap;
    canvas.height = sidePhotoH + pad * 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pScale = Math.max(sidePhotoW / photo.naturalWidth, sidePhotoH / photo.naturalHeight);
    const pdw = photo.naturalWidth * pScale;
    const pdh = photo.naturalHeight * pScale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, sidePhotoW, sidePhotoH);
    ctx.clip();
    ctx.drawImage(
      photo,
      pad + (sidePhotoW - pdw) / 2,
      pad + (sidePhotoH - pdh) * 0.28,
      pdw,
      pdh
    );
    ctx.restore();

    const rightX = pad + sidePhotoW + gap;
    const sigDrawY = pad + Math.round((sidePhotoH - sigH) / 2);
    ctx.drawImage(sigCanvas, rightX, sigDrawY, sideSigW, sigH);

    if (opts.addBorder) {
      ctx.strokeStyle = '#D4D4D8';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, sidePhotoW, sidePhotoH);
      ctx.strokeRect(rightX, pad, sideSigW, sidePhotoH);
    }
  }

  return canvas;
}

export async function joinPhotoAndSignatureLocal(
  photoFile: Blob,
  sigFile: Blob,
  opts: PhotoSignatureJoinOptions
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number; achievedQuality: number }> {
  const canvas = await renderPhotoSignatureJoinCanvas(photoFile, sigFile, opts);
  const { blob, achievedQuality } = await encodeCanvasUnderKb(canvas, opts.targetKb);
  return {
    blob,
    dataUrl: URL.createObjectURL(blob),
    width: canvas.width,
    height: canvas.height,
    achievedQuality,
  };
}
