import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  ArrowRight,
  ShieldCheck,
  Zap,
  Lock,
  X,
  Compass,
  Clock,
  Upload,
  Languages,
} from 'lucide-react';
import { TOOL_BY_SLUG, TOOLS, TOOL_CATEGORIES, type ToolCategory } from '../data/tools';
import { GUIDES } from '../data/guides';
import { ToolIcon } from '../components/ToolIcon';
import { useSeoMeta } from '../utils/seo';
import { getCategoryTheme } from '../utils/categoryTheme';
import {
  QUICK_CONVERTER_PATHS,
  getRecentToolSlugs,
  rankToolsForQuery,
} from '../utils/redirects';
import { detectFileDropRecommendations } from '../utils/fileRouting';
import { useAppState } from '../context/AppStateContext';
import { EXAM_HUB_COPY, getExamUiCopy } from '../utils/examLocale';

const EXAM_PRESET_SLUGS = [
  'name-date-on-photo',
  'photo-signature-joiner',
  'compress-pdf-to-100kb',
  'compress-pdf-to-200kb',
  'compress-image-to-20kb',
  'compress-photo-to-50kb',
  'passport-photo-maker',
  'signature-resizer',
];

const START_HERE = [
  { slug: 'pdf-to-word', label: 'PDF to Word', description: 'Edit text from a digital PDF.' },
  { slug: 'compress-pdf', label: 'Compress PDF', description: 'Make a PDF easier to send.' },
  { slug: 'compress-image', label: 'Compress Image', description: 'Shrink a JPG, PNG or WebP.' },
] as const;

