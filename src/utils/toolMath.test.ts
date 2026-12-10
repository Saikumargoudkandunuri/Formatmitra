import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBytes,
  calcSavingsPercent,
  parsePageRangeGroups,
  parsePageIndices,
  formatBatesLabel,
  computeAlternateMixOrder,
  computeTextDiff,
  computeNupLayout,
  computePassportSheetLayout,
  stripHtmlToBlocks,
  buildUpiPayload,
  buildWifiPayload,
} from './toolMath';
import { buildCanonicalUrl, buildToolJsonLd } from './seo';
import {
  TOOLS,
  TOOL_BY_SLUG,
  CONVERT_FILES_MENU_COLUMNS,
  PDF_TOOLS_MENU_COLUMNS,
  EXAM_IMAGE_MENU_SLUGS,
} from '../data/tools';

test('formatBytes formats B, KB, and MB cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(18_432), '18.0 KB');
  assert.equal(formatBytes(153_600), '150 KB');
  assert.equal(formatBytes(1_572_864), '1.50 MB');
});

test('calcSavingsPercent computes accurate savings and handles zero', () => {
  assert.equal(calcSavingsPercent(1000, 250), 75);
  assert.equal(calcSavingsPercent(0, 100), 0);
  assert.equal(calcSavingsPercent(1000, 1100), -10);
});

test('parsePageRangeGroups and parsePageIndices parse ranges, singles, and deduplicate', () => {
  assert.deepEqual(parsePageRangeGroups('1-3, 5, 7-8', 10), [
    [0, 1, 2],
    [4],
    [6, 7],
  ]);
  assert.deepEqual(parsePageIndices('1-2, 2-3', 5), [0, 1, 2]);
  assert.throws(() => parsePageIndices('99', 5));
});

test('formatBatesLabel zero-pads legal IDs properly', () => {
  assert.equal(formatBatesLabel('CASE-2026-', 1, 6, ''), 'CASE-2026-000001');
  assert.equal(formatBatesLabel('EX-', 42, 4, '-CONF'), 'EX-0042-CONF');
});

test('computeAlternateMixOrder interleaves forward and reverse duplex stacks', () => {
  const normal = computeAlternateMixOrder(2, 2, 1, false);
  assert.deepEqual(normal, [
    { source: 'a', index: 0 },
    { source: 'b', index: 0 },
    { source: 'a', index: 1 },
    { source: 'b', index: 1 },
  ]);

  const reversed = computeAlternateMixOrder(2, 3, 1, true);
  assert.deepEqual(reversed, [
    { source: 'a', index: 0 },
    { source: 'b', index: 2 },
    { source: 'a', index: 1 },
    { source: 'b', index: 1 },
    { source: 'b', index: 0 },
  ]);
});

test('computeTextDiff identifies unchanged, added, and removed lines accurately', () => {
  const res = computeTextDiff(['Alpha', 'Beta', 'Gamma'], ['Alpha', 'Beta 2', 'Gamma', 'Delta']);
  assert.equal(res.sameCount, 2);
  assert.equal(res.removedCount, 1);
  assert.equal(res.addedCount, 2);
  assert.equal(res.similarityPercent, 40);
});

test('computeNupLayout returns 2 cells for 2-up and 4 cells for 4-up', () => {
  const two = computeNupLayout(2);
  assert.equal(two.cells.length, 2);
  assert.ok(two.sheetWidth > two.sheetHeight);

  const four = computeNupLayout(4);
  assert.equal(four.cells.length, 4);
  assert.ok(four.sheetHeight > four.sheetWidth);
});

test('computePassportSheetLayout fits 8 Indian passport photos on 4x6 and 30+ on A4 sheets', () => {
  const sheet4x6 = computePassportSheetLayout(413, 531, 1800, 1200, 20, 32);
  assert.equal(sheet4x6.cols, 4);
  assert.equal(sheet4x6.rows, 2);
  assert.equal(sheet4x6.totalPhotos, 8);

  const sheetA4 = computePassportSheetLayout(413, 531, 2480, 3508, 20, 32);
  assert.ok(sheetA4.totalPhotos >= 30);
});

test('stripHtmlToBlocks extracts headings and list items from HTML and Markdown', () => {
  const htmlBlocks = stripHtmlToBlocks('<h1>Title</h1><p>Body line</p><li>Item A</li>');
  assert.deepEqual(htmlBlocks, [
    { type: 'h1', text: 'Title' },
    { type: 'p', text: 'Body line' },
    { type: 'li', text: 'Item A' },
  ]);

  const mdBlocks = stripHtmlToBlocks('# Heading\n## Sub\n- Bullet\nPlain text');
  assert.equal(mdBlocks.length, 4);
  assert.equal(mdBlocks[0].type, 'h1');
  assert.equal(mdBlocks[2].type, 'li');
});

test('QR payload builders format UPI and Wi-Fi strings cleanly', () => {
  const upi = buildUpiPayload('merchant@upi', 'FormatMitra', '250', 'Order 12');
  assert.ok(upi.startsWith('upi://pay?'));
  assert.ok(upi.includes('pa=merchant%40upi'));
  assert.ok(upi.includes('am=250.00'));

  assert.equal(buildWifiPayload('OfficeNet', 'secret123', 'WPA'), 'WIFI:T:WPA;S:OfficeNet;P:secret123;;');
});

test('SEO catalog has 81 unique slugs, From->To pairs, valid menu links, and JSON-LD graphs', () => {
  assert.equal(TOOLS.length, 81);
  const slugs = new Set(TOOLS.map((t) => t.slug));
  assert.equal(slugs.size, 81);

  for (const t of TOOLS) {
    assert.ok(t.fromFormat.length > 0 && t.fromFormat !== 'FILE', `missing fromFormat on ${t.slug}`);
    assert.ok(t.toFormat.length > 0 && t.toFormat !== 'FILE', `missing toFormat on ${t.slug}`);
    assert.ok(t.seoTitle.length >= 25 && t.seoTitle.length <= 75, `title length on ${t.slug}`);
    assert.ok(t.seoDescription.length >= 90, `description too short on ${t.slug}`);
  }

  for (const col of [...CONVERT_FILES_MENU_COLUMNS, ...PDF_TOOLS_MENU_COLUMNS]) {
    for (const s of col.slugs) {
      assert.ok(TOOL_BY_SLUG[s], `menu slug missing in catalog: ${s}`);
    }
  }
  for (const s of EXAM_IMAGE_MENU_SLUGS) {
    assert.ok(TOOL_BY_SLUG[s], `exam menu slug missing in catalog: ${s}`);
  }

  const canonical = buildCanonicalUrl('/pdf-to-word', 'https://formatmitra.dpdns.org');
  assert.equal(canonical, 'https://formatmitra.dpdns.org/pdf-to-word');

  const tool = TOOL_BY_SLUG['pdf-to-word'];
  const ld = buildToolJsonLd({
    name: tool.name,
    description: tool.seoDescription,
    url: canonical,
    categoryLabel: tool.categoryLabel,
    steps: tool.steps,
    faqs: tool.faqs,
    fromFormat: tool.fromFormat,
    toFormat: tool.toFormat,
  });
  assert.equal(ld.length, 4);
  assert.equal(ld[0]['@type'], 'WebApplication');
  assert.equal(ld[3]['@type'], 'FAQPage');
});
