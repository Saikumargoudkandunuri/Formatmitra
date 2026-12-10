import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from 'docx';
import * as XLSX from 'xlsx';
import { encodeAudioBufferToWav } from './imageMediaOps';
import { bytesToBlob } from './toolMath';

export async function createSamplePdfFile(variant: 'primary' | 'secondary' | 'form' = 'primary'): Promise<File> {
  const doc = await PDFDocument.create();
  doc.setTitle(variant === 'secondary' ? 'FormatMitra Revised Agreement' : 'FormatMitra Annual Report 2026');
  doc.setAuthor('FormatMitra Editorial Desk');
  doc.setSubject('Browser-local document sample');
  doc.setKeywords(['FormatMitra', 'PDF', 'Local Processing']);

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  if (variant === 'form') {
    const page = doc.addPage([595.28, 841.89]);
    const form = doc.getForm();

    page.drawText('FormatMitra Application Form', {
      x: 54,
      y: 775,
      size: 20,
      font: bold,
      color: rgb(0.06, 0.06, 0.09),
    });
    page.drawText('Fill the interactive fields below and export locally.', {
      x: 54,
      y: 750,
      size: 11,
      font,
      color: rgb(0.35, 0.35, 0.4),
    });

    const addLabeledInput = (label: string, name: string, y: number, defaultVal: string) => {
      page.drawText(label, { x: 54, y: y + 26, size: 10.5, font: bold, color: rgb(0.12, 0.12, 0.16) });
      const field = form.createTextField(name);
      field.setText(defaultVal);
      field.addToPage(page, { x: 54, y, width: 420, height: 22 });
    };

    addLabeledInput('Full Name', 'Full_Name', 670, 'Aarav Sharma');
    addLabeledInput('Email Address', 'Email_Address', 610, 'aarav.sharma@example.com');
    addLabeledInput('Examination Roll Number', 'Roll_Number', 550, 'SSC-2026-48109');
    addLabeledInput('City & State', 'City_State', 490, 'Hyderabad, Telangana');

    page.drawText('Declaration Confirmed', { x: 80, y: 442, size: 11, font: bold });
    const cb = form.createCheckBox('Declaration_Confirmed');
    cb.check();
    cb.addToPage(page, { x: 54, y: 438, width: 18, height: 18 });

    const bytes = await doc.save();
    return new File([bytesToBlob(bytes, 'application/pdf')], 'sample-fillable-form.pdf', {
      type: 'application/pdf',
    });
  }

  const pageContents =
    variant === 'secondary'
      ? [
          {
            title: 'FormatMitra Service Agreement (Revised)',
            subtitle: 'Section 1: Local Processing Architecture',
            body: [
              'All PDF, image, audio, and video operations execute locally inside the user browser.',
              'Zero files are transmitted to remote servers during conversion or compression.',
              'Updated SLA clause: Dedicated SEO URLs now support 52 independent free tools.',
              'Contact desk: support@formatmitra.dpdns.org for institutional inquiries.',
            ],
          },
          {
            title: 'Section 2: Exam Specification Table',
            subtitle: 'Updated 2026 Portal Limits',
            body: [
              'SSC Photo Limit    20 KB to 50 KB    35x45 mm JPG',
              'SSC Signature      10 KB to 20 KB    140x60 px JPG',
              'Certificate PDF    Under 100 KB      A4 Grayscale PDF',
              'Transcript PDF     Under 200 KB      A4 Standard PDF',
            ],
          },
        ]
      : [
          {
            title: 'FormatMitra Service Agreement (Original)',
            subtitle: 'Section 1: Local Processing Architecture',
            body: [
              'All PDF, image, audio, and video operations execute locally inside the user browser.',
              'Zero files are transmitted to remote servers during conversion or compression.',
              'Standard clause: Single workspace supported five initial free tools.',
              'Contact desk: support@formatmitra.dpdns.org for institutional inquiries.',
            ],
          },
          {
            title: 'Section 2: Exam Specification Table',
            subtitle: 'Standard 2026 Portal Limits',
            body: [
              'SSC Photo Limit    20 KB to 50 KB    35x45 mm JPG',
              'SSC Signature      10 KB to 20 KB    140x60 px JPG',
              'Certificate PDF    Under 100 KB      A4 PDF',
              'Admission Pack     Under 200 KB      A4 PDF',
            ],
          },
          {
            title: 'Section 3: Privacy & Verification Checklist',
            subtitle: 'Browser-Only Security Guarantees',
            body: [
              '1. No account registration or credit card required for any utility.',
              '2. Temporary object URLs are cleared automatically on tab close.',
              '3. Works smoothly across Chrome, Edge, Safari, and Firefox on mobile.',
              '4. Export outputs directly to Word, Excel, PowerPoint, PNG, JPG, or ZIP.',
            ],
          },
        ];

  pageContents.forEach((pData, idx) => {
    const page = doc.addPage([595.28, 841.89]);
    // Header accent stripe
    page.drawRectangle({ x: 54, y: 780, width: 487, height: 3, color: rgb(0.86, 0.15, 0.15) });
    page.drawText(pData.title, {
      x: 54,
      y: 745,
      size: 19,
      font: bold,
      color: rgb(0.06, 0.06, 0.08),
    });
    page.drawText(pData.subtitle, {
      x: 54,
      y: 720,
      size: 13,
      font: bold,
      color: rgb(0.28, 0.28, 0.34),
    });

    let y = 682;
    for (const line of pData.body) {
      page.drawText(line, { x: 54, y, size: 11, font, color: rgb(0.14, 0.14, 0.18) });
      y -= 24;
    }

    // Subtle decorative graphic block so compression & rendering demos have visual weight
    page.drawRectangle({
      x: 54,
      y: 470,
      width: 487,
      height: 110,
      color: rgb(0.96, 0.96, 0.97),
      borderColor: rgb(0.85, 0.85, 0.88),
      borderWidth: 1,
    });
    page.drawText(`Page ${idx + 1} Summary Card — FormatMitra Sample Document`, {
      x: 72,
      y: 545,
      size: 12,
      font: bold,
      color: rgb(0.1, 0.1, 0.14),
    });
    page.drawText(
      'Generated deterministically in browser memory for instant local testing.',
      { x: 72, y: 520, size: 10.5, font, color: rgb(0.35, 0.35, 0.42) }
    );
  });

  const bytes = await doc.save();
  const filename =
    variant === 'secondary' ? 'sample-document-v2.pdf' : 'sample-document-3pages.pdf';
  return new File([bytesToBlob(bytes, 'application/pdf')], filename, { type: 'application/pdf' });
}

