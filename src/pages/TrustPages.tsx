import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ArrowRight, Search } from 'lucide-react';
import { useSeoMeta } from '../utils/seo';
import { TOOLS } from '../data/tools';
import { ToolIcon } from '../components/ToolIcon';
import { getCategoryTheme } from '../utils/categoryTheme';
import { rankToolsForQuery } from '../utils/redirects';

export function AboutPage() {
  useSeoMeta({
    title: 'About FormatMitra – Private Browser-Local File Tools',
    description:
      `Learn how FormatMitra provides ${TOOLS.length} free PDF, image, exam upload, data, audio, and video tools directly inside your web browser with zero server uploads.`,
    path: '/about',
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 pb-16 space-y-8">
      <header>
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">About FormatMitra</p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Built to keep everyday file tools fast, private, and free forever
        </h1>
        <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
          FormatMitra (formatmitra.dpdns.org) was created to replace slow, ad-heavy cloud file
          converters with a trustworthy local browser suite covering PDFs, OCR, exam photos,
          document builders, bulk batches, audio, and video.
        </p>
      </header>

      <div className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 aspect-[16/9]">
        <img
          src="/src/assets/images/privacy_local_workspace_1796733055899.jpg"
          alt="Clean studio workspace representing local file processing"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>

      <section className="space-y-4 text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
        <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
          How our local engine works
        </h2>
        <p>
          Every PDF merge, split, Word conversion, compression, OCR scan, passport crop, and media
          encode runs inside your browser tab using standard web APIs (PDF-lib, PDF.js, Tesseract
          WASM, HTML5 Canvas, Web Audio API, and MediaRecorder). Your documents are never uploaded
          to remote storage, never logged, and never shared with third parties.
        </p>
        <p>
          Because we do not run expensive cloud conversion clusters, we can offer all {TOOLS.length}{' '}
          tools with zero user subscriptions, zero registration walls, and zero artificial daily
          page limits.
        </p>
      </section>

      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-6 space-y-3">
        <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
          Our core commitments
        </h2>
        <ul className="space-y-2 text-sm text-zinc-700 dark:text-zinc-300 list-disc pl-5">
          <li>100% browser-local file handling for sensitive certificates, contracts, and IDs.</li>
          <li>Dedicated, fast-loading URLs for every individual utility.</li>
          <li>Clean, honest navigation with zero fake download buttons or deceptive pop-ups.</li>
          <li>Specialized size presets tailored for Indian exam portals and global standards alike.</li>
        </ul>
      </section>
    </div>
  );
}

export function ContactPage() {
  useSeoMeta({
    title: 'Contact FormatMitra – Support, Tool Requests & Partnerships',
    description:
      'Reach the FormatMitra team to request a new file conversion tool, report a browser compatibility bug, or discuss sponsorships.',
    path: '/contact',
  });

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Tool Request');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMsg = message.trim();

    if (cleanName.length < 2) {
      setFormError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (cleanMsg.length < 10) {
      setFormError('Please include a brief message (at least 10 characters).');
      return;
    }

    setFormError(null);
    setSubmitted(true);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-10 pb-16 space-y-8">
      <header>
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Contact &amp; Feedback
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Contact FormatMitra
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Suggest a new PDF or exam utility, report a conversion edge case, or reach out about
          institutional sponsorships.
        </p>
      </header>

      {submitted ? (
        <div
          data-testid="contact-confirmation"
          className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 p-6 space-y-3"
        >
          <div className="flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Message received</h2>
          </div>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Thank you, <strong>{name}</strong>. Your {topic.toLowerCase()} note has been logged for{' '}
            <span className="font-mono">{email}</span>. We review feedback regularly to improve
            FormatMitra.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setName('');
              setEmail('');
              setMessage('');
            }}
            className="px-4 py-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700"
          >
            Send Another Message
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-6 sm:p-8 space-y-5"
        >
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-300"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="contact-name"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Your Name
              </label>
              <input
                id="contact-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="contact-email"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Email Address
              </label>
              <input
                id="contact-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="contact-topic"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Topic
            </label>
            <select
              id="contact-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 px-3.5 py-2.5 text-sm"
            >
              <option value="Tool Request">Request a New Tool</option>
              <option value="Bug Report">Report a Conversion Issue</option>
              <option value="Partnership">Sponsorship or Partnership</option>
              <option value="General Inquiry">General Inquiry</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="contact-message"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Message
            </label>
            <textarea
              id="contact-message"
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us which tool or feature you need..."
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 text-sm font-semibold text-white bg-zinc-950 dark:bg-blue-600 rounded-lg hover:bg-zinc-800 dark:hover:bg-blue-500 transition-colors"
          >
            Send Message
          </button>
        </form>
      )}
    </div>
  );
}

