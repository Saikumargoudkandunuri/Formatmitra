import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { ToolSpec } from '../../data/tools';
import { ResultPanel, type ProcessedOutput } from '../ResultPanel';
import {
  DEFAULT_BIODATA_DATA,
  DEFAULT_INVOICE_DATA,
  DEFAULT_RESUME_DATA,
  buildBiodataPdf,
  buildInvoicePdf,
  buildResumePdf,
  computeInvoiceTotals,
  formatCurrencyValue,
  type BiodataData,
  type InvoiceCurrency,
  type InvoiceData,
  type InvoiceTaxMode,
  type ResumeData,
} from '../../utils/docBuilderOps';
import { bytesToBlob } from '../../utils/toolMath';

const DRAFT_KEYS = {
  resume: 'fm_draft_resume_v1',
  biodata: 'fm_draft_biodata_v1',
  invoice: 'fm_draft_invoice_v1',
} as const;

function loadDraft<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

const INPUT_CLS =
  'w-full rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-slate-500';
const LABEL_CLS = 'block text-xs font-medium text-zinc-700 dark:text-slate-300 mb-1';

export function DocBuilderWorkspace({ tool }: { tool: ToolSpec }) {
  const [result, setResult] = useState<ProcessedOutput | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resume state
  const [resume, setResume] = useState<ResumeData>(() =>
    loadDraft(DRAFT_KEYS.resume, DEFAULT_RESUME_DATA)
  );

  // Biodata state + optional portrait
  const [biodata, setBiodata] = useState<BiodataData>(() =>
    loadDraft(DRAFT_KEYS.biodata, DEFAULT_BIODATA_DATA)
  );
  const [bioPhotoPreview, setBioPhotoPreview] = useState<string | null>(null);
  const [bioPhotoPayload, setBioPhotoPayload] = useState<{
    bytes: Uint8Array;
    mime: 'image/jpeg' | 'image/png';
  } | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Invoice state
  const [invoice, setInvoice] = useState<InvoiceData>(() =>
    loadDraft(DRAFT_KEYS.invoice, DEFAULT_INVOICE_DATA)
  );

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [tool.slug]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_KEYS.resume, JSON.stringify(resume));
    } catch {}
  }, [resume]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_KEYS.biodata, JSON.stringify(biodata));
    } catch {}
  }, [biodata]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_KEYS.invoice, JSON.stringify(invoice));
    } catch {}
  }, [invoice]);

  const invoiceTotals = useMemo(
    () =>
      computeInvoiceTotals(
        invoice.items,
        invoice.taxMode,
        invoice.gstRatePercent,
        invoice.discountAmount
      ),
    [invoice.items, invoice.taxMode, invoice.gstRatePercent, invoice.discountAmount]
  );

  const handleBiodataPhoto = async (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setBioPhotoPreview(url);
    if (file.type === 'image/jpeg' || file.type === 'image/png') {
      setBioPhotoPayload({
        bytes: new Uint8Array(await file.arrayBuffer()),
        mime: file.type,
      });
    } else {
      // Convert WebP to PNG via Canvas
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')?.drawImage(img, 0, 0);
      const blob = await new Promise<Blob>((resolve) =>
        c.toBlob((b) => resolve(b!), 'image/png')
      );
      setBioPhotoPayload({ bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/png' });
    }
  };

  const handleGeneratePdf = async () => {
    setGenerating(true);
    setError(null);
    try {
      if (tool.slug === 'resume-builder') {
        const bytes = await buildResumePdf(resume);
        const safeName = (resume.fullName || 'resume').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        setResult({
          blob: bytesToBlob(bytes, 'application/pdf'),
          filename: `${safeName}-resume.pdf`,
          summaryNote: `Vector ATS-safe A4 Resume (${resume.template} layout) · Selectable text, zero watermark.`,
        });
      } else if (tool.slug === 'biodata-maker') {
        const bytes = await buildBiodataPdf(biodata, bioPhotoPayload ?? undefined);
        const safeName = (biodata.fullName || 'biodata').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        setResult({
          blob: bytesToBlob(bytes, 'application/pdf'),
          filename: `${safeName}-biodata.pdf`,
          summaryNote: `Print-ready A4 ${biodata.mode === 'marriage' ? 'Marriage' : 'Job'} Biodata (${biodata.style} style).`,
        });
      } else {
        const bytes = await buildInvoicePdf(invoice);
        const safeNum = (invoice.invoiceNumber || 'invoice').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
        setResult({
          blob: bytesToBlob(bytes, 'application/pdf'),
          filename: `${safeNum}.pdf`,
          summaryNote: `Grand Total: ${formatCurrencyValue(invoiceTotals.grandTotal, invoice.currency)} · Ready to email or print.`,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate PDF.');
    } finally {
      setGenerating(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        result={result}
        currentSlug={tool.slug}
        onReset={() => setResult(null)}
      />
    );
  }

  /* ============================================================================
   * A. ATS RESUME BUILDER
   * ============================================================================ */
  if (tool.slug === 'resume-builder') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              {(
                [
                  { id: 'modern', label: 'Modern Accent' },
                  { id: 'executive', label: 'Classic Executive' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setResume((r) => ({ ...r, template: t.id }))}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    resume.template === t.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-200 border-zinc-300 dark:border-slate-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setResume(DEFAULT_RESUME_DATA)}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Draft
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="res-name" className={LABEL_CLS}>Full Name</label>
              <input
                id="res-name"
                type="text"
                value={resume.fullName}
                onChange={(e) => setResume((r) => ({ ...r, fullName: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="res-headline" className={LABEL_CLS}>Job Title / Headline</label>
              <input
                id="res-headline"
                type="text"
                value={resume.headline}
                onChange={(e) => setResume((r) => ({ ...r, headline: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="res-email" className={LABEL_CLS}>Email</label>
              <input
                id="res-email"
                type="email"
                value={resume.email}
                onChange={(e) => setResume((r) => ({ ...r, email: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="res-phone" className={LABEL_CLS}>Phone</label>
              <input
                id="res-phone"
                type="text"
                value={resume.phone}
                onChange={(e) => setResume((r) => ({ ...r, phone: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="res-loc" className={LABEL_CLS}>Location</label>
              <input
                id="res-loc"
                type="text"
                value={resume.location}
                onChange={(e) => setResume((r) => ({ ...r, location: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="res-link" className={LABEL_CLS}>LinkedIn / Portfolio</label>
              <input
                id="res-link"
                type="text"
                value={resume.linkedin}
                onChange={(e) => setResume((r) => ({ ...r, linkedin: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="res-summary" className={LABEL_CLS}>Professional Summary</label>
            <textarea
              id="res-summary"
              rows={3}
              value={resume.summary}
              onChange={(e) => setResume((r) => ({ ...r, summary: e.target.value }))}
              className={INPUT_CLS}
            />
          </div>

          {/* Experience */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
                Work Experience
              </p>
              <button
                type="button"
                onClick={() =>
                  setResume((r) => ({
                    ...r,
                    experiences: [...r.experiences, { role: '', company: '', period: '', bullets: '' }],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Role
              </button>
            </div>
            {resume.experiences.map((exp, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-zinc-200 dark:border-slate-700 bg-zinc-50/70 dark:bg-slate-800/50 p-3.5 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    aria-label={`Experience ${idx + 1} role`}
                    placeholder="Role"
                    value={exp.role}
                    onChange={(e) =>
                      setResume((r) => {
                        const next = [...r.experiences];
                        next[idx] = { ...next[idx], role: e.target.value };
                        return { ...r, experiences: next };
                      })
                    }
                    className={INPUT_CLS}
                  />
                  <input
                    type="text"
                    aria-label={`Experience ${idx + 1} company`}
                    placeholder="Company"
                    value={exp.company}
                    onChange={(e) =>
                      setResume((r) => {
                        const next = [...r.experiences];
                        next[idx] = { ...next[idx], company: e.target.value };
                        return { ...r, experiences: next };
                      })
                    }
                    className={INPUT_CLS}
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      aria-label={`Experience ${idx + 1} period`}
                      placeholder="2023 – Present"
                      value={exp.period}
                      onChange={(e) =>
                        setResume((r) => {
                          const next = [...r.experiences];
                          next[idx] = { ...next[idx], period: e.target.value };
                          return { ...r, experiences: next };
                        })
                      }
                      className={INPUT_CLS}
                    />
                    {resume.experiences.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove experience ${idx + 1}`}
                        onClick={() =>
                          setResume((r) => ({
                            ...r,
                            experiences: r.experiences.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-2 text-zinc-500 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  rows={2}
                  aria-label={`Experience ${idx + 1} achievements`}
                  placeholder="One achievement bullet per line..."
                  value={exp.bullets}
                  onChange={(e) =>
                    setResume((r) => {
                      const next = [...r.experiences];
                      next[idx] = { ...next[idx], bullets: e.target.value };
                      return { ...r, experiences: next };
                    })
                  }
                  className={INPUT_CLS}
                />
              </div>
            ))}
          </div>

          {/* Education */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="res-edu-deg" className={LABEL_CLS}>Highest Degree</label>
              <input
                id="res-edu-deg"
                type="text"
                value={resume.education[0]?.degree ?? ''}
                onChange={(e) =>
                  setResume((r) => ({
                    ...r,
                    education: [{ ...(r.education[0] ?? { degree: '', institution: '', year: '', score: '' }), degree: e.target.value }],
                  }))
                }
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="res-edu-inst" className={LABEL_CLS}>University / College &amp; Year</label>
              <input
                id="res-edu-inst"
                type="text"
                value={resume.education[0]?.institution ?? ''}
                onChange={(e) =>
                  setResume((r) => ({
                    ...r,
                    education: [{ ...(r.education[0] ?? { degree: '', institution: '', year: '', score: '' }), institution: e.target.value }],
                  }))
                }
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="res-skills" className={LABEL_CLS}>Core Skills (comma separated)</label>
            <input
              id="res-skills"
              type="text"
              value={resume.skills}
              onChange={(e) => setResume((r) => ({ ...r, skills: e.target.value }))}
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label htmlFor="res-projects" className={LABEL_CLS}>Key Projects / Achievements</label>
            <textarea
              id="res-projects"
              rows={2}
              value={resume.projects}
              onChange={(e) => setResume((r) => ({ ...r, projects: e.target.value }))}
              className={INPUT_CLS}
            />
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <button
            type="button"
            data-testid="run-tool-btn"
            onClick={handleGeneratePdf}
            disabled={generating}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {generating ? 'Building Vector PDF...' : 'Generate ATS Resume PDF'}
          </button>
        </div>

        {/* Live A4 Preview Paper (Always crisp white paper even in Dark Mode) */}
        <div className="lg:col-span-5 lg:sticky lg:top-20">
          <p className="text-xs font-medium text-zinc-500 dark:text-slate-400 mb-2">
            Live A4 Document Preview
          </p>
          <div
            data-testid="builder-live-preview"
            className="rounded-xl border border-zinc-200 dark:border-slate-700 bg-white text-zinc-900 shadow-sm overflow-hidden"
          >
            {resume.template === 'modern' && <div className="h-2 bg-blue-600" />}
            <div className="p-6 space-y-3 text-[11px] leading-relaxed">
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-950 leading-tight">
                  {resume.fullName || 'Your Name'}
                </h3>
                <p
                  className={`text-xs font-semibold ${
                    resume.template === 'modern' ? 'text-blue-600' : 'text-zinc-700'
                  }`}
                >
                  {resume.headline}
                </p>
                <p className="text-[10px] text-zinc-500 mt-1">
                  {[resume.email, resume.phone, resume.location].filter(Boolean).join(' · ')}
                </p>
              </div>
              <hr className="border-zinc-200" />
              {resume.summary && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                    Summary
                  </p>
                  <p className="mt-0.5 text-zinc-700">{resume.summary}</p>
                </div>
              )}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                  Experience
                </p>
                <div className="mt-1 space-y-2">
                  {resume.experiences.map((e, i) => (
                    <div key={i}>
                      <div className="flex justify-between font-semibold text-zinc-900">
                        <span>
                          {e.role} {e.company ? `— ${e.company}` : ''}
                        </span>
                        <span className="text-[10px] font-normal text-zinc-500">{e.period}</span>
                      </div>
                      <ul className="list-disc pl-4 text-zinc-600 mt-0.5 space-y-0.5">
                        {e.bullets
                          .split(/\r?\n/)
                          .filter(Boolean)
                          .slice(0, 3)
                          .map((b, j) => (
                            <li key={j}>{b}</li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
              {resume.skills && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                    Skills
                  </p>
                  <p className="mt-0.5 text-zinc-700">{resume.skills}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ============================================================================
   * B. INDIAN MARRIAGE / JOB BIODATA MAKER
   * ============================================================================ */
  if (tool.slug === 'biodata-maker') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'marriage', label: 'Marriage Biodata' },
                  { id: 'job', label: 'Job Biodata' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBiodata((b) => ({ ...b, mode: m.id }))}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    biodata.mode === m.id
                      ? 'bg-rose-700 text-white border-rose-700'
                      : 'bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-200 border-zinc-300 dark:border-slate-600'
                  }`}
                >
                  {m.label}
                </button>
              ))}
              {(
                [
                  { id: 'classic', label: 'Classic Border' },
                  { id: 'modern', label: 'Clean Modern' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setBiodata((b) => ({ ...b, style: s.id }))}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    biodata.style === s.id
                      ? 'bg-zinc-950 dark:bg-blue-600 text-white border-zinc-950 dark:border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-200 border-zinc-300 dark:border-slate-600'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setBiodata(DEFAULT_BIODATA_DATA);
                setBioPhotoPreview(null);
                setBioPhotoPayload(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>

          {/* Optional Portrait Upload */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-300 dark:border-slate-600 bg-zinc-50/70 dark:bg-slate-800/40 px-4 py-3">
            <div className="text-xs text-zinc-600 dark:text-slate-300">
              <p className="font-semibold text-zinc-900 dark:text-white">Optional Portrait Photo</p>
              <p>Embedded locally inside the top-right frame of your Biodata PDF.</p>
            </div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleBiodataPhoto(e.target.files?.[0])}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-zinc-800 dark:text-slate-200 hover:bg-zinc-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {bioPhotoPreview ? 'Change Photo' : 'Add Photo'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="bio-name" className={LABEL_CLS}>Full Name</label>
              <input
                id="bio-name"
                type="text"
                value={biodata.fullName}
                onChange={(e) => setBiodata((b) => ({ ...b, fullName: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="bio-dob" className={LABEL_CLS}>Date of Birth / Age</label>
              <input
                id="bio-dob"
                type="text"
                value={biodata.dob}
                onChange={(e) => setBiodata((b) => ({ ...b, dob: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="bio-height" className={LABEL_CLS}>
                {biodata.mode === 'marriage' ? 'Height' : 'Total Experience'}
              </label>
              <input
                id="bio-height"
                type="text"
                value={biodata.heightOrExp}
                onChange={(e) => setBiodata((b) => ({ ...b, heightOrExp: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="bio-edu" className={LABEL_CLS}>Qualification / Education</label>
              <input
                id="bio-edu"
                type="text"
                value={biodata.education}
                onChange={(e) => setBiodata((b) => ({ ...b, education: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="bio-occ" className={LABEL_CLS}>Occupation / Role</label>
              <input
                id="bio-occ"
                type="text"
                value={biodata.occupation}
                onChange={(e) => setBiodata((b) => ({ ...b, occupation: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="bio-loc" className={LABEL_CLS}>Work City / Location</label>
              <input
                id="bio-loc"
                type="text"
                value={biodata.incomeOrLocation}
                onChange={(e) => setBiodata((b) => ({ ...b, incomeOrLocation: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="bio-father" className={LABEL_CLS}>Father&apos;s Name &amp; Occupation</label>
              <input
                id="bio-father"
                type="text"
                value={biodata.fatherName}
                onChange={(e) => setBiodata((b) => ({ ...b, fatherName: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            {biodata.mode === 'marriage' && (
              <div>
                <label htmlFor="bio-mother" className={LABEL_CLS}>Mother&apos;s Name &amp; Occupation</label>
                <input
                  id="bio-mother"
                  type="text"
                  value={biodata.motherName}
                  onChange={(e) => setBiodata((b) => ({ ...b, motherName: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
            )}
            <div>
              <label htmlFor="bio-phone" className={LABEL_CLS}>Contact Phone / WhatsApp</label>
              <input
                id="bio-phone"
                type="text"
                value={biodata.contactPhone}
                onChange={(e) => setBiodata((b) => ({ ...b, contactPhone: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="bio-addr" className={LABEL_CLS}>Residential Address</label>
              <input
                id="bio-addr"
                type="text"
                value={biodata.address}
                onChange={(e) => setBiodata((b) => ({ ...b, address: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="bio-about" className={LABEL_CLS}>
              {biodata.mode === 'marriage' ? 'About & Hobbies' : 'Career Objective'}
            </label>
            <textarea
              id="bio-about"
              rows={2}
              value={biodata.aboutNotes}
              onChange={(e) => setBiodata((b) => ({ ...b, aboutNotes: e.target.value }))}
              className={INPUT_CLS}
            />
          </div>

          <button
            type="button"
            data-testid="run-tool-btn"
            onClick={handleGeneratePdf}
            disabled={generating}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {generating ? 'Building Biodata PDF...' : 'Generate Biodata PDF'}
          </button>
        </div>

        {/* Live Biodata A4 Paper Preview */}
        <div className="lg:col-span-5 lg:sticky lg:top-20">
          <p className="text-xs font-medium text-zinc-500 dark:text-slate-400 mb-2">
            Live A4 Biodata Preview
          </p>
          <div
            data-testid="builder-live-preview"
            className={`rounded-xl bg-white text-zinc-900 p-5 shadow-sm ${
              biodata.style === 'classic'
                ? 'border-2 border-rose-800 ring-1 ring-inset ring-amber-500/70'
                : 'border border-zinc-200 border-t-4 border-t-blue-600'
            }`}
          >
            <h3
              className={`text-center font-display text-base font-bold tracking-widest uppercase ${
                biodata.style === 'classic' ? 'text-rose-800' : 'text-blue-700'
              }`}
            >
              {biodata.headingTitle || 'BIODATA'}
            </h3>
            <div className="mt-4 flex gap-3 items-start text-[11px]">
              <dl className="flex-1 space-y-1.5">
                <div>
                  <dt className="inline font-semibold text-zinc-500">Name: </dt>
                  <dd className="inline font-semibold text-zinc-950">{biodata.fullName}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-zinc-500">DOB: </dt>
                  <dd className="inline text-zinc-800">{biodata.dob}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-zinc-500">Education: </dt>
                  <dd className="inline text-zinc-800">{biodata.education}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-zinc-500">Work: </dt>
                  <dd className="inline text-zinc-800">{biodata.occupation}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-zinc-500">Father: </dt>
                  <dd className="inline text-zinc-800">{biodata.fatherName}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-zinc-500">Phone: </dt>
                  <dd className="inline font-mono text-zinc-800">{biodata.contactPhone}</dd>
                </div>
              </dl>
              {bioPhotoPreview && (
                <img
                  src={bioPhotoPreview}
                  alt="Biodata portrait preview"
                  className="w-20 h-24 object-cover rounded border border-zinc-300 shrink-0"
                />
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ============================================================================
   * C. GST / FREELANCE INVOICE GENERATOR
   * ============================================================================ */
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'cgst-sgst', label: 'CGST + SGST' },
                { id: 'igst', label: 'IGST' },
                { id: 'none', label: 'No Tax' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setInvoice((inv) => ({ ...inv, taxMode: m.id as InvoiceTaxMode }))}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  invoice.taxMode === m.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-200 border-zinc-300 dark:border-slate-600'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Invoice Currency"
              value={invoice.currency}
              onChange={(e) =>
                setInvoice((inv) => ({ ...inv, currency: e.target.value as InvoiceCurrency }))
              }
              className="rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-900 dark:text-white"
            >
              <option value="INR">₹ INR</option>
              <option value="USD">$ USD</option>
              <option value="EUR">€ EUR</option>
            </select>
            <button
              type="button"
              onClick={() => setInvoice(DEFAULT_INVOICE_DATA)}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="inv-biz" className={LABEL_CLS}>Your Business / Freelancer Name</label>
            <input
              id="inv-biz"
              type="text"
              value={invoice.businessName}
              onChange={(e) => setInvoice((inv) => ({ ...inv, businessName: e.target.value }))}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="inv-gstin" className={LABEL_CLS}>Your GSTIN (Optional)</label>
            <input
              id="inv-gstin"
              type="text"
              value={invoice.businessGstin}
              onChange={(e) => setInvoice((inv) => ({ ...inv, businessGstin: e.target.value }))}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="inv-client" className={LABEL_CLS}>Bill To (Client Name)</label>
            <input
              id="inv-client"
              type="text"
              value={invoice.clientName}
              onChange={(e) => setInvoice((inv) => ({ ...inv, clientName: e.target.value }))}
              className={INPUT_CLS}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="inv-num" className={LABEL_CLS}>Invoice #</label>
              <input
                id="inv-num"
                type="text"
                value={invoice.invoiceNumber}
                onChange={(e) => setInvoice((inv) => ({ ...inv, invoiceNumber: e.target.value }))}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="inv-date" className={LABEL_CLS}>Date</label>
              <input
                id="inv-date"
                type="date"
                value={invoice.invoiceDate}
                onChange={(e) => setInvoice((inv) => ({ ...inv, invoiceDate: e.target.value }))}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
              Line Items
            </p>
            <button
              type="button"
              onClick={() =>
                setInvoice((inv) => ({
                  ...inv,
                  items: [...inv.items, { description: '', qty: 1, rate: 0 }],
                }))
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Add Item
            </button>
          </div>
          {invoice.items.map((item, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_64px_96px_32px] gap-2 items-center">
              <input
                type="text"
                aria-label={`Item ${idx + 1} description`}
                placeholder="Service or product description"
                value={item.description}
                onChange={(e) =>
                  setInvoice((inv) => {
                    const next = [...inv.items];
                    next[idx] = { ...next[idx], description: e.target.value };
                    return { ...inv, items: next };
                  })
                }
                className={INPUT_CLS}
              />
              <input
                type="number"
                aria-label={`Item ${idx + 1} quantity`}
                min={1}
                value={item.qty}
                onChange={(e) =>
                  setInvoice((inv) => {
                    const next = [...inv.items];
                    next[idx] = { ...next[idx], qty: Math.max(0, Number(e.target.value) || 0) };
                    return { ...inv, items: next };
                  })
                }
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
              <input
                type="number"
                aria-label={`Item ${idx + 1} rate`}
                min={0}
                value={item.rate}
                onChange={(e) =>
                  setInvoice((inv) => {
                    const next = [...inv.items];
                    next[idx] = { ...next[idx], rate: Math.max(0, Number(e.target.value) || 0) };
                    return { ...inv, items: next };
                  })
                }
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
              <div className="flex justify-end">
                {invoice.items.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove item ${idx + 1}`}
                    onClick={() =>
                      setInvoice((inv) => ({
                        ...inv,
                        items: inv.items.filter((_, i) => i !== idx),
                      }))
                    }
                    className="p-1.5 text-zinc-500 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {invoice.taxMode !== 'none' && (
            <div>
              <label htmlFor="inv-gst-rate" className={LABEL_CLS}>GST Rate (%)</label>
              <select
                id="inv-gst-rate"
                value={invoice.gstRatePercent}
                onChange={(e) =>
                  setInvoice((inv) => ({ ...inv, gstRatePercent: Number(e.target.value) }))
                }
                className={`${INPUT_CLS} font-mono`}
              >
                <option value={5}>5% GST</option>
                <option value={12}>12% GST</option>
                <option value={18}>18% GST (Services)</option>
                <option value={28}>28% GST</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="inv-disc" className={LABEL_CLS}>Discount Amount</label>
            <input
              id="inv-disc"
              type="number"
              min={0}
              value={invoice.discountAmount}
              onChange={(e) =>
                setInvoice((inv) => ({ ...inv, discountAmount: Math.max(0, Number(e.target.value) || 0) }))
              }
              className={`${INPUT_CLS} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="inv-upi" className={LABEL_CLS}>UPI ID (Optional Footer)</label>
            <input
              id="inv-upi"
              type="text"
              value={invoice.upiId}
              onChange={(e) => setInvoice((inv) => ({ ...inv, upiId: e.target.value }))}
              placeholder="name@upi"
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        </div>

        <button
          type="button"
          data-testid="run-tool-btn"
          onClick={handleGeneratePdf}
          disabled={generating}
          className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {generating ? 'Building Invoice PDF...' : 'Generate Invoice PDF'}
        </button>
      </div>

      {/* Live Invoice Preview */}
      <div className="lg:col-span-5 lg:sticky lg:top-20">
        <p className="text-xs font-medium text-zinc-500 dark:text-slate-400 mb-2">
          Live Tax Invoice Summary
        </p>
        <div
          data-testid="builder-live-preview"
          className="rounded-xl border border-zinc-200 dark:border-slate-700 bg-white text-zinc-900 overflow-hidden shadow-sm"
        >
          <div className="h-2 bg-blue-600" />
          <div className="p-5 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-sm font-bold text-zinc-950">{invoice.businessName}</p>
                {invoice.businessGstin && (
                  <p className="font-mono text-[10px] text-zinc-500">GSTIN: {invoice.businessGstin}</p>
                )}
              </div>
              <div className="text-right">
                <p className="font-display text-sm font-bold text-blue-600">
                  {invoice.taxMode === 'none' ? 'INVOICE' : 'TAX INVOICE'}
                </p>
                <p className="font-mono text-[10px] text-zinc-500">{invoice.invoiceNumber}</p>
              </div>
            </div>

            <div className="rounded-lg bg-zinc-50 border border-zinc-200 p-2.5">
              <p className="text-[10px] font-semibold uppercase text-blue-600">Bill To</p>
              <p className="font-semibold text-zinc-900">{invoice.clientName}</p>
            </div>

            <div className="divide-y divide-zinc-100 border-t border-b border-zinc-200">
              {invoice.items.map((it, i) => (
                <div key={i} className="py-1.5 flex justify-between gap-2">
                  <span className="truncate text-zinc-700">
                    {it.description || 'Item'} × {it.qty}
                  </span>
                  <span className="font-mono tabular-nums font-medium shrink-0">
                    {formatCurrencyValue(it.qty * it.rate, invoice.currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-right font-mono tabular-nums">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span>{formatCurrencyValue(invoiceTotals.subtotal, invoice.currency)}</span>
              </div>
              {invoice.taxMode === 'cgst-sgst' && (
                <>
                  <div className="flex justify-between text-zinc-600">
                    <span>CGST ({invoice.gstRatePercent / 2}%)</span>
                    <span>{formatCurrencyValue(invoiceTotals.cgstAmount, invoice.currency)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>SGST ({invoice.gstRatePercent / 2}%)</span>
                    <span>{formatCurrencyValue(invoiceTotals.sgstAmount, invoice.currency)}</span>
                  </div>
                </>
              )}
              {invoice.taxMode === 'igst' && (
                <div className="flex justify-between text-zinc-600">
                  <span>IGST ({invoice.gstRatePercent}%)</span>
                  <span>{formatCurrencyValue(invoiceTotals.igstAmount, invoice.currency)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-zinc-200 flex justify-between text-sm font-bold text-zinc-950">
                <span>Grand Total</span>
                <span data-testid="invoice-grand-total" className="text-blue-700">
                  {formatCurrencyValue(invoiceTotals.grandTotal, invoice.currency)}
                </span>
              </div>
            </div>

            {invoice.upiId && (
              <p className="text-[10px] text-zinc-500 pt-1">
                UPI Payment ID: <strong className="font-mono text-zinc-800">{invoice.upiId}</strong>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