export async function createSampleDocxFile(): Promise<File> {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: 'FormatMitra Sample Word Document', bold: true })],
          }),
          new Paragraph({
            children: [
              new TextRun(
                'This sample .docx file was generated locally inside your browser so you can test Word to PDF conversion immediately with zero uploads.'
              ),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun({ text: 'Key Privacy Benefits', bold: true })],
          }),
          new Paragraph({
            children: [
              new TextRun(
                'Every paragraph, heading, and bullet list is converted directly in RAM using Mammoth and PDF-lib.'
              ),
            ],
          }),
        ],
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  return new File([blob], 'sample-report.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

export async function createSampleExcelFile(): Promise<File> {
  const wb = XLSX.utils.book_new();
  const rows = [
    ['Exam Portal', 'Photo Limit', 'Signature Limit', 'PDF Limit', 'Format'],
    ['SSC CGL / CHSL', '20 - 50 KB', '10 - 20 KB', '100 KB', 'JPG / PDF'],
    ['UPSC CSE', '20 - 300 KB', '20 - 300 KB', '300 KB', 'JPG / PDF'],
    ['IBPS PO / Clerk', '20 - 50 KB', '10 - 20 KB', '200 KB', 'JPG / PDF'],
    ['PAN Card NSDL', 'Under 50 KB', 'Under 50 KB', '300 KB', 'JPG / PDF'],
    ['GATE / IIT', '20 - 200 KB', '10 - 150 KB', '200 KB', 'JPG / PDF'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Exam Limits');
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new File([buf], 'sample-exam-specs.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export async function createSampleImageFile(kind: 'photo' | 'signature' = 'photo'): Promise<File> {
  const canvas = document.createElement('canvas');
  if (kind === 'signature') {
    canvas.width = 640;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;
    // Slightly dim paper background to demonstrate background whitening
    ctx.fillStyle = '#E5E7EB';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(85, 160);
    ctx.bezierCurveTo(130, 55, 175, 55, 195, 155);
    ctx.bezierCurveTo(210, 120, 250, 90, 290, 145);
    ctx.bezierCurveTo(325, 100, 365, 95, 405, 145);
    ctx.bezierCurveTo(445, 120, 500, 110, 555, 130);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(110, 180);
    ctx.quadraticCurveTo(320, 165, 530, 178);
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    canvas.width = 900;
    canvas.height = 1100;
    const ctx = canvas.getContext('2d')!;
    // Clean studio backdrop for portrait + background remover demo
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Subtle geometric studio portrait illustration
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.ellipse(450, 960, 290, 260, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // Collar
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(390, 720);
    ctx.lineTo(450, 825);
    ctx.lineTo(510, 720);
    ctx.closePath();
    ctx.fill();
    // Neck & head
    ctx.fillStyle = '#D9A78B';
    ctx.fillRect(405, 620, 90, 115);
    ctx.beginPath();
    ctx.ellipse(450, 455, 155, 195, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hair
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.ellipse(450, 340, 162, 115, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // Eyes & calm smile
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.arc(395, 450, 11, 0, Math.PI * 2);
    ctx.arc(505, 450, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7C2D12';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(450, 515, 42, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(
          new File([blob!], kind === 'signature' ? 'sample-signature.jpg' : 'sample-portrait.jpg', {
            type: 'image/jpeg',
          })
        );
      },
      'image/jpeg',
      0.95
    );
  });
}

export async function createSampleAudioFile(): Promise<File> {
  const sampleRate = 44100;
  const duration = 3;
  const length = sampleRate * duration;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const buffer = ctx.createBuffer(2, length, sampleRate);

  const notes = [261.63, 329.63, 392.0, 523.25];
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const noteIdx = Math.min(notes.length - 1, Math.floor(t / 0.75));
      const freq = notes[noteIdx];
      const env = Math.sin(Math.PI * ((t % 0.75) / 0.75));
      data[i] = Math.sin(2 * Math.PI * freq * t) * 0.25 * env;
    }
  }
  const wavBlob = encodeAudioBufferToWav(buffer);
  await ctx.close();
  return new File([wavBlob], 'sample-voice-clip.wav', { type: 'audio/wav' });
}

export async function createSampleVideoFile(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;
  const stream = canvas.captureStream(24);
  const recorder = new MediaRecorder(stream, {
    mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm',
    videoBitsPerSecond: 2_200_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });

  recorder.start(100);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const draw = () => {
      const elapsed = (performance.now() - start) / 1000;
      ctx.fillStyle = '#09090B';
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = '#DC2626';
      const x = 60 + ((elapsed / 1.6) * 440) % 440;
      ctx.fillRect(x, 125, 110, 110);
      ctx.fillStyle = '#FAFAFA';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(`FormatMitra Sample Clip ${elapsed.toFixed(1)}s`, 110, 82);
      if (elapsed >= 1.6) {
        recorder.stop();
        resolve();
      } else {
        requestAnimationFrame(draw);
      }
    };
    draw();
  });

  const blob = await stopped;
  return new File([blob], 'sample-clip-640p.webm', { type: 'video/webm' });
}

