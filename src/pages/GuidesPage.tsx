import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronRight, ArrowRight } from 'lucide-react';
import { GUIDES, GUIDE_BY_SLUG } from '../data/guides';
import { TOOL_BY_SLUG } from '../data/tools';
import { useSeoMeta } from '../utils/seo';
import { NotFoundPage } from './TrustPages';

export function GuidesIndexPage() {
  useSeoMeta({
    title: 'File Conversion & Exam Upload Guides | FormatMitra',
    description:
      'Original practical guides for compressing PDFs under 100 KB, resizing Indian exam photos & signatures, converting PDF to Word privately, and advanced PDF workflows.',
    path: '/guides',
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-16">
      <div className="max-w-2xl mb-10">
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Guides &amp; Documentation
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Practical File Conversion &amp; Exam Upload Guides
        </h1>
        <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Clear, tested instructions for portal size limits, private browser conversions, duplex
          scanning workflows, and print optimization.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {GUIDES.map((guide) => (
          <Link
            key={guide.slug}
            to={`/guides/${guide.slug}`}
            className="group rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] hover:border-zinc-900 dark:hover:border-zinc-500 overflow-hidden transition-colors flex flex-col"
          >
            <div className="aspect-[4/3] bg-zinc-100 dark:bg-zinc-800 border-b border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <img
                src={guide.image}
                alt={guide.imageAlt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {guide.category} · {guide.readTime} · {guide.publishedDate}
                </p>
                <h2 className="mt-2 font-display text-lg font-semibold text-zinc-950 dark:text-zinc-100 group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-snug">
                  {guide.title}
                </h2>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {guide.excerpt}
                </p>
              </div>
              <p className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-zinc-900 dark:text-zinc-200 group-hover:text-red-600 dark:group-hover:text-red-400">
                Read guide <ArrowRight className="w-3.5 h-3.5" />
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function GuideDetailPage() {
  const { slug } = useParams();
  const guide = slug ? GUIDE_BY_SLUG[slug] : undefined;

  const jsonLd = useMemo(
    () =>
      guide
        ? {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: guide.title,
            description: guide.seoDescription,
            author: { '@type': 'Organization', name: 'FormatMitra' },
            publisher: { '@type': 'Organization', name: 'FormatMitra' },
          }
        : undefined,
    [guide]
  );

  useSeoMeta({
    title: guide?.seoTitle ?? 'Guide Not Found | FormatMitra',
    description: guide?.seoDescription ?? 'Requested guide was not found on FormatMitra.',
    path: guide ? `/guides/${guide.slug}` : '/guides',
    ogType: 'article',
    jsonLd,
    noindex: !guide,
  });

  if (!guide) return <NotFoundPage />;

  const relatedTools = guide.relatedToolSlugs
    .map((s) => TOOL_BY_SLUG[s])
    .filter(Boolean);

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 pb-16">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mb-6"
      >
        <Link to="/" className="hover:text-zinc-950 dark:hover:text-white">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <Link to="/guides" className="hover:text-zinc-950 dark:hover:text-white">
          Guides
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="text-zinc-900 dark:text-zinc-100 font-medium truncate">
          {guide.category}
        </span>
      </nav>

      <header>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {guide.category} · {guide.readTime} · Updated {guide.publishedDate}
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-tight">
          {guide.title}
        </h1>
        <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
          {guide.excerpt}
        </p>
      </header>

      <div className="mt-8 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 aspect-[16/9]">
        <img
          src={guide.image}
          alt={guide.imageAlt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>

      <div className="mt-10 space-y-8">
        {guide.sections.map((sec, idx) => (
          <section key={idx} className="space-y-3">
            <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
              {sec.heading}
            </h2>
            {sec.paragraphs.map((p, pIdx) => (
              <p
                key={pIdx}
                className="text-base text-zinc-700 dark:text-zinc-300 leading-relaxed"
              >
                {p}
              </p>
            ))}
            {sec.bullets && (
              <ul className="space-y-2 pt-1 pl-5 list-disc text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {sec.bullets.map((b, bIdx) => (
                  <li key={bIdx}>{b}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {relatedTools.length > 0 && (
        <aside className="mt-12 pt-8 border-t border-zinc-200 dark:border-zinc-800">
          <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
            Try the tools mentioned in this guide
          </h2>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {relatedTools.map((t) => (
              <Link
                key={t.slug}
                to={`/${t.slug}`}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-4 hover:border-zinc-900 dark:hover:border-zinc-500 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">{t.name}</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {t.outputFormat}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </Link>
            ))}
          </div>
        </aside>
      )}
    </article>
  );
}
