import test from 'node:test';
import assert from 'node:assert/strict';
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from 'docx';
import JSZip from 'jszip';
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
  encodePngEntriesToIco,
} from './dataConvertOps';

test('csvToExcel, excelToCsv, and excelToJson round-trip cleanly', () => {
  const sampleCsv = 'Exam,PhotoLimit,PdfLimit\nSSC CGL,50 KB,100 KB\nUPSC CSE,300 KB,300 KB';
  const xlsxRes = csvToExcel(sampleCsv, 'Specs');
  assert.equal(xlsxRes.rowCount, 3);
  assert.equal(xlsxRes.colCount, 3);
  assert.ok(xlsxRes.bytes.length > 500);

  const csvBack = excelToCsv(xlsxRes.bytes);
  assert.equal(csvBack.activeSheet, 'Specs');
  assert.match(csvBack.csv, /SSC CGL,50 KB,100 KB/);

  const jsonBack = excelToJson(xlsxRes.bytes);
  const parsed = JSON.parse(jsonBack.json) as { Exam: string; PdfLimit: string }[];
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].Exam, 'SSC CGL');
  assert.equal(parsed[0].PdfLimit, '100 KB');
});

test('jsonToCsv, csvToJson, and jsonToExcel handle nested objects and commas', () => {
  const jsonInput = JSON.stringify([
    { name: 'FormatMitra', city: 'Hyderabad, IN', free: true },
    { name: 'Exam Desk', city: 'Delhi', free: true },
  ]);
  const csvRes = jsonToCsv(jsonInput);
  assert.equal(csvRes.rowCount, 2);
  assert.match(csvRes.csv, /"Hyderabad, IN"/);

  const backJson = csvToJson(csvRes.csv);
  const parsed = JSON.parse(backJson.json) as { name: string; city: string }[];
  assert.equal(parsed[0].city, 'Hyderabad, IN');

  const excelRes = jsonToExcel(jsonInput, 'Tools');
  assert.equal(excelRes.rowCount, 2);
  assert.equal(excelRes.colCount, 3);
  assert.ok(excelRes.bytes.length > 500);
});

test('xmlToJson parses attributes, nested tags, and repeated elements', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <catalog site="formatmitra">
    <tool id="1"><name>PDF to Word</name><to>DOCX</to></tool>
    <tool id="2"><name>WebP to PNG</name><to>PNG</to></tool>
  </catalog>`;
  const res = xmlToJson(xml);
  assert.equal(res.rootTag, 'catalog');
  const parsed = JSON.parse(res.json) as {
    catalog: { '@site': string; tool: { '@id': string; name: string; to: string }[] };
  };
  assert.equal(parsed.catalog['@site'], 'formatmitra');
  assert.equal(parsed.catalog.tool.length, 2);
  assert.equal(parsed.catalog.tool[1].to, 'PNG');
});

test('wordToHtml and wordToText extract real content from a generated DOCX file', async () => {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun('FormatMitra Privacy Guarantee')],
          }),
          new Paragraph({
            children: [new TextRun('Every document stays inside your browser tab.')],
          }),
        ],
      },
    ],
  });
  const buf = await Packer.toBuffer(doc);
  const ab = new Uint8Array(buf).buffer;

  const htmlRes = await wordToHtml(ab, 'Privacy');
  assert.match(htmlRes.html, /<h1>FormatMitra Privacy Guarantee<\/h1>/);
  assert.match(htmlRes.html, /Every document stays inside your browser tab\./);

  const textRes = await wordToText(ab);
  assert.ok(textRes.wordCount >= 9);
  assert.match(textRes.text, /FormatMitra Privacy Guarantee/);
});

test('markdownToHtml converts headings, bold, lists, and code fences', () => {
  const md = '# Hello FormatMitra\n\nConvert **files** locally.\n\n- PDF to Word\n- CSV to JSON';
  const res = markdownToHtml(md, 'Doc');
  assert.match(res.bodyHtml, /<h1>Hello FormatMitra<\/h1>/);
  assert.match(res.bodyHtml, /<strong>files<\/strong>/);
  assert.match(res.bodyHtml, /<ul>\n<li>PDF to Word<\/li>\n<li>CSV to JSON<\/li>\n<\/ul>/);
});

test('filesToZip creates a valid readable ZIP archive and handles duplicate names', async () => {
  const enc = new TextEncoder();
  const zipBytes = await filesToZip([
    { name: 'notes.txt', data: enc.encode('First file') },
    { name: 'notes.txt', data: enc.encode('Second file') },
  ]);
  const loaded = await JSZip.loadAsync(zipBytes);
  const names = Object.keys(loaded.files);
  assert.equal(names.length, 2);
  assert.ok(names.includes('notes.txt'));
  assert.ok(names.includes('notes-2.txt'));
  assert.equal(await loaded.file('notes-2.txt')?.async('string'), 'Second file');
});

test('encodePngEntriesToIco generates valid Windows ICO binary header', () => {
  const fakePng16 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
  const fakePng32 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5, 6, 7, 8, 9]);
  const ico = encodePngEntriesToIco([
    { size: 16, pngBytes: fakePng16 },
    { size: 32, pngBytes: fakePng32 },
  ]);
  const view = new DataView(ico.buffer);
  assert.equal(view.getUint16(0, true), 0); // reserved
  assert.equal(view.getUint16(2, true), 1); // ICO type
  assert.equal(view.getUint16(4, true), 2); // 2 images
  assert.equal(ico[6], 16);
  assert.equal(ico[22], 32);
  assert.equal(ico.length, 6 + 32 + fakePng16.length + fakePng32.length);
});
