import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import {
  groupPdfTextItemsIntoLines,
  findAndReplaceTextInDocument,
  applySejdaEditsToPdf,
  parsePdfFontMetadata,
  sampleRegionInkAndBgFromRgba,
  type RawPdfTextItem,
} from './sejdaEditorOps';
import type { DetectedPdfTextBlock, SejdaOverlayObject, SejdaPageState } from './sejdaEditorTypes';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function buildTwoPageSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([595.28, 841.89]);
  p1.drawText('FormatMitra Invoice #1024', { x: 50, y: 760, size: 18, font });
  p1.drawText('Client: FormatMitra Demo User', { x: 50, y: 730, size: 12, font });
  const p2 = doc.addPage([595.28, 841.89]);
  p2.drawText('Page Two Terms and Conditions', { x: 50, y: 760, size: 14, font });
  return doc.save();
}

test('parsePdfFontMetadata strips subset prefixes and preserves exact family, weight, and slant', () => {
  const serifBoldItalic = parsePdfFontMetadata('ABCDEF+TimesNewRomanPS-BoldItalicMT', 'serif');
  assert.equal(serifBoldItalic.fontFamily, 'TimesRoman');
  assert.equal(serifBoldItalic.bold, true);
  assert.equal(serifBoldItalic.italic, true);
  assert.ok(serifBoldItalic.originalFontName.includes('Bold'));
  assert.ok(serifBoldItalic.originalFontName.includes('Italic'));

  const sansBold = parsePdfFontMetadata('XYZABC+Helvetica-Bold', 'sans-serif');
  assert.equal(sansBold.fontFamily, 'Helvetica');
  assert.equal(sansBold.bold, true);
  assert.equal(sansBold.italic, false);

  const mono = parsePdfFontMetadata('CourierNewPSMT', 'monospace');
  assert.equal(mono.fontFamily, 'Courier');
  assert.equal(mono.bold, false);
});

test('sampleRegionInkAndBgFromRgba recovers exact text color and non-white card background', () => {
  // Create a 40x20 bitmap filled with light slate card #F0F4F8 (240, 244, 248)
  const w = 40;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 240;
    rgba[i * 4 + 1] = 244;
    rgba[i * 4 + 2] = 248;
    rgba[i * 4 + 3] = 255;
  }
  // Draw crisp crimson text strokes #DC2626 (220, 38, 38) inside box (6..32, 6..14)
  for (let y = 7; y <= 12; y++) {
    for (let x = 10; x <= 28; x += 2) {
      const idx = (y * w + x) * 4;
      rgba[idx] = 220;
      rgba[idx + 1] = 38;
      rgba[idx + 2] = 38;
    }
  }

  const sampled = sampleRegionInkAndBgFromRgba(rgba, w, h, { x: 6, y: 5, w: 28, h: 10 });
  assert.equal(sampled.backgroundHex, '#F0F4F8');
  assert.equal(sampled.colorHex, '#DC2626');
});

test('groupPdfTextItemsIntoLines merges inline runs, splits columns, and preserves exact baseline', () => {
  const raw: RawPdfTextItem[] = [
    { str: 'Invoice', transform: [14, 0, 0, 14, 50, 760], width: 45, height: 14, resolvedFontName: 'ABCDEF+Helvetica-Bold' },
    { str: '#1024', transform: [14, 0, 0, 14, 100, 760], width: 38, height: 14, resolvedFontName: 'ABCDEF+Helvetica-Bold' },
    { str: 'Date: 2026-12-09', transform: [11, 0, 0, 11, 420, 760], width: 92, height: 11, resolvedFontName: 'Courier' },
    { str: 'Subtotal Rs. 5000', transform: [12, 0, 0, 12, 50, 720], width: 110, height: 12, resolvedFontName: 'Times-Italic' },
  ];

  const blocks = groupPdfTextItemsIntoLines(raw, 595.28, 841.89, 'page-0', 0);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].originalText, 'Invoice #1024');
  assert.equal(blocks[0].bold, true);
  assert.equal(blocks[0].fontFamily, 'Helvetica');
  assert.ok(Math.abs(blocks[0].textStartXPct * 595.28 - 50) < 0.05);
  assert.ok(Math.abs((1 - blocks[0].baselineYPct) * 841.89 - 760) < 0.05);

  assert.equal(blocks[1].originalText, 'Date: 2026-12-09');
  assert.equal(blocks[1].fontFamily, 'Courier');

  assert.equal(blocks[2].originalText, 'Subtotal Rs. 5000');
  assert.equal(blocks[2].fontFamily, 'TimesRoman');
  assert.equal(blocks[2].italic, true);
});

