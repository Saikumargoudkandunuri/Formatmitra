import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  mergePdfs,
  splitPdfByRanges,
  splitPdfEveryN,
  extractPdfPages,
  deletePdfPages,
  alternateMixPdfs,
  splitPdfInHalf,
  rotatePdfPages,
  cropPdfPages,
  resizePdfPages,
  watermarkPdf,
  addPageNumbersPdf,
  addHeaderFooterPdf,
  applyBatesNumbering,
  imposeNupPdf,
  readPdfMetadata,
  updatePdfMetadata,
  textBlocksToPdf,
  tableRowsToPdf,
  getPdfPageCount,
} from './pdfLibOps';

async function makeDummyPdf(pages: number, title = 'Test'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([595, 842]);
    p.drawText(`Page ${i + 1}`, { x: 40, y: 780, size: 14 });
  }
  return doc.save();
}

test('mergePdfs combines page counts accurately', async () => {
  const a = await makeDummyPdf(2);
  const b = await makeDummyPdf(3);
  const merged = await mergePdfs([a, b]);
  assert.equal(await getPdfPageCount(merged), 5);
});

test('splitPdfByRanges, splitPdfEveryN, extractPdfPages, and deletePdfPages work cleanly', async () => {
  const five = await makeDummyPdf(5);

  const ranges = await splitPdfByRanges(five, '1-2, 4-5');
  assert.equal(ranges.length, 2);
  assert.equal(await getPdfPageCount(ranges[0].bytes), 2);
  assert.equal(await getPdfPageCount(ranges[1].bytes), 2);

  const chunks = await splitPdfEveryN(five, 2);
  assert.equal(chunks.length, 3);
  assert.equal(await getPdfPageCount(chunks[2].bytes), 1);

  const extracted = await extractPdfPages(five, '1, 3, 5');
  assert.equal(await getPdfPageCount(extracted), 3);

  const deleted = await deletePdfPages(five, '2, 4');
  assert.equal(await getPdfPageCount(deleted), 3);
});

test('alternateMixPdfs and splitPdfInHalf produce expected page counts', async () => {
  const odd = await makeDummyPdf(2);
  const even = await makeDummyPdf(2);
  const mixed = await alternateMixPdfs(odd, even, 1, true);
  assert.equal(await getPdfPageCount(mixed), 4);

  const halves = await splitPdfInHalf(odd, 'vertical', 0.5, false);
  assert.equal(await getPdfPageCount(halves), 4);
});

test('rotate, crop, resize, watermark, page numbers, header/footer, Bates, and N-up produce valid PDFs', async () => {
  const docBytes = await makeDummyPdf(4);

  const rotated = await rotatePdfPages(docBytes, 90, 'odd');
  const rotDoc = await PDFDocument.load(rotated);
  assert.equal(rotDoc.getPage(0).getRotation().angle, 90);
  assert.equal(rotDoc.getPage(1).getRotation().angle, 0);

  const cropped = await cropPdfPages(docBytes, { top: 10, right: 10, bottom: 10, left: 10 });
  const cropDoc = await PDFDocument.load(cropped);
  assert.ok(cropDoc.getPage(0).getSize().width < 595);

  const resized = await resizePdfPages(docBytes, 'LETTER');
  const resDoc = await PDFDocument.load(resized);
  assert.equal(Math.round(resDoc.getPage(0).getSize().width), 612);

  const watermarked = await watermarkPdf(docBytes, {
    text: 'CONFIDENTIAL',
    fontSize: 36,
    opacity: 0.25,
    angle: 45,
    colorHex: '#DC2626',
    tiled: false,
  });
  assert.equal(await getPdfPageCount(watermarked), 4);

  const numbered = await addPageNumbersPdf(docBytes, {
    position: 'bottom-center',
    format: 'of-total',
    startNumber: 1,
    skipFirst: false,
    fontSize: 10,
  });
  assert.equal(await getPdfPageCount(numbered), 4);

  const hf = await addHeaderFooterPdf(docBytes, {
    headerLeft: 'FormatMitra',
    headerCenter: '',
    headerRight: 'Page {page}/{total}',
    footerLeft: '',
    footerCenter: 'Confidential',
    footerRight: '',
    fontSize: 9,
    skipFirst: false,
  });
  assert.equal(await getPdfPageCount(hf), 4);

  const bates = await applyBatesNumbering([{ name: 'exhibit.pdf', bytes: docBytes }], {
    prefix: 'CASE-',
    suffix: '',
    startNumber: 1,
    digits: 5,
    position: 'bottom-right',
    fontSize: 10,
  });
  assert.equal(bates[0].firstLabel, 'CASE-00001');
  assert.equal(bates[0].lastLabel, 'CASE-00004');

  const nup = await imposeNupPdf(docBytes, 4, true);
  assert.equal(await getPdfPageCount(nup), 1);
});

test('metadata read/update and text/table PDF generation work end-to-end', async () => {
  const base = await makeDummyPdf(1, 'Old Title');
  const updated = await updatePdfMetadata(base, {
    title: 'New Title',
    author: 'FormatMitra',
    subject: 'Testing',
    keywords: 'pdf, local',
    creator: 'FormatMitra',
    producer: 'FormatMitra',
  });
  const meta = await readPdfMetadata(updated);
  assert.equal(meta.title, 'New Title');
  assert.equal(meta.author, 'FormatMitra');

  const fromText = await textBlocksToPdf([
    { type: 'h1', text: 'Report Heading' },
    { type: 'p', text: 'Clean generated paragraph.' },
  ]);
  assert.equal(await getPdfPageCount(fromText), 1);

  const fromTable = await tableRowsToPdf([
    { name: 'Summary', rows: [['Name', 'Score'], ['Aarav', '98']] },
  ]);
  assert.equal(await getPdfPageCount(fromTable), 1);
});