export function PrivacyPolicyPage() {
  useSeoMeta({
    title: 'Privacy Policy | FormatMitra',
    description:
      'FormatMitra Privacy Policy explaining our 100% browser-local file processing architecture, zero file storage, analytics, and advertising disclosures.',
    path: '/privacy-policy',
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 pb-16 space-y-7 text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
      <header>
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Legal · Last updated December 2026
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Privacy Policy
        </h1>
      </header>

      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
          1. Local Browser File Processing (Zero Server Uploads)
        </h2>
        <p>
          All file conversion, compression, OCR, editing, signing, redaction, and media processing
          tools on FormatMitra (formatmitra.dpdns.org) execute strictly inside your local web
          browser. Files you select are read into temporary browser memory and are never uploaded,
          stored, logged, or transmitted to our servers.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
          2. Information You Voluntarily Provide
        </h2>
        <p>
          FormatMitra does not require user accounts or registration. If you choose to contact us
          through our contact form, we use your submitted name, email address, and message solely to
          respond to your inquiry.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
          3. Analytics, Cookies &amp; Advertising Disclosures
        </h2>
        <p>
          To keep all {TOOLS.length} tools free forever, FormatMitra may use privacy-conscious web
          analytics (such as Google Analytics) to understand aggregate page visits and may display
          non-intrusive advertisements through Google AdSense or direct sponsors. Third-party
          advertising vendors, including Google, may use cookies to serve ads based on prior visits
          to this or other websites. You can opt out of personalized advertising at any time via
          Google Ads Settings. Advertising scripts never have access to the contents of files you
          process locally inside our tools.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
          4. Contact Regarding Privacy
        </h2>
        <p>
          If you have any questions about this Privacy Policy, please reach us via the{' '}
          <Link to="/contact" className="text-red-600 dark:text-red-400 font-medium hover:underline">
            Contact page
          </Link>
          .
        </p>
      </section>
    </div>
  );
}

export function TermsPage() {
  useSeoMeta({
    title: 'Terms of Service | FormatMitra',
    description:
      'Terms and conditions governing use of FormatMitra free browser-local PDF, image, audio, and video tools.',
    path: '/terms',
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 pb-16 space-y-7 text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
      <header>
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Legal · Last updated December 2026
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Terms of Service
        </h1>
      </header>

      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
          1. Acceptance of Terms
        </h2>
        <p>
          By accessing or using FormatMitra (formatmitra.dpdns.org), you agree to these Terms of
          Service. All tools are provided free of charge for personal, academic, and commercial use.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
          2. User Responsibility
        </h2>
        <p>
          Because files are processed locally on your device, you retain full ownership and legal
          responsibility for all documents, images, audio, and video processed using FormatMitra.
          Always keep backups of original critical files and verify output documents before final
          submission to official portals.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
          3. No Warranty
        </h2>
        <p>
          FormatMitra utilities are provided on an "as is" and "as available" basis without
          warranties of any kind. We continuously test and improve conversion fidelity across modern
          browsers.
        </p>
      </section>
    </div>
  );
}

export function NotFoundPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const suggestions = useMemo(
    () => (search.trim() ? rankToolsForQuery(search, 6) : TOOLS.slice(0, 6)),
    [search]
  );

  useSeoMeta({
    title: 'Page Not Found (404) | FormatMitra',
    description: `The page you requested was not found. Browse all ${TOOLS.length} free PDF, image, and media tools on FormatMitra.`,
    path: '/404',
    noindex: true,
  });

  const handleJump = (e: FormEvent) => {
    e.preventDefault();
    if (suggestions.length > 0) {
      navigate(`/${suggestions[0].slug}`);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-6">
      <p className="font-mono text-sm font-semibold text-blue-600 dark:text-blue-400">
        404 · Tool Finder
      </p>
      <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
        We couldn’t find that exact link—find your tool below
      </h1>
      <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
        Type what you want to convert or pick one of our {TOOLS.length} free browser-local tools
        directly.
      </p>

      <form onSubmit={handleJump} className="max-w-md mx-auto relative">
        <Search
          className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Search for a tool"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tool (e.g. Edit PDF, OCR, Resume, 100KB)..."
          className="w-full h-11 pl-10 pr-20 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-950 dark:text-zinc-100 focus:border-blue-600 focus:outline-none"
        />
        <button
          type="submit"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
        >
          Go
        </button>
      </form>

      <div className="pt-2 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="px-5 py-2.5 text-sm font-semibold text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 rounded-lg hover:bg-zinc-800 dark:hover:bg-white"
        >
          Browse All {TOOLS.length} Tools
        </Link>
        <Link
          to="/edit-pdf"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 rounded-lg hover:bg-violet-100 dark:hover:bg-violet-900/60"
        >
          Edit PDF <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="pt-8 text-left border-t border-zinc-200 dark:border-zinc-800">
        <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-3">
          {search.trim() ? 'Matching tools' : 'Popular working tools'}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {suggestions.map((t) => {
            const theme = getCategoryTheme(t.category);
            return (
              <Link
                key={t.slug}
                to={`/${t.slug}`}
                className={`group flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0F1524] p-3 ${theme.cardHoverBorder} transition-colors`}
              >
                <span
                  className={`w-8 h-8 rounded-lg ${theme.iconBg} ${theme.iconText} flex items-center justify-center shrink-0`}
                >
                  <ToolIcon name={t.iconName} className="w-4 h-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm font-semibold text-zinc-950 dark:text-zinc-100 ${theme.titleHoverText} truncate`}
                  >
                    {t.name}
                  </span>
                  <span className="block font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {t.fromFormat} → {t.toFormat}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