export async function createSampleImageByMime(
  mime: 'image/webp' | 'image/png' | 'image/jpeg'
): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 560;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F4F4F5';
  ctx.fillRect(0, 0, 800, 560);
  ctx.fillStyle = '#09090B';
  ctx.fillRect(48, 48, 704, 464);
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(96, 110, 120, 14);
  ctx.fillStyle = '#FAFAFA';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('FormatMitra Converter', 96, 200);
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '24px sans-serif';
  ctx.fillText('100% Browser-Local Sample Asset', 96, 255);
  ctx.fillStyle = '#27272A';
  ctx.fillRect(96, 310, 608, 130);
  ctx.fillStyle = '#E4E4E7';
  ctx.font = '20px monospace';
  ctx.fillText(`Source MIME: ${mime}`, 128, 385);

  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(new File([blob!], `sample-graphic.${ext}`, { type: mime }));
      },
      mime,
      0.92
    );
  });
}

export function createSampleSvgFile(): File {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="64" fill="#09090B" />
  <rect x="72" y="108" width="290" height="36" rx="18" fill="#FAFAFA" />
  <rect x="72" y="196" width="220" height="36" rx="18" fill="#FAFAFA" />
  <rect x="72" y="284" width="160" height="36" rx="18" fill="#FAFAFA" />
  <circle cx="384" cy="364" r="52" fill="#DC2626" />
</svg>`;
  return new File([svg], 'sample-logo.svg', { type: 'image/svg+xml' });
}

export function createSampleCsvFile(): File {
  const csv = [
    'Portal,PhotoSizeKB,SignatureSizeKB,PdfLimitKB,RecommendedFormat',
    'SSC CGL / CHSL,20-50,10-20,100,JPG & PDF',
    'UPSC CSE,20-300,20-300,300,JPG & PDF',
    'IBPS PO / Clerk,20-50,10-20,200,JPG & PDF',
    'PAN Card NSDL,0-50,0-50,300,JPG & PDF',
    'GATE / IIT,20-200,10-150,200,JPG & PDF',
  ].join('\n');
  return new File([csv], 'sample-exam-limits.csv', { type: 'text/csv' });
}

export function createSampleJsonFile(): File {
  const payload = JSON.stringify(
    [
      { tool: 'PDF to Word', from: 'PDF', to: 'DOCX', localProcessing: true, price: 0 },
      { tool: 'WebP to PNG', from: 'WEBP', to: 'PNG', localProcessing: true, price: 0 },
      { tool: 'CSV to Excel', from: 'CSV', to: 'XLSX', localProcessing: true, price: 0 },
      { tool: 'Compress PDF to 100 KB', from: 'PDF', to: 'PDF', localProcessing: true, price: 0 },
    ],
    null,
    2
  );
  return new File([payload], 'sample-tools.json', { type: 'application/json' });
}

export function createSampleXmlFile(): File {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<formatmitra domain="formatmitra.dpdns.org" privacy="browser-local">
  <converter id="1" from="PDF" to="DOCX">
    <title>PDF to Word</title>
    <free>true</free>
  </converter>
  <converter id="2" from="WEBP" to="PNG">
    <title>WebP to PNG</title>
    <free>true</free>
  </converter>
  <converter id="3" from="CSV" to="XLSX">
    <title>CSV to Excel</title>
    <free>true</free>
  </converter>
</formatmitra>`;
  return new File([xml], 'sample-catalog.xml', { type: 'application/xml' });
}

export function createSampleMarkdownFile(): File {
  const md = `# FormatMitra Conversion Guide

Convert **documents, spreadsheets, images, and media** directly inside your browser tab with zero server uploads.

## Supported Families
- **PDF & Office**: PDF to Word, Word to HTML, Excel to CSV
- **Images**: WebP to PNG, PNG to JPG, SVG to PNG, Image to ICO
- **Data**: JSON to CSV, CSV to JSON, XML to JSON

> Privacy note: All files remain strictly in local device memory.
`;
  return new File([md], 'sample-guide.md', { type: 'text/markdown' });
}

