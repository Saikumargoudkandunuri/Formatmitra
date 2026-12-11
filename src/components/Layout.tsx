import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, Menu, Moon, Sun, X } from 'lucide-react';
import {
  CONVERT_FILES_MENU_COLUMNS,
  EXAM_IMAGE_MENU_SLUGS,
  PDF_TOOLS_MENU_COLUMNS,
  TOOL_BY_SLUG,
  TOOLS,
  type ToolSpec,
} from '../data/tools';
import { ToolIcon } from './ToolIcon';
import { getCategoryTheme } from '../utils/categoryTheme';
import { useAppState } from '../context/AppStateContext';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';

type DesktopMenuKey = 'convert' | 'pdf' | 'exam' | null;

function SubmenuToolLink({
  tool,
  onSelect,
}: {
  tool: ToolSpec;
  onSelect: () => void;
}) {
  const theme = getCategoryTheme(tool.category);
  return (
    <Link
      to={`/${tool.slug}`}
      onClick={onSelect}
      className="group flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800/80 transition-colors"
    >
      <span
        className={`w-7 h-7 rounded-md ${theme.iconBg} ${theme.iconText} ${theme.iconHoverBg} ${theme.iconHoverText} flex items-center justify-center shrink-0 transition-colors`}
      >
        <ToolIcon name={tool.iconName} className="w-3.5 h-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block text-xs font-semibold text-zinc-900 dark:text-zinc-100 ${theme.titleHoverText} truncate transition-colors`}
        >
          {tool.name}
        </span>
        <span className="block font-mono text-[10px] tracking-tight text-zinc-500 dark:text-zinc-400">
          {tool.fromFormat} → {tool.toFormat}
        </span>
      </span>
    </Link>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [openMenu, setOpenMenu] = useState<DesktopMenuKey>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState<'convert' | 'pdf' | 'exam' | null>('convert');
  const headerRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useAppState();

  // Close menus whenever route changes
  useEffect(() => {
    setOpenMenu(null);
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  // Close desktop dropdown on outside click or Escape key
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleBrowseTools = () => {
    setOpenMenu(null);
    setMobileMenuOpen(false);
    if (window.location.pathname === '/') {
      const el = document.getElementById('tool-directory');
      el?.scrollIntoView({ behavior: 'smooth' });
      const input = document.getElementById('home-tool-search') as HTMLInputElement | null;
      input?.focus();
    } else {
      navigate('/#tool-directory');
    }
  };

  const toggleDesktopMenu = (key: Exclude<DesktopMenuKey, null>) => {
    setOpenMenu((prev) => (prev === key ? null : key));
  };

  const resolveTools = (slugs: string[]) =>
    slugs.map((s) => TOOL_BY_SLUG[s]).filter((t): t is ToolSpec => Boolean(t));

  return (
    <div className="fm-app min-h-screen flex flex-col bg-[#FAFAFA] dark:bg-[#0B0F19] text-[#09090B] dark:text-[#F3F4F6] transition-colors duration-150">
      {/* Exact 3-Zone Top Bar Contract with Interactive Mega-Menu Submenus */}
      <header
        ref={headerRef}
        className="fm-header sticky top-0 z-40 bg-white/95 dark:bg-[#0F1524]/95 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Single brand wordmark */}
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap shrink-0"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect
                x="2"
                y="2"
                width="20"
                height="20"
                rx="5"
                fill={theme === 'dark' ? '#1E293B' : '#09090B'}
              />
              <path
                d="M7 7.5H16.5M7 12H14M7 16.5H11"
                stroke="#FAFAFA"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <circle cx="16.5" cy="16.5" r="2.2" fill="#DC2626" />
            </svg>
            FormatMitra
          </Link>

          {/* Zone 2: 5 concise single-line navigation items with dropdown submenus */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium text-zinc-700 dark:text-zinc-300"
          >
            <button
              type="button"
              data-testid="nav-convert-files-btn"
              aria-expanded={openMenu === 'convert'}
              aria-haspopup="true"
              onClick={() => toggleDesktopMenu('convert')}
              className={`inline-flex items-center gap-1 py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'convert'
                  ? 'text-red-600 dark:text-red-400'
                  : 'hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              Convert Files
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openMenu === 'convert'
                    ? 'rotate-180 text-red-600 dark:text-red-400'
                    : 'text-zinc-400'
                }`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              data-testid="nav-pdf-tools-btn"
              aria-expanded={openMenu === 'pdf'}
              aria-haspopup="true"
              onClick={() => toggleDesktopMenu('pdf')}
              className={`inline-flex items-center gap-1 py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'pdf'
                  ? 'text-red-600 dark:text-red-400'
                  : 'hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              PDF Tools
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openMenu === 'pdf'
                    ? 'rotate-180 text-red-600 dark:text-red-400'
                    : 'text-zinc-400'
                }`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              data-testid="nav-exam-image-btn"
              aria-expanded={openMenu === 'exam'}
              aria-haspopup="true"
              onClick={() => toggleDesktopMenu('exam')}
              className={`inline-flex items-center gap-1 py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'exam'
                  ? 'text-red-600 dark:text-red-400'
                  : 'hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              Image &amp; Exam
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openMenu === 'exam'
                    ? 'rotate-180 text-red-600 dark:text-red-400'
                    : 'text-zinc-400'
                }`}
                aria-hidden="true"
              />
            </button>

            <Link
              to="/guides"
              className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Guides
            </Link>

            <Link
              to="/about"
              className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              About
            </Link>
          </nav>

          {/* Zone 3: Theme Toggle + Install PWA + Primary CTA + Mobile menu button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-zinc-700" aria-hidden="true" />
              )}
            </button>

            <div className="hidden lg:block">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              onClick={handleBrowseTools}
              className="hidden sm:inline-flex items-center justify-center px-3.5 py-2 text-sm font-medium text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 rounded-lg hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
            >
              All {TOOLS.length} Tools
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Desktop Submenu Panel: Convert Files */}
        {openMenu === 'convert' && (
          <div
            data-testid="mega-menu-convert"
            role="region"
            aria-label="Convert Files submenu"
            className="hidden md:block absolute left-0 right-0 top-full bg-white dark:bg-[#0F1524] border-b border-zinc-200 dark:border-zinc-800 shadow-lg"
          >
            <div className="max-w-6xl mx-auto px-6 py-6">
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-zinc-100 dark:border-zinc-800">
                <div>
                  <p className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                    All File Conversions, OCR &amp; Builders — 100% Browser-Local
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Pick any source → target conversion below. Every tool runs on its own dedicated URL with zero uploads.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBrowseTools}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 hover:text-red-700 whitespace-nowrap"
                >
                  Browse all {TOOLS.length} tools
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-6 max-h-[68vh] overflow-y-auto pr-1">
                {CONVERT_FILES_MENU_COLUMNS.map((col) => (
                  <div key={col.heading}>
                    <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-2">
                      {col.heading}
                    </p>
                    <div className="space-y-0.5">
                      {resolveTools(col.slugs).map((tool) => (
                        <SubmenuToolLink
                          key={tool.slug}
                          tool={tool}
                          onSelect={() => setOpenMenu(null)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Desktop Submenu Panel: PDF Tools */}
        {openMenu === 'pdf' && (
          <div
            data-testid="mega-menu-pdf"
            role="region"
            aria-label="PDF Tools submenu"
            className="hidden md:block absolute left-0 right-0 top-full bg-white dark:bg-[#0F1524] border-b border-zinc-200 dark:border-zinc-800 shadow-lg"
          >
            <div className="max-w-6xl mx-auto px-6 py-6">
              <div className="grid grid-cols-3 gap-6 max-h-[68vh] overflow-y-auto pr-1">
                {PDF_TOOLS_MENU_COLUMNS.map((col) => (
                  <div key={col.heading}>
                    <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-2">
                      {col.heading}
                    </p>
                    <div className="space-y-0.5">
                      {resolveTools(col.slugs).map((tool) => (
                        <SubmenuToolLink
                          key={tool.slug}
                          tool={tool}
                          onSelect={() => setOpenMenu(null)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Desktop Submenu Panel: Image & Exam Presets */}
        {openMenu === 'exam' && (
          <div
            data-testid="mega-menu-exam"
            role="region"
            aria-label="Image and Exam Tools submenu"
            className="hidden md:block absolute left-0 right-0 top-full bg-white dark:bg-[#0F1524] border-b border-zinc-200 dark:border-zinc-800 shadow-lg"
          >
            <div className="max-w-6xl mx-auto px-6 py-6">
              <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-3">
                Indian Exam Portal Presets &amp; Image Utilities (SSC · UPSC · IBPS · PAN)
              </p>
              <div className="grid grid-cols-3 gap-2">
                {resolveTools(EXAM_IMAGE_MENU_SLUGS).map((tool) => (
                  <SubmenuToolLink
                    key={tool.slug}
                    tool={tool}
                    onSelect={() => setOpenMenu(null)}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mobile Drawer with Expandable Submenus */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] px-4 py-4 max-h-[82vh] overflow-y-auto space-y-2"
          >
            <div className="pb-2 flex items-center justify-between gap-2">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={handleBrowseTools}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 rounded-lg"
              >
                All {TOOLS.length} Tools
              </button>
            </div>

            {/* Mobile Convert Files Accordion */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <button
                type="button"
                aria-expanded={mobileSection === 'convert'}
                onClick={() => setMobileSection((s) => (s === 'convert' ? null : 'convert'))}
                className="w-full px-3.5 py-3 flex items-center justify-between text-sm font-semibold text-zinc-950 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-900"
              >
                <span>Convert, OCR &amp; Builders</span>
                <ChevronDown
                  className={`w-4 h-4 text-zinc-500 transition-transform ${
                    mobileSection === 'convert' ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {mobileSection === 'convert' && (
                <div className="p-2.5 space-y-3 bg-white dark:bg-[#0F1524]">
                  {CONVERT_FILES_MENU_COLUMNS.map((col) => (
                    <div key={col.heading}>
                      <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1">
                        {col.heading}
                      </p>
                      <div className="grid grid-cols-1 gap-0.5">
                        {resolveTools(col.slugs).map((tool) => (
                          <SubmenuToolLink
                            key={tool.slug}
                            tool={tool}
                            onSelect={() => setMobileMenuOpen(false)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile PDF Tools Accordion */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <button
                type="button"
                aria-expanded={mobileSection === 'pdf'}
                onClick={() => setMobileSection((s) => (s === 'pdf' ? null : 'pdf'))}
                className="w-full px-3.5 py-3 flex items-center justify-between text-sm font-semibold text-zinc-950 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-900"
              >
                <span>PDF Tools</span>
                <ChevronDown
                  className={`w-4 h-4 text-zinc-500 transition-transform ${
                    mobileSection === 'pdf' ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {mobileSection === 'pdf' && (
                <div className="p-2.5 space-y-3 bg-white dark:bg-[#0F1524]">
                  {PDF_TOOLS_MENU_COLUMNS.map((col) => (
                    <div key={col.heading}>
                      <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1">
                        {col.heading}
                      </p>
                      <div className="grid grid-cols-1 gap-0.5">
                        {resolveTools(col.slugs).map((tool) => (
                          <SubmenuToolLink
                            key={tool.slug}
                            tool={tool}
                            onSelect={() => setMobileMenuOpen(false)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Image & Exam Accordion */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <button
                type="button"
                aria-expanded={mobileSection === 'exam'}
                onClick={() => setMobileSection((s) => (s === 'exam' ? null : 'exam'))}
                className="w-full px-3.5 py-3 flex items-center justify-between text-sm font-semibold text-zinc-950 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-900"
              >
                <span>Image &amp; Exam Presets</span>
                <ChevronDown
                  className={`w-4 h-4 text-zinc-500 transition-transform ${
                    mobileSection === 'exam' ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {mobileSection === 'exam' && (
                <div className="p-2.5 grid grid-cols-1 gap-0.5 bg-white dark:bg-[#0F1524]">
                  {resolveTools(EXAM_IMAGE_MENU_SLUGS).map((tool) => (
                    <SubmenuToolLink
                      key={tool.slug}
                      tool={tool}
                      onSelect={() => setMobileMenuOpen(false)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-3 gap-2">
              {[
                { to: '/guides', label: 'Guides' },
                { to: '/about', label: 'About' },
                { to: '/contact', label: 'Contact' },
              ].map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2 px-3 rounded-lg text-center text-xs font-semibold text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Offline Status Toast (only appears when navigator.onLine is false) */}
      <OfflineIndicator />

      {/* Clean SEO Footer with Deep Internal Linking Across Conversion Families */}
      <footer className="bg-white dark:bg-[#0F1524] border-t border-zinc-200 dark:border-zinc-800 mt-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 pb-10 border-b border-zinc-200 dark:border-zinc-800">
            <div className="sm:col-span-2 lg:col-span-1">
              <Link
                to="/"
                className="font-display text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
              >
                FormatMitra
              </Link>
              <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {TOOLS.length} free browser-local tools for PDF, OCR, exam uploads, resume &amp; GST
                invoices, bulk batches, images, and media. Zero server uploads.
              </p>
              <div className="mt-4">
                <PWAInstallButton compact />
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                PDF &amp; Bulk Tools
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
                <li><Link to="/edit-pdf" className="hover:text-zinc-950 dark:hover:text-white">Edit PDF</Link></li>
                <li><Link to="/pdf-to-word" className="hover:text-zinc-950 dark:hover:text-white">PDF to Word</Link></li>
                <li><Link to="/merge-pdf" className="hover:text-zinc-950 dark:hover:text-white">Merge PDF</Link></li>
                <li><Link to="/compress-pdf-to-100kb" className="hover:text-zinc-950 dark:hover:text-white">Compress PDF to 100 KB</Link></li>
                <li><Link to="/bulk-image-converter" className="hover:text-zinc-950 dark:hover:text-white">Bulk Image Converter</Link></li>
                <li><Link to="/bulk-pdf-compressor" className="hover:text-zinc-950 dark:hover:text-white">Bulk PDF Compressor</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                OCR &amp; Builders
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
                <li><Link to="/image-to-text-ocr" className="hover:text-zinc-950 dark:hover:text-white">Image to Text (OCR)</Link></li>
                <li><Link to="/pdf-to-text-ocr" className="hover:text-zinc-950 dark:hover:text-white">Scanned PDF OCR</Link></li>
                <li><Link to="/resume-builder" className="hover:text-zinc-950 dark:hover:text-white">ATS Resume Builder</Link></li>
                <li><Link to="/biodata-maker" className="hover:text-zinc-950 dark:hover:text-white">Biodata Maker PDF</Link></li>
                <li><Link to="/invoice-generator" className="hover:text-zinc-950 dark:hover:text-white">GST Invoice Generator</Link></li>
                <li><Link to="/excel-to-csv" className="hover:text-zinc-950 dark:hover:text-white">Excel to CSV</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                Exam &amp; Image Pack
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
                <li><Link to="/name-date-on-photo" className="hover:text-zinc-950 dark:hover:text-white">Name &amp; Date on Photo</Link></li>
                <li><Link to="/photo-signature-joiner" className="hover:text-zinc-950 dark:hover:text-white">Photo + Signature Joiner</Link></li>
                <li><Link to="/compress-image-to-20kb" className="hover:text-zinc-950 dark:hover:text-white">Compress Image to 20 KB</Link></li>
                <li><Link to="/compress-photo-to-50kb" className="hover:text-zinc-950 dark:hover:text-white">Compress Photo to 50 KB</Link></li>
                <li><Link to="/passport-photo-maker" className="hover:text-zinc-950 dark:hover:text-white">Passport Photo Maker</Link></li>
                <li><Link to="/signature-resizer" className="hover:text-zinc-950 dark:hover:text-white">Signature Resizer</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                Resources &amp; Legal
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
                <li><Link to="/guides" className="hover:text-zinc-950 dark:hover:text-white">Conversion Guides</Link></li>
                <li><Link to="/about" className="hover:text-zinc-950 dark:hover:text-white">About FormatMitra</Link></li>
                <li><Link to="/contact" className="hover:text-zinc-950 dark:hover:text-white">Contact &amp; Feedback</Link></li>
                <li><Link to="/privacy-policy" className="hover:text-zinc-950 dark:hover:text-white">Privacy Policy</Link></li>
                <li><Link to="/terms" className="hover:text-zinc-950 dark:hover:text-white">Terms of Service</Link></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
            <p>© {new Date().getFullYear()} FormatMitra (formatmitra.dpdns.org). All rights reserved.</p>
            <p>100% client-side browser processing · Installable offline PWA · Free forever</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