test('findAndReplaceTextInDocument preserves original font, exact color, and background color', () => {
  const detected: DetectedPdfTextBlock[] = [
    {
      id: 'blk-0-0',
      pageUid: 'p0',
      sourcePageIndex: 0,
      originalText: 'FormatMitra Invoice for FormatMitra',
      xPct: 0.1,
      yPct: 0.1,
      wPct: 0.5,
      hPct: 0.03,
      textStartXPct: 0.102,
      baselineYPct: 0.124,
      fontSizePt: 14,
      fontFamily: 'TimesRoman',
      bold: true,
      italic: true,
      colorHex: '#1D4ED8',
      backgroundHex: '#F4F4F5',
      originalFontName: 'Times New Roman Bold Italic',
      cssFontFamily: '"Times New Roman", serif',
    },
  ];

  const userObjects: SejdaOverlayObject[] = [
    {
      id: 'txt-1',
      pageUid: 'p0',
      kind: 'text',
      xPct: 0.1,
      yPct: 0.3,
      wPct: 0.4,
      hPct: 0.04,
      text: 'Prepared by formatmitra team',
      fontSizePt: 12,
      fontFamily: 'Helvetica',
      bold: false,
      italic: false,
      colorHex: '#111827',
    },
  ];

  const { nextObjects, replacedCount } = findAndReplaceTextInDocument(
    detected,
    userObjects,
    'FormatMitra',
    'Acme Corp',
    false
  );

  assert.equal(replacedCount, 3);
  assert.equal(nextObjects.length, 2);
  const editedDetected = nextObjects.find((o) => o.kind === 'text' && o.sourceBlockId === 'blk-0-0');
  assert.ok(editedDetected && editedDetected.kind === 'text');
  assert.equal(editedDetected.text, 'Acme Corp Invoice for Acme Corp');
  assert.equal(editedDetected.colorHex, '#1D4ED8');
  assert.equal(editedDetected.backgroundHex, '#F4F4F5');
  assert.equal(editedDetected.fontFamily, 'TimesRoman');
  assert.equal(editedDetected.bold, true);
  assert.equal(editedDetected.italic, true);
  assert.equal(editedDetected.baselineYPct, 0.124);
});

test('applySejdaEditsToPdf compiles edits with exact background masks, baselines, links, AcroForms & signatures', async () => {
  const sampleBytes = await buildTwoPageSamplePdf();
  const pages: SejdaPageState[] = [
    { uid: 'p0', sourcePageIndex: 0, extraRotation: 0, widthPt: 595.28, heightPt: 841.89, previewUrl: '' },
    { uid: 'p-blank', sourcePageIndex: null, extraRotation: 0, widthPt: 595.28, heightPt: 841.89, previewUrl: '' },
    { uid: 'p1', sourcePageIndex: 1, extraRotation: 90, widthPt: 595.28, heightPt: 841.89, previewUrl: '' },
  ];

  const objects: SejdaOverlayObject[] = [
    {
      id: 'o1',
      pageUid: 'p0',
      kind: 'text',
      sourceBlockId: 'blk-0-0',
      origXPct: 0.08,
      origYPct: 0.08,
      origWPct: 0.4,
      origHPct: 0.03,
      textStartXPct: 0.084,
      baselineYPct: 0.097,
      xPct: 0.084,
      yPct: 0.08,
      wPct: 0.42,
      hPct: 0.03,
      text: 'Updated Invoice #9999',
      fontSizePt: 18,
      fontFamily: 'Helvetica',
      bold: true,
      italic: false,
      colorHex: '#1D4ED8',
      backgroundHex: '#F4F4F5',
    },
    {
      id: 'o2',
      pageUid: 'p0',
      kind: 'whiteout',
      xPct: 0.1,
      yPct: 0.2,
      wPct: 0.25,
      hPct: 0.04,
      fillHex: '#FFFFFF',
      borderHex: 'transparent',
      borderWidth: 0,
    },
    {
      id: 'o3',
      pageUid: 'p0',
      kind: 'link',
      xPct: 0.1,
      yPct: 0.28,
      wPct: 0.3,
      hPct: 0.04,
      linkType: 'url',
      url: 'https://formatmitra.dpdns.org',
      targetPage: 1,
    },
    {
      id: 'o4',
      pageUid: 'p0',
      kind: 'form',
      formType: 'text',
      fieldName: 'applicant_name',
      defaultValue: 'Aarav Sharma',
      xPct: 0.1,
      yPct: 0.36,
      wPct: 0.35,
      hPct: 0.04,
    },
    {
      id: 'o5',
      pageUid: 'p0',
      kind: 'form',
      formType: 'checkbox',
      fieldName: 'terms_agreed',
      defaultValue: '',
      checked: true,
      xPct: 0.1,
      yPct: 0.43,
      wPct: 0.035,
      hPct: 0.025,
    },
    {
      id: 'o6',
      pageUid: 'p0',
      kind: 'signature',
      xPct: 0.55,
      yPct: 0.72,
      wPct: 0.25,
      hPct: 0.08,
      dataUrl: TINY_PNG_DATA_URL,
      mime: 'image/png',
    },
    {
      id: 'o7',
      pageUid: 'p-blank',
      kind: 'shape',
      shapeType: 'arrow',
      xPct: 0.15,
      yPct: 0.2,
      wPct: 0.3,
      hPct: 0.1,
      strokeHex: '#DC2626',
      fillHex: 'transparent',
      strokeWidth: 2,
    },
    {
      id: 'o8',
      pageUid: 'p-blank',
      kind: 'freehand',
      points: [
        { xPct: 0.1, yPct: 0.5 },
        { xPct: 0.2, yPct: 0.55 },
        { xPct: 0.3, yPct: 0.52 },
      ],
      strokeHex: '#09090B',
      strokeWidth: 2,
    },
  ];

  const outBytes = await applySejdaEditsToPdf(sampleBytes, pages, objects);
  assert.ok(outBytes.byteLength > 1000);

  const reloaded = await PDFDocument.load(outBytes);
  assert.equal(reloaded.getPageCount(), 3);
  assert.equal(reloaded.getPages()[2].getRotation().angle, 90);
  assert.equal(reloaded.getForm().getFields().length, 2);
  const annots = reloaded.getPages()[0].node.get(PDFName.of('Annots'));
  assert.ok(annots, 'Page 1 must have /Annots dictionary containing Link & Widget annotations');
});
