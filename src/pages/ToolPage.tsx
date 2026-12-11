import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ChevronDown, ArrowRight, ShieldCheck, Languages } from 'lucide-react';
import { getRelatedTools, type ToolSpec } from '../data/tools';
import { ToolIcon } from '../components/ToolIcon';
import { PdfStandardWorkspace } from '../components/workspaces/PdfStandardWorkspace';
import { PdfVisualWorkspace } from '../components/workspaces/PdfVisualWorkspace';
import { SejdaPdfEditor } from '../components/workspaces/SejdaPdfEditor';
import { ImageExamWorkspace } from '../components/workspaces/ImageExamWorkspace';
import { MediaWorkspace } from '../components/workspaces/MediaWorkspace';
import { DataConvertWorkspace } from '../components/workspaces/DataConvertWorkspace';
import { ExamPackWorkspace } from '../components/workspaces/ExamPackWorkspace';
import { OcrWorkspace } from '../components/workspaces/OcrWorkspace';
import { DocBuilderWorkspace } from '../components/workspaces/DocBuilderWorkspace';
import { BulkBatchWorkspace } from '../components/workspaces/BulkBatchWorkspace';
import { buildCanonicalUrl, buildToolJsonLd, useSeoMeta } from '../utils/seo';
import { getCategoryTheme } from '../utils/categoryTheme';
import { recordRecentToolSlug } from '../utils/redirects';
import { useAppState } from '../context/AppStateContext';
import { getExamUiCopy, isExamLocaleTool } from '../utils/examLocale';

const VISUAL_PDF_SLUGS = new Set(['organize-pdf', 'sign-pdf', 'redact-pdf']);
const EXAM_PACK_SLUGS = new Set(['name-date-on-photo', 'photo-signature-joiner']);
const OCR_SLUGS = new Set(['image-to-text-ocr', 'pdf-to-text-ocr']);
const BUILDER_SLUGS = new Set(['resume-builder', 'biodata-maker', 'invoice-generator']);
const BULK_SLUGS = new Set(['bulk-image-converter', 'bulk-pdf-compressor']);

