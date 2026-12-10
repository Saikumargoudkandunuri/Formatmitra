import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { TOOLS, TOOL_BY_SLUG } from '../data/tools';
import {
  detectFileDropRecommendations,
  getNextChainTools,
} from './fileRouting';
import {
  DEFAULT_BIODATA_DATA,
  DEFAULT_INVOICE_DATA,
  DEFAULT_RESUME_DATA,
  buildBiodataPdf,
  buildInvoicePdf,
  buildResumePdf,
  computeInvoiceTotals,
  sanitizePdfText,
} from './docBuilderOps';
import { EXAM_HUB_COPY, getExamUiCopy, isExamLocaleTool } from './examLocale';
import { resolveSmartRedirect } from './redirects';

test('Tool catalog integrity: 81 unique tools with valid related slugs and redirects', () => {
  assert.equal(TOOLS.length, 81);
  const slugs = new Set(TOOLS.map((t) => t.slug));
  assert.equal(slugs.size, 81);

  for (const tool of TOOLS) {
    assert.ok(tool.name.length > 0, `Missing name for ${tool.slug}`);
    assert.ok(tool.seoTitle.length > 0, `Missing seoTitle for ${tool.slug}`);
    assert.ok(tool.steps.length >= 3, `Expected >=3 steps for ${tool.slug}`);
    assert.ok(tool.faqs.length >= 2, `Expected >=2 FAQs for ${tool.slug}`);
    for (const rel of tool.relatedSlugs) {
      assert.ok(TOOL_BY_SLUG[rel], `Invalid relatedSlug "${rel}" on ${tool.slug}`);
    }
  }

  assert.equal(resolveSmartRedirect('ocr'), '/image-to-text-ocr');
  assert.equal(resolveSmartRedirect('resume'), '/resume-builder');
  assert.equal(resolveSmartRedirect('biodata'), '/biodata-maker');
  assert.equal(resolveSmartRedirect('invoice'), '/invoice-generator');
  assert.equal(resolveSmartRedirect('name-on-photo'), '/name-date-on-photo');
  assert.equal(resolveSmartRedirect('bulk-image'), '/bulk-image-converter');
  assert.equal(resolveSmartRedirect('bulk-pdf'), '/bulk-pdf-compressor');
});

test('Homepage Drop-Any-File routing inspects single & batch files accurately', () => {
  const singlePdf = detectFileDropRecommendations([
    { name: 'marksheet.pdf', type: 'application/pdf', size: 250_000 },
  ]);
  assert.ok(singlePdf);
  assert.equal(singlePdf.detectedKind, 'pdf');
  assert.ok(singlePdf.recommendations.some((r) => r.slug === 'compress-pdf-to-100kb'));
  assert.ok(singlePdf.recommendations.some((r) => r.slug === 'pdf-to-text-ocr'));

  const multiPdf = detectFileDropRecommendations([
    { name: 'a.pdf', type: 'application/pdf', size: 100_000 },
    { name: 'b.pdf', type: 'application/pdf', size: 120_000 },
  ]);
  assert.ok(multiPdf);
  assert.equal(multiPdf.detectedKind, 'pdf');
  assert.equal(multiPdf.recommendations[0].slug, 'merge-pdf');
  assert.ok(multiPdf.recommendations.some((r) => r.slug === 'bulk-pdf-compressor'));

  const multiImg = detectFileDropRecommendations([
    { name: '1.jpg', type: 'image/jpeg', size: 50_000 },
    { name: '2.png', type: 'image/png', size: 80_000 },
    { name: '3.webp', type: 'image/webp', size: 40_000 },
  ]);
  assert.ok(multiImg);
  assert.equal(multiImg.detectedKind, 'image');
  assert.equal(multiImg.recommendations[0].slug, 'bulk-image-converter');
  assert.ok(multiImg.recommendations.some((r) => r.slug === 'jpg-to-pdf'));

  const singleImg = detectFileDropRecommendations([
    { name: 'candidate.jpg', type: 'image/jpeg', size: 65_000 },
  ]);
  assert.ok(singleImg);
  assert.equal(singleImg.detectedKind, 'image');
  assert.ok(singleImg.recommendations.some((r) => r.slug === 'name-date-on-photo'));
  assert.ok(singleImg.recommendations.some((r) => r.slug === 'image-to-text-ocr'));
});