const QUICK_START_ITEMS = [
  { slug: 'edit-pdf', label: 'Edit PDF' },
  { slug: 'name-date-on-photo', label: 'Name & Date Photo' },
  { slug: 'image-to-text-ocr', label: 'Image to Text OCR' },
  { slug: 'resume-builder', label: 'Resume Builder' },
  { slug: 'invoice-generator', label: 'GST Invoice PDF' },
  { slug: 'bulk-image-converter', label: 'Bulk 20+ Images' },
];

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { examLang, setExamLang, queueFilesForTool } = useAppState();
  const initialCategory = (searchParams.get('category') as 'all' | ToolCategory) || 'all';
  const [activeCategory, setActiveCategory] = useState<'all' | ToolCategory>(
    TOOL_CATEGORIES.some((c) => c.id === initialCategory) ? initialCategory : 'all'
  );
  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  // Drop-Any-File Auto-Router state
  const dropInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingAny, setIsDraggingAny] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);

  // Instant 2-click "I have -> I want" guided redirect finder
  const [sourceGroupId, setSourceGroupId] = useState(QUICK_CONVERTER_PATHS[0].id);
  const activeSourceGroup = useMemo(
    () => QUICK_CONVERTER_PATHS.find((g) => g.id === sourceGroupId) ?? QUICK_CONVERTER_PATHS[0],
    [sourceGroupId]
  );
  const [targetSlug, setTargetSlug] = useState(QUICK_CONVERTER_PATHS[0].targets[0].slug);

  // Recent tools remembered locally for returning users
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);

  useEffect(() => {
    setRecentSlugs(getRecentToolSlugs());
  }, []);

  useEffect(() => {
    const paramCat = searchParams.get('category') as 'all' | ToolCategory | null;
    if (paramCat && TOOL_CATEGORIES.some((c) => c.id === paramCat)) {
      setActiveCategory(paramCat);
    } else if (!paramCat) {
      setActiveCategory('all');
    }
    const paramQ = searchParams.get('q');
    if (paramQ !== null) {
      setQuery(paramQ);
    }
  }, [searchParams]);

  // Keep targetSlug synced whenever source format family changes
  useEffect(() => {
    if (!activeSourceGroup.targets.some((t) => t.slug === targetSlug)) {
      setTargetSlug(activeSourceGroup.targets[0].slug);
    }
  }, [activeSourceGroup, targetSlug]);

  // Close instant search suggestions on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const homeJsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'FormatMitra',
      url: 'https://formatmitra.dpdns.org/',
      description: `${TOOLS.length} free browser-local PDF, OCR, exam photo, document builder, bulk converter, image, spreadsheet, audio, and video tools with zero file uploads.`,
      potentialAction: {
        '@type': 'SearchAction',
        target: 'https://formatmitra.dpdns.org/?q={search_term_string}',
        'query-input': 'required name=search_term_string',
      },
    }),
    []
  );

  useSeoMeta({
    title: `FormatMitra – ${TOOLS.length} Free Private PDF, Exam, OCR & File Tools`,
    description:
      'Convert PDF, Word, Excel, run browser OCR, create exam photos, ATS resumes, GST invoices, and batch convert 20+ images offline in your browser. 100% free with zero uploads.',
    path: '/',
    jsonLd: homeJsonLd,
  });

  const dropDetection = useMemo(
    () => (droppedFiles.length > 0 ? detectFileDropRecommendations(droppedFiles) : null),
    [droppedFiles]
  );

  const handleIncomingAnyFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setDroppedFiles(Array.from(list));
    if (dropInputRef.current) dropInputRef.current.value = '';
  };

  const handleLaunchDroppedTool = (slug: string) => {
    if (droppedFiles.length === 0) return;
    queueFilesForTool(slug, droppedFiles, 'Homepage Smart Drop');
    navigate(`/${slug}`);
  };

  const instantSuggestions = useMemo(() => rankToolsForQuery(query, 6), [query]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      const catMatch = activeCategory === 'all' || tool.category === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.shortDesc.toLowerCase().includes(q) ||
        tool.primaryKeyword.toLowerCase().includes(q) ||
        tool.categoryLabel.toLowerCase().includes(q) ||
        tool.fromFormat.toLowerCase().includes(q) ||
        tool.toFormat.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, query]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: TOOLS.length };
    for (const t of TOOLS) {
      counts[t.category] = (counts[t.category] || 0) + 1;
    }
    return counts;
  }, []);

  const examTools = useMemo(
    () =>
      EXAM_PRESET_SLUGS.map((slug) => TOOL_BY_SLUG[slug]).filter(
        (t): t is NonNullable<typeof t> => Boolean(t)
      ),
    []
  );

  const quickStartTools = useMemo(
    () =>
      QUICK_START_ITEMS.map((item) => ({
        label: item.label,
        tool: TOOL_BY_SLUG[item.slug],
      })).filter((x): x is { label: string; tool: NonNullable<typeof x.tool> } => Boolean(x.tool)),
    []
  );

  const recentTools = useMemo(
    () => recentSlugs.map((s) => TOOL_BY_SLUG[s]).filter(Boolean),
    [recentSlugs]
  );

  const selectCategory = (cat: 'all' | ToolCategory) => {
    setActiveCategory(cat);
    if (cat === 'all') {
      searchParams.delete('category');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ category: cat }, { replace: true });
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (instantSuggestions.length > 0) {
      setSearchFocused(false);
      navigate(`/${instantSuggestions[0].slug}`);
    } else if (query.trim()) {
      document.getElementById('tool-directory')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleQuickFinderGo = (e: FormEvent) => {
    e.preventDefault();
    if (targetSlug) {
      navigate(`/${targetSlug}`);
    }
  };

  const examHubStrings = EXAM_HUB_COPY[examLang];

  return (
    <div>
      {/* Hero Section: Balanced 2-Column Split — Left Search + Smart Drop, Right Guided Redirect Finder */}
      <section className="fm-hero bg-white dark:bg-[#0F1524] border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-14 sm:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Column: Headline + Search + Drop-Any-File Auto-Router */}
            <div className="lg:col-span-7 flex flex-col justify-between">
              <div>
                <p className="fm-kicker text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {TOOLS.length} free utilities · PDF, OCR, Exam Pack, Resume &amp; Invoice, Bulk Batch · Zero uploads
                </p>
                <h1 className="mt-3 font-display text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.08]">
                  Convert and compress files privately.
                </h1>
                <p className="mt-4 text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                  Turn a PDF into Word, shrink a photo or prepare documents for a form. Your files stay on your device.
                </p>

                <nav aria-label="Start with a file tool" className="mt-5 max-w-xl">
                  <ul className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2">
                    {START_HERE.map((item) => (
                      <li key={item.slug}>
                        <Link
                          to={`/${item.slug}`}
                          className="fm-secondary group flex h-full items-start justify-between gap-1.5 rounded-xl border px-3 py-2.5"
                        >
                          <div>
                            <span className="block text-sm font-semibold">{item.label}</span>
                            <span className="fm-muted-copy mt-0.5 block text-xs leading-snug">{item.description}</span>
                          </div>
                          <ArrowRight className="fm-muted-copy mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>

                {/* Instant Jump Search Bar with Live Dropdown Suggestions */}
                <form
                  onSubmit={handleSearchSubmit}
                  className="mt-6 max-w-xl"
                  role="search"
                >
                  <label htmlFor="home-tool-search" className="sr-only">
                    Search across {TOOLS.length} free file tools
                  </label>
                  <div ref={searchWrapRef} className="relative">
                    <Search
                      className="w-5 h-5 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="home-tool-search"
                      data-testid="home-tool-search"
                      type="search"
                      autoComplete="off"
                      value={query}
                      onFocus={() => setSearchFocused(true)}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setSearchFocused(true);
                      }}
                      placeholder="Search 81 tools (e.g. ocr, resume, 100kb)..."
                      className="w-full h-12 pl-12 pr-24 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-[#FAFAFA] dark:bg-zinc-900 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:bg-white dark:focus:bg-zinc-950 focus:border-zinc-950 dark:focus:border-zinc-400 transition-colors"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      {query && (
                        <button
                          type="button"
                          onClick={() => setQuery('')}
                          aria-label="Clear search query"
                          className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 rounded-lg hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap"
                      >
                        Go
                      </button>
                    </div>

                    {/* Instant Click-to-Redirect Suggestions Panel */}
                    {searchFocused && query.trim().length > 0 && (
                      <div
                        data-testid="instant-search-dropdown"
                        className="absolute left-0 right-0 top-full mt-2 z-30 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl overflow-hidden"
                      >
                        {instantSuggestions.length > 0 ? (
                          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                            {instantSuggestions.map((tool, idx) => {
                              const theme = getCategoryTheme(tool.category);
                              return (
                                <Link
                                  key={tool.slug}
                                  to={`/${tool.slug}`}
                                  onClick={() => setSearchFocused(false)}
                                  className="group flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 transition-colors"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span
                                      className={`w-8 h-8 rounded-lg ${theme.iconBg} ${theme.iconText} flex items-center justify-center shrink-0`}
                                    >
                                      <ToolIcon name={tool.iconName} className="w-4 h-4" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                                        {tool.name}
                                      </p>
                                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                        {tool.fromFormat} → {tool.toFormat} · {tool.categoryLabel}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-white inline-flex items-center gap-1 shrink-0">
                                    {idx === 0 ? 'Enter' : 'Open'}
                                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="px-4 py-4 text-sm text-zinc-600 dark:text-zinc-400">
                            No direct match for "{query}". Try PDF, OCR, Resume, Invoice, 100 KB, or Bulk.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </form>

                {/* Drop-Any-File Auto-Router Bar */}
                <div
                  data-testid="home-drop-any-file"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingAny(true);
                  }}
                  onDragLeave={() => setIsDraggingAny(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingAny(false);
                    handleIncomingAnyFiles(e.dataTransfer.files);
                  }}
                  className={`mt-4 max-w-xl rounded-xl border border-dashed transition-colors p-3.5 sm:p-4 ${
                    isDraggingAny
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-zinc-300 dark:border-zinc-700 bg-[#FAFAFA] dark:bg-zinc-900/60 hover:border-blue-400 dark:hover:border-blue-600'
                  }`}
                >
                  <input
                    ref={dropInputRef}
                    id="home-any-file-input"
                    data-testid="home-any-file-input"
                    type="file"
                    multiple
                    onChange={(e) => handleIncomingAnyFiles(e.target.files)}
                    className="sr-only"
                  />

                  {!dropDetection ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                          <Upload className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Drop any file here to auto-open matching tools
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            PDF, JPG/PNG/WebP, Word, Excel, CSV, JSON, Audio or Video — carries straight in.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => dropInputRef.current?.click()}
                        className="px-3.5 py-2 text-xs font-semibold fm-secondary border rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        Choose File(s)
                      </button>
                    </div>
                  ) : (
                    <div data-testid="home-drop-recommendations" className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          Detected: <span className="text-blue-700 dark:text-blue-400">{dropDetection.summary}</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setDroppedFiles([])}
                          className="text-xs text-zinc-500 hover:text-red-600 dark:hover:text-red-400 font-medium"
                        >
                          Clear
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {dropDetection.recommendations.map((rec) => {
                          const targetTool = TOOL_BY_SLUG[rec.slug];
                          if (!targetTool) return null;
                          const theme = getCategoryTheme(targetTool.category);
                          return (
                            <button
                              key={rec.slug}
                              type="button"
                              data-testid={`drop-rec-${rec.slug}`}
                              onClick={() => handleLaunchDroppedTool(rec.slug)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 ${theme.cardHoverBorder} text-xs font-semibold text-zinc-900 dark:text-zinc-100 transition-colors`}
                            >
                              <ToolIcon name={targetTool.iconName} className={`w-3.5 h-3.5 ${theme.iconText}`} />
                              <span>{rec.label}</span>
                              <ArrowRight className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Recent Tools Strip (Returning Users) or Popular Quick Redirects */}
                <div className="mt-4 space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
                  {recentTools.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                      <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300">
                        <Clock className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                        Recent:
                      </span>
                      {recentTools.map((tool) => (
                        <Link
                          key={tool.slug}
                          to={`/${tool.slug}`}
                          className="text-zinc-800 dark:text-zinc-200 font-medium hover:text-blue-600 dark:hover:text-blue-400 underline underline-offset-4 decoration-zinc-300 dark:decoration-zinc-700 transition-colors"
                        >
                          {tool.name}
                        </Link>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                    <span>Popular:</span>
                    {[
                      { slug: 'name-date-on-photo', label: 'Name & Date Photo', hover: 'hover:text-pink-700 dark:hover:text-pink-400' },
                      { slug: 'image-to-text-ocr', label: 'Image OCR', hover: 'hover:text-indigo-700 dark:hover:text-indigo-400' },
                      { slug: 'resume-builder', label: 'Resume Builder', hover: 'hover:text-indigo-700 dark:hover:text-indigo-400' },
                      { slug: 'compress-pdf-to-100kb', label: 'PDF to 100 KB', hover: 'hover:text-emerald-700 dark:hover:text-emerald-400' },
                      { slug: 'edit-pdf', label: 'Edit PDF', hover: 'hover:text-violet-700 dark:hover:text-violet-400' },
                    ].map((item) => (
                      <Link
                        key={item.slug}
                        to={`/${item.slug}`}
                        className={`text-zinc-700 dark:text-zinc-300 ${item.hover} underline underline-offset-4 decoration-zinc-300 dark:decoration-zinc-700 transition-colors`}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              {/* Clean 3-Step First-Time Visitor Orientation Strip */}
              <div className="mt-7 pt-5 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-3 gap-4 max-w-xl">
                {[
                  { step: '01', color: 'text-blue-600 dark:text-blue-400', title: 'Drop or pick', desc: 'Auto-matches any file type' },
                  { step: '02', color: 'text-violet-600 dark:text-violet-400', title: 'Runs locally', desc: 'Stays 100% on your device' },
                  { step: '03', color: 'text-emerald-600 dark:text-emerald-400', title: 'Save or chain', desc: 'Send straight to next tool' },
                ].map((item) => (
                  <div key={item.step}>
                    <p className={`font-mono text-xs font-bold ${item.color}`}>{item.step}.</p>
                    <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100 mt-0.5">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Guided 2-Click Instant Redirect Finder for New Visitors */}
            <div className="lg:col-span-5 flex flex-col">
              <div
                data-testid="quick-converter-finder"
                className="fm-finder flex-1 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-zinc-900/70 p-5 sm:p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
                    <Compass className="w-4 h-4" aria-hidden="true" />
                    <span>Quick Tool Finder</span>
                  </div>
                  <h2 className="mt-1.5 font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
                    Not sure which tool to pick?
                  </h2>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    Choose your file type and goal—we’ll jump you straight to the exact tool.
                  </p>

                  <form onSubmit={handleQuickFinderGo} className="mt-4 space-y-3">
                    <div>
                      <label
                        htmlFor="finder-source-format"
                        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                      >
                        1. What file do you have?
                      </label>
                      <select
                        id="finder-source-format"
                        data-testid="finder-source-select"
                        value={sourceGroupId}
                        onChange={(e) => setSourceGroupId(e.target.value)}
                        className="w-full h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-950 dark:text-zinc-100 focus:border-blue-600 focus:outline-none"
                      >
                        {QUICK_CONVERTER_PATHS.map((group) => (
                          <option key={group.id} value={group.id}>
                            {group.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="finder-target-action"
                        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                      >
                        2. What do you want to do?
                      </label>
                      <select
                        id="finder-target-action"
                        data-testid="finder-target-select"
                        value={targetSlug}
                        onChange={(e) => setTargetSlug(e.target.value)}
                        className="w-full h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-950 dark:text-zinc-100 focus:border-blue-600 focus:outline-none"
                      >
                        {activeSourceGroup.targets.map((opt) => (
                          <option key={opt.slug} value={opt.slug}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="submit"
                      data-testid="finder-go-btn"
                      className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg fm-primary text-sm font-semibold transition-colors"
                    >
                      Open Matching Tool
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </form>
                </div>

                {/* Fast 1-Click Color-Coded Launchers for Top 6 Tasks */}
                <div className="mt-5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-2.5">
                    Featured shortcuts
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {quickStartTools.map(({ label, tool }) => {
                      const theme = getCategoryTheme(tool.category);
                      return (
                        <Link
                          key={tool.slug}
                          to={`/${tool.slug}`}
                          className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 ${theme.cardHoverBorder} transition-colors min-w-0`}
                        >
                          <span
                            className={`w-6 h-6 rounded-md ${theme.iconBg} ${theme.iconText} ${theme.iconHoverBg} ${theme.iconHoverText} flex items-center justify-center shrink-0 transition-colors`}
                          >
                            <ToolIcon name={tool.iconName} className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap truncate">
                            {label}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column verifiable capability strip */}
          <div className="mt-10 pt-8 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
            <div>
              <p className="font-mono tabular-nums text-xl font-bold text-blue-700 dark:text-blue-400">
                {TOOLS.length}
              </p>
              <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">Color-organized tools</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400">
                0 KB
              </p>
              <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">Sent to remote servers</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-bold text-violet-700 dark:text-violet-400">
                ₹0
              </p>
              <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">No subscriptions or paywalls</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-bold text-amber-700 dark:text-amber-400">
                100%
              </p>
              <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">Installable offline PWA</p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Tool Directory with Color-Coded Category Tabs & Cards */}
      <section id="tool-directory" className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Complete Tool Directory
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Color-coded by task family so you can spot PDF, OCR, Builders, Bulk, Exam, and Media tools at a glance.
            </p>
          </div>
          <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            Showing {filteredTools.length} of {TOOLS.length} tools
          </p>
        </div>

        {/* Interactive Category Segmented Buttons */}
        <div
          role="tablist"
          aria-label="Filter tools by category"
          className="flex items-center gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-2 sm:pb-0 mb-8"
        >
          {TOOL_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            const catTheme = cat.id === 'all' ? null : getCategoryTheme(cat.id);
            const activeStyle = catTheme
              ? `${catTheme.tabActiveBg} ${catTheme.tabActiveBorder}`
              : 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-950 dark:border-zinc-100';
            const inactiveStyle = catTheme
              ? `bg-white dark:bg-[#0F1524] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 ${catTheme.cardHoverBorder} hover:text-zinc-950 dark:hover:text-white`
              : 'bg-white dark:bg-[#0F1524] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 hover:text-zinc-950 dark:hover:text-white';

            return (
              <button
                key={cat.id}
                role="tab"
                type="button"
                aria-selected={active}
                data-testid={`category-tab-${cat.id}`}
                onClick={() => selectCategory(cat.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  active ? activeStyle : inactiveStyle
                }`}
              >
                <span>{cat.label}</span>
                {cat.id !== 'all' && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      active ? 'opacity-85' : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {categoryCounts[cat.id] || 0}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {filteredTools.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-10 text-center">
            <p className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              No tools matched "{query}"
            </p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Try searching for PDF, OCR, Resume, Invoice, 100 KB, Passport, Signature, or Bulk.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                selectCategory('all');
              }}
              className="mt-4 px-4 py-2 text-sm font-medium text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 rounded-lg hover:bg-zinc-800"
            >
              Show All {TOOLS.length} Tools
            </button>
          </div>
        ) : (
          <div
            data-testid="tool-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
          >
            {filteredTools.map((tool) => {
              const theme = getCategoryTheme(tool.category);
              return (
                <Link
                  key={tool.slug}
                  to={`/${tool.slug}`}
                  data-testid={`tool-card-${tool.slug}`}
                  className={`group rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-5 ${theme.cardHoverBorder} hover:shadow-sm transition-all duration-150 flex flex-col justify-between`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3.5">
                      <span
                        className={`w-10 h-10 rounded-lg ${theme.iconBg} ${theme.iconText} ${theme.iconHoverBg} ${theme.iconHoverText} flex items-center justify-center transition-colors`}
                      >
                        <ToolIcon name={tool.iconName} className="w-5 h-5" />
                      </span>
                      <span className="font-mono text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        {tool.fromFormat} → {tool.toFormat}
                      </span>
                    </div>
                    <h3
                      className={`font-display text-base font-semibold text-zinc-950 dark:text-zinc-100 ${theme.titleHoverText} transition-colors`}
                    >
                      {tool.name}
                    </h3>
                    <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-2">
                      {tool.shortDesc}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                    <span className={`truncate font-medium ${theme.accentText}`}>
                      {tool.categoryLabel}
                    </span>
                    <ArrowRight
                      className={`w-3.5 h-3.5 text-zinc-400 ${theme.titleHoverText} group-hover:translate-x-0.5 transition-transform shrink-0`}
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Dedicated Indian Exam & Government Portal Presets (with EN | हिंदी Toggle) */}
      <section className="bg-white dark:bg-[#0F1524] border-y border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-pink-600 dark:text-pink-400">
                {examHubStrings.kicker}
              </p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                {examHubStrings.heading}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {examHubStrings.subheading}
              </p>
            </div>

            <div
              data-testid="home-exam-lang-toggle"
              className="inline-flex items-center gap-1 p-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-[#FAFAFA] dark:bg-zinc-900 shrink-0 self-start sm:self-end"
              role="group"
              aria-label="Exam presets language switch"
            >
              <Languages className="w-3.5 h-3.5 text-zinc-400 ml-1.5 mr-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setExamLang('en')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  examLang === 'en'
                    ? 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-300'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setExamLang('hi')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  examLang === 'hi' ? 'bg-pink-600 text-white' : 'text-zinc-600 dark:text-zinc-300'
                }`}
              >
                हिंदी
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {examTools.map((tool, i) => {
              const theme = getCategoryTheme(tool.category);
              const localized = examLang === 'hi' ? getExamUiCopy('hi', tool.slug) : null;
              return (
                <Link
                  key={tool.slug}
                  to={`/${tool.slug}`}
                  className={`fm-tool-card group rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-zinc-900/60 hover:bg-white dark:hover:bg-zinc-900 ${theme.cardHoverBorder} p-5 transition-colors`}
                >
                  <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 mb-3">
                    <span
                      className={`w-8 h-8 rounded-lg ${theme.iconBg} ${theme.iconText} ${theme.iconHoverBg} ${theme.iconHoverText} flex items-center justify-center transition-colors`}
                    >
                      <ToolIcon name={tool.iconName} className="w-4 h-4" />
                    </span>
                    <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      0{i + 1} · {tool.outputFormat}
                    </span>
                  </div>
                  <h3
                    className={`font-display text-base font-semibold text-zinc-950 dark:text-zinc-100 ${theme.titleHoverText} transition-colors`}
                  >
                    {localized?.title ?? tool.name}
                  </h3>
                  <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-2">
                    {localized?.subtitle ?? tool.shortDesc}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Browser-Local Privacy Architecture Proof (2-Column Balanced Split) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div>
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Privacy Architecture
              </p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Why browser-local processing beats cloud converters
              </h2>
              <p className="mt-3 text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Most free PDF sites upload your bank statements, resumes, and signed agreements to
                remote servers. FormatMitra executes PDF-lib, PDF.js, Tesseract OCR, Canvas, and Web
                Audio engines directly inside your browser tab.
              </p>
            </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-t border-b border-zinc-200 dark:border-zinc-800">
              {[
                {
                  Icon: ShieldCheck,
                  color: 'text-emerald-700 dark:text-emerald-400',
                  title: 'Zero file transfer risk',
                  body: 'Documents remain in local device memory and vanish immediately when you close the tab.',
                },
                {
                  Icon: Zap,
                  color: 'text-amber-600 dark:text-amber-400',
                  title: 'Instant & works offline',
                  body: 'Install FormatMitra as an offline PWA app and process exam photos or PDFs even without internet.',
                },
                {
                  Icon: Lock,
                  color: 'text-blue-600 dark:text-blue-400',
                  title: 'No accounts or paywalls',
                  body: `All ${TOOLS.length} PDF, OCR, builder, bulk, image, and media tools stay completely free without watermarks or daily locks.`,
                },
              ].map(({ Icon, color, title, body }) => (
                <div key={title} className="py-4 flex items-start gap-3.5">
                  <Icon className={`w-5 h-5 ${color} shrink-0 mt-0.5`} aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      {title}
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-100 dark:bg-zinc-900">
              <img
                src="/src/assets/images/privacy_local_workspace_1796733055899.jpg"
                alt="Minimalist desk workspace with paper documents and aluminum laptop in natural light"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Practical Guides Preview */}
      <section className="bg-white dark:bg-[#0F1524] border-t border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                File Conversion &amp; Exam Upload Guides
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                Practical walkthroughs for portal limits, duplex scanning, and private document workflows.
              </p>
            </div>
            <Link
              to="/guides"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 transition-colors whitespace-nowrap"
            >
              Read all guides
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {GUIDES.slice(0, 3).map((guide) => (
              <Link
                key={guide.slug}
                to={`/guides/${guide.slug}`}
                className="group rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-zinc-900/60 hover:bg-white dark:hover:bg-zinc-900 hover:border-blue-400 dark:hover:border-blue-600 overflow-hidden transition-colors flex flex-col"
              >
                <div className="aspect-[4/3] bg-zinc-100 dark:bg-zinc-800 overflow-hidden border-b border-zinc-200 dark:border-zinc-800">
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
                      {guide.category} · {guide.readTime}
                    </p>
                    <h3 className="mt-2 font-display text-base font-semibold text-zinc-950 dark:text-zinc-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors leading-snug">
                      {guide.title}
                    </h3>
                    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-3">
                      {guide.excerpt}
                    </p>
                  </div>
                  <p className="mt-4 text-xs font-semibold text-blue-700 dark:text-blue-400">
                    Read guide →
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