export function ToolPage({ tool }: { tool: ToolSpec }) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [isWideEditor, setIsWideEditor] = useState(false);
  const related = useMemo(() => getRelatedTools(tool), [tool]);
  const theme = useMemo(() => getCategoryTheme(tool.category), [tool.category]);
  const { examLang, setExamLang } = useAppState();

  const showHindiSwitch = isExamLocaleTool(tool.slug);
  const examUi = useMemo(
    () => (showHindiSwitch ? getExamUiCopy(examLang, tool.slug) : null),
    [showHindiSwitch, examLang, tool.slug]
  );

  useEffect(() => {
    recordRecentToolSlug(tool.slug);
  }, [tool.slug]);

  const jsonLd = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : 'https://formatmitra.dpdns.org';
    return buildToolJsonLd({
      name: tool.name,
      description: tool.seoDescription,
      url: buildCanonicalUrl(`/${tool.slug}`, origin),
      categoryLabel: tool.categoryLabel,
      steps: tool.steps,
      faqs: tool.faqs,
      fromFormat: tool.fromFormat,
      toFormat: tool.toFormat,
    });
  }, [tool]);

  useSeoMeta({
    title: tool.seoTitle,
    description: tool.seoDescription,
    path: `/${tool.slug}`,
    jsonLd,
  });

  const renderWorkspace = () => {
    if (tool.slug === 'edit-pdf') {
      return <SejdaPdfEditor onEditingStateChange={setIsWideEditor} />;
    }
    if (EXAM_PACK_SLUGS.has(tool.slug)) return <ExamPackWorkspace tool={tool} />;
    if (OCR_SLUGS.has(tool.slug)) return <OcrWorkspace tool={tool} />;
    if (BUILDER_SLUGS.has(tool.slug)) return <DocBuilderWorkspace tool={tool} />;
    if (BULK_SLUGS.has(tool.slug)) return <BulkBatchWorkspace tool={tool} />;
    if (tool.category === 'image-exam') return <ImageExamWorkspace tool={tool} />;
    if (tool.category === 'audio-video') return <MediaWorkspace tool={tool} />;
    if (tool.category === 'data-convert') return <DataConvertWorkspace tool={tool} />;
    if (VISUAL_PDF_SLUGS.has(tool.slug)) return <PdfVisualWorkspace tool={tool} />;
    return <PdfStandardWorkspace tool={tool} />;
  };

  const isWideWorkspace =
    (isWideEditor && tool.slug === 'edit-pdf') || BUILDER_SLUGS.has(tool.slug);

  const displayH1 = showHindiSwitch && examLang === 'hi' && examUi ? examUi.title : tool.h1;
  const displayDesc =
    showHindiSwitch && examLang === 'hi' && examUi ? examUi.subtitle : tool.seoDescription;

  return (
    <div
      className={`${
        isWideWorkspace ? 'max-w-7xl' : 'max-w-5xl'
      } mx-auto px-4 sm:px-6 pt-8 pb-16 transition-[max-width] duration-200`}
    >
      {/* Breadcrumb Navigation */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mb-6 flex-wrap"
      >
        <Link to="/" className="hover:text-zinc-950 dark:hover:text-white">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <Link
          to={`/?category=${tool.category}#tool-directory`}
          className="hover:text-zinc-950 dark:hover:text-white"
        >
          {tool.categoryLabel}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="text-zinc-900 dark:text-zinc-100 font-medium" aria-current="page">
          {tool.name}
        </span>
      </nav>

      {/* Tool Page Header */}
      <header className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <span
              className={`w-11 h-11 rounded-xl ${theme.iconBg} ${theme.iconText} border ${theme.softBorder} flex items-center justify-center shrink-0`}
            >
              <ToolIcon name={tool.iconName} className="w-5 h-5" />
            </span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              <span className={`font-mono font-semibold ${theme.accentText}`}>
                {tool.fromFormat} → {tool.toFormat}
              </span>
              <span aria-hidden="true">·</span>
              <Link
                to={`/?category=${tool.category}#tool-directory`}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors"
              >
                {tool.categoryLabel}
              </Link>
              <span aria-hidden="true">·</span>
              <span>
                {tool.supportedInput} to {tool.outputFormat}
              </span>
            </div>
          </div>

          {showHindiSwitch && (
            <div
              data-testid="exam-lang-toggle"
              className="inline-flex items-center gap-1 p-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              role="group"
              aria-label="Exam tool language switch"
            >
              <Languages className="w-3.5 h-3.5 text-zinc-400 ml-1.5 mr-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setExamLang('en')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  examLang === 'en'
                    ? 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                data-testid="exam-lang-hi-btn"
                onClick={() => setExamLang('hi')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  examLang === 'hi'
                    ? 'bg-pink-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                हिंदी
              </button>
            </div>
          )}
        </div>
        <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {displayH1}
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
          {displayDesc}
        </p>
      </header>

      {/* Primary Interactive Working Tool Workspace (Above the Fold) */}
      <section
        aria-label={`${tool.name} workspace`}
        className="fm-workspace rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-5 sm:p-8"
      >
        {renderWorkspace()}

        {!(isWideEditor && tool.slug === 'edit-pdf') && (
          <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck
                className="w-4 h-4 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
              {showHindiSwitch && examLang === 'hi' && examUi
                ? examUi.privacyNote
                : '100% browser-local execution — files are never uploaded to any server.'}
            </span>
            <span className="font-mono tabular-nums">
              Recommended limit: {tool.maxRecommendedSize}
            </span>
          </div>
        )}
      </section>

      {/* Quick Next-Step Redirect Strip */}
      {related.length > 0 && !(isWideEditor && tool.slug === 'edit-pdf') && (
        <div
          aria-label="Quick switch to related tools"
          className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400 px-1"
        >
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
            Next step or switch tool:
          </span>
          {related.slice(0, 4).map((rel) => {
            const relTheme = getCategoryTheme(rel.category);
            return (
              <Link
                key={rel.slug}
                to={`/${rel.slug}`}
                className={`inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300 ${relTheme.titleHoverText} underline underline-offset-4 decoration-zinc-300 dark:decoration-zinc-700 transition-colors`}
              >
                <ToolIcon name={rel.iconName} className={`w-3.5 h-3.5 ${relTheme.iconText}`} />
                {rel.name}
              </Link>
            );
          })}
        </div>
      )}

      {/* SEO / AEO / GEO Rich Original Content Sections */}
      <div className="mt-14 space-y-12">
        {/* AEO Direct Answer Summary */}
        <section
          aria-label="Quick summary"
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-5 sm:p-6"
        >
          <p className={`font-mono text-xs font-semibold ${theme.accentText}`}>
            Quick Answer · {tool.fromFormat} → {tool.toFormat}
          </p>
          <h2 className="mt-1.5 font-display text-lg sm:text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            What does FormatMitra {tool.name} do?
          </h2>
          <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            FormatMitra’s free <strong>{tool.name}</strong> converts {tool.supportedInput} into{' '}
            {tool.outputFormat} entirely inside your web browser without uploading files to any
            remote server. It requires zero registration, adds no watermarks, supports files up to{' '}
            {tool.maxRecommendedSize}, and works on Windows, macOS, Android, and iPhone.
          </p>
        </section>

        {/* 01. How to use */}
        <section>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            How to use {tool.name} online for free
          </h2>
          <ol className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {tool.steps.map((step, idx) => (
              <li
                key={idx}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-5"
              >
                <p className={`font-mono tabular-nums text-xs font-semibold ${theme.accentText}`}>
                  0{idx + 1}.
                </p>
                <p className="mt-1.5 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {step}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* 02. Why FormatMitra + Supported Specifications Table */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Why use FormatMitra for {tool.name}?
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
              {tool.highlights.map((h, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-zinc-400 dark:text-zinc-500 mt-1">
                    0{i + 1}
                  </span>
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] overflow-hidden">
            <div className="px-4 py-3 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Technical Specifications
              </h3>
            </div>
            <dl className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
              <div className="px-4 py-3 flex justify-between gap-4">
                <dt className="text-zinc-500 dark:text-zinc-400">Accepted Input</dt>
                <dd className="text-zinc-900 dark:text-zinc-100 font-medium text-right">
                  {tool.supportedInput}
                </dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-4">
                <dt className="text-zinc-500 dark:text-zinc-400">Output Format</dt>
                <dd className="text-zinc-900 dark:text-zinc-100 font-medium text-right">
                  {tool.outputFormat}
                </dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-4">
                <dt className="text-zinc-500 dark:text-zinc-400">Processing Engine</dt>
                <dd className="text-zinc-900 dark:text-zinc-100 font-medium text-right">
                  100% Local Browser
                </dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-4">
                <dt className="text-zinc-500 dark:text-zinc-400">Recommended Size</dt>
                <dd className="text-zinc-900 dark:text-zinc-100 font-mono tabular-nums text-right">
                  {tool.maxRecommendedSize}
                </dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-4">
                <dt className="text-zinc-500 dark:text-zinc-400">Cost &amp; Registration</dt>
                <dd className="text-emerald-700 dark:text-emerald-400 font-semibold text-right">
                  Free · No Account
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* 03. Frequently Asked Questions (AEO Accordion) */}
        <section>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Frequently asked questions
          </h2>
          <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] divide-y divide-zinc-200 dark:divide-zinc-800">
            {tool.faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors"
                  >
                    <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 04. Related Internal Links */}
        {related.length > 0 && (
          <section>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Related free tools
            </h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {related.map((rel) => {
                const relTheme = getCategoryTheme(rel.category);
                return (
                  <Link
                    key={rel.slug}
                    to={`/${rel.slug}`}
                    className={`group rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-4 ${relTheme.cardHoverBorder} transition-colors flex flex-col justify-between`}
                  >
                    <div>
                      <div className="flex items-center gap-2.5 mb-2.5">
                        <span
                          className={`w-8 h-8 rounded-lg ${relTheme.iconBg} ${relTheme.iconText} ${relTheme.iconHoverBg} ${relTheme.iconHoverText} flex items-center justify-center shrink-0 transition-colors`}
                        >
                          <ToolIcon name={rel.iconName} className="w-4 h-4" />
                        </span>
                        <h3
                          className={`text-sm font-semibold text-zinc-950 dark:text-zinc-100 ${relTheme.titleHoverText} transition-colors`}
                        >
                          {rel.name}
                        </h3>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-2">
                        {rel.shortDesc}
                      </p>
                    </div>
                    <span
                      className={`mt-3 inline-flex items-center gap-1 text-xs font-medium ${relTheme.accentText}`}
                    >
                      Open tool <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