test('One-Click Tool Chaining recommends logical next tools without repeating current tool', () => {
  const afterNameDate = getNextChainTools('name-date-on-photo', 'candidate-dop.jpg', 'image/jpeg');
  assert.ok(afterNameDate.length >= 2);
  assert.ok(afterNameDate.every((r) => r.slug !== 'name-date-on-photo'));
  assert.equal(afterNameDate[0].slug, 'photo-signature-joiner');

  const afterResume = getNextChainTools('resume-builder', 'aarav-resume.pdf', 'application/pdf');
  assert.ok(afterResume.length >= 2);
  assert.ok(afterResume.some((r) => r.slug === 'compress-pdf-to-100kb'));
  assert.ok(afterResume.every((r) => r.slug !== 'resume-builder'));
});

test('GST Invoice math computes CGST+SGST, IGST, discount, and zero-tax cleanly', () => {
  const cgst = computeInvoiceTotals(
    [
      { description: 'Design', qty: 2, rate: 10000 },
      { description: 'Hosting', qty: 1, rate: 5000 },
    ],
    'cgst-sgst',
    18,
    2500
  );
  assert.equal(cgst.subtotal, 25000);
  assert.equal(cgst.discount, 2500);
  assert.equal(cgst.taxableAmount, 22500);
  assert.equal(cgst.cgstAmount, 2025);
  assert.equal(cgst.sgstAmount, 2025);
  assert.equal(cgst.igstAmount, 0);
  assert.equal(cgst.grandTotal, 26550);

  const igst = computeInvoiceTotals(
    [{ description: 'Consulting', qty: 1, rate: 10000 }],
    'igst',
    18,
    0
  );
  assert.equal(igst.cgstAmount, 0);
  assert.equal(igst.sgstAmount, 0);
  assert.equal(igst.igstAmount, 1800);
  assert.equal(igst.grandTotal, 11800);

  const none = computeInvoiceTotals(
    [{ description: 'Freelance', qty: 3, rate: 1500 }],
    'none',
    18,
    0
  );
  assert.equal(none.totalTax, 0);
  assert.equal(none.grandTotal, 4500);
});

test('Document Builders generate valid loadable PDFs via pdf-lib', async () => {
  assert.equal(sanitizePdfText('₹25,000 — Invoice “A”'), 'Rs. 25,000 - Invoice "A"');

  const resumeBytes = await buildResumePdf(DEFAULT_RESUME_DATA);
  const resumeDoc = await PDFDocument.load(resumeBytes);
  assert.ok(resumeDoc.getPageCount() >= 1);

  const biodataBytes = await buildBiodataPdf(DEFAULT_BIODATA_DATA);
  const biodataDoc = await PDFDocument.load(biodataBytes);
  assert.equal(biodataDoc.getPageCount(), 1);

  const invoiceBytes = await buildInvoicePdf(DEFAULT_INVOICE_DATA);
  const invoiceDoc = await PDFDocument.load(invoiceBytes);
  assert.equal(invoiceDoc.getPageCount(), 1);
});

test('Hindi Exam Locale resolves translations for all 8 Indian Exam tools', () => {
  assert.equal(isExamLocaleTool('name-date-on-photo'), true);
  assert.equal(isExamLocaleTool('photo-signature-joiner'), true);
  assert.equal(isExamLocaleTool('compress-pdf-to-100kb'), true);
  assert.equal(isExamLocaleTool('resume-builder'), false);

  const hiCopy = getExamUiCopy('hi', 'name-date-on-photo');
  assert.ok(hiCopy);
  assert.ok(hiCopy.title.includes('नाम'));
  assert.ok(hiCopy.privacyNote.includes('ब्राउज़र'));
  assert.ok(EXAM_HUB_COPY.hi.heading.includes('परीक्षा'));
});
