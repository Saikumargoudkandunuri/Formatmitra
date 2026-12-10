import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOL_BY_SLUG, TOOL_CATEGORIES } from '../data/tools';
import { CATEGORY_THEMES, getCategoryTheme } from './categoryTheme';
import {
  QUICK_CONVERTER_PATHS,
  ROUTE_REDIRECT_MAP,
  rankToolsForQuery,
  resolveSmartRedirect,
} from './redirects';

test('Every redirect target in ROUTE_REDIRECT_MAP points to a real tool or valid site route', () => {
  const staticRoutes = new Set([
    '/guides',
    '/privacy-policy',
    '/terms',
    '/#tool-directory',
  ]);

  for (const [alias, target] of Object.entries(ROUTE_REDIRECT_MAP)) {
    assert.ok(target.startsWith('/'), `Redirect target for ${alias} must start with /`);
    if (staticRoutes.has(target) || target.startsWith('/?category=')) continue;
    const slug = target.slice(1);
    assert.ok(
      TOOL_BY_SLUG[slug],
      `Redirect alias "${alias}" points to unknown tool slug "${slug}"`
    );
  }
});

test('resolveSmartRedirect resolves common aliases, uppercase, underscores, and hyphenless slugs', () => {
  assert.equal(resolveSmartRedirect('pdf-editor'), '/edit-pdf');
  assert.equal(resolveSmartRedirect('pdf2word'), '/pdf-to-word');
  assert.equal(resolveSmartRedirect('100kb-pdf'), '/compress-pdf-to-100kb');
  assert.equal(resolveSmartRedirect('PDF_TO_WORD'), '/pdf-to-word');
  assert.equal(resolveSmartRedirect('editpdf'), '/edit-pdf');
  assert.equal(resolveSmartRedirect('mergepdf'), '/merge-pdf');
  assert.equal(resolveSmartRedirect('blog'), '/guides');
  assert.equal(resolveSmartRedirect('exam-tools'), '/?category=image-exam#tool-directory');
  assert.equal(resolveSmartRedirect('nonexistent-xyz-slug'), null);
});

test('Every Quick Converter Finder target points to a real working tool slug', () => {
  assert.ok(QUICK_CONVERTER_PATHS.length >= 5);
  for (const group of QUICK_CONVERTER_PATHS) {
    assert.ok(group.targets.length >= 4, `Group ${group.id} should have multiple targets`);
    for (const target of group.targets) {
      assert.ok(
        TOOL_BY_SLUG[target.slug],
        `Quick finder target "${target.label}" references unknown slug "${target.slug}"`
      );
    }
  }
});

test('rankToolsForQuery ranks exact and prefix matches first for fast instant jump', () => {
  const editHits = rankToolsForQuery('edit pdf', 5);
  assert.equal(editHits[0]?.slug, 'edit-pdf');

  const kbHits = rankToolsForQuery('100kb', 5);
  assert.ok(kbHits.some((t) => t.slug === 'compress-pdf-to-100kb'));

  const webpHits = rankToolsForQuery('webp to png', 5);
  assert.equal(webpHits[0]?.slug, 'webp-to-png');
});

test('Every ToolCategory has a complete color theme entry', () => {
  for (const cat of TOOL_CATEGORIES) {
    if (cat.id === 'all') continue;
    const theme = getCategoryTheme(cat.id);
    assert.ok(CATEGORY_THEMES[cat.id], `Missing CATEGORY_THEMES entry for ${cat.id}`);
    assert.ok(theme.iconBg.startsWith('bg-'));
    assert.ok(theme.iconText.startsWith('text-'));
    assert.ok(theme.tabActiveBg.startsWith('bg-'));
  }
});
