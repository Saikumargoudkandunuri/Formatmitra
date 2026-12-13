import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { exportPdfTextToDocx, PdfWithoutSelectableTextError } from './pdfWordExport';

test('image-only input never produces an empty Word download, even with page breaks', async () => {
  const pages = [{ lines: [] }, { lines: [{ text: '  ', fontSize: 11 }] }];
  await assert.rejects(exportPdfTextToDocx(pages), PdfWithoutSelectableTextError);
  await assert.rejects(exportPdfTextToDocx(pages, { includePageBreaks: false }), PdfWithoutSelectableTextError);
});

test('mixed pages return selectable text with an accurate no-text page count', async () => {
  const result = await exportPdfTextToDocx([{ lines: [{ text: 'Two words', fontSize: 11 }] }, { lines: [] }]);
  assert.equal(result.wordCount, 2);
  assert.equal(result.pageCount, 2);
  assert.equal(result.pagesWithoutText, 1);
  const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
  const xml = await zip.file('word/document.xml')!.async('string');
  assert.match(xml, /Two words/);
  assert.match(xml, /w:type="page"/);
});

test('text-only output remains a genuine DOCX without breaks when disabled', async () => {
  const result = await exportPdfTextToDocx(
    [{ lines: [{ text: 'First page', fontSize: 11 }] }, { lines: [{ text: 'Second page', fontSize: 11 }] }],
    { includePageBreaks: false },
  );
  assert.equal(result.wordCount, 4);
  assert.equal(result.pagesWithoutText, 0);
  const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
  const xml = await zip.file('word/document.xml')!.async('string');
  assert.match(xml, /First page/);
  assert.match(xml, /Second page/);
  assert.doesNotMatch(xml, /w:type="page"/);
});
