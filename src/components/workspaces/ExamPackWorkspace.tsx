import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Sparkles } from 'lucide-react';
import type { ToolSpec } from '../../data/tools';
import { FileDropzone } from '../FileDropzone';
import { ResultPanel, type ProcessedOutput } from '../ResultPanel';
import {
  renderNameDatePhotoCanvas,
  stampNameAndDateOnPhotoLocal,
  renderPhotoSignatureJoinCanvas,
  joinPhotoAndSignatureLocal,
} from '../../utils/examPhotoOps';
import { createSampleImageFile } from '../../utils/sampleFiles';
import { useAppState } from '../../context/AppStateContext';
import { getExamUiCopy } from '../../utils/examLocale';

function formatTodayIndian(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function ExamPackWorkspace({ tool }: { tool: ToolSpec }) {
  const { examLang, consumeFilesForTool } = useAppState();
  const hi = getExamUiCopy(examLang, tool.slug);

  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [sigFiles, setSigFiles] = useState<File[]>([]);
  const [handoffNotice, setHandoffNotice] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);
  const [livePreviewUrl, setLivePreviewUrl] = useState<string | null>(null);

  // Name & Date on Photo options
  const [candidateName, setCandidateName] = useState('AARAV SHARMA');
  const [dateText, setDateText] = useState(formatTodayIndian);
  const [uppercaseName, setUppercaseName] = useState(true);
  const [includeDopPrefix, setIncludeDopPrefix] = useState(true);
  const [examPreset, setExamPreset] = useState<'ssc' | 'upsc' | 'neet' | 'original'>('ssc');
  const [targetKb, setTargetKb] = useState(50);
  const [addBorder, setAddBorder] = useState(true);

  // Photo + Signature Joiner options
  const [joinLayout, setJoinLayout] = useState<'stacked' | 'side-by-side'>('stacked');
  const [cleanWhiteSig, setCleanWhiteSig] = useState(true);
  const [joinTargetKb, setJoinTargetKb] = useState(50);
  const [joinBorder, setJoinBorder] = useState(true);

  // Reset & pick up any queued handoff files when tool slug changes
  useEffect(() => {
    setResult(null);
    setError(null);
    setLivePreviewUrl(null);
    const incoming = consumeFilesForTool(tool.slug);
    if (incoming && incoming.files.length > 0) {
      if (tool.slug === 'photo-signature-joiner' && incoming.files.length >= 2) {
        setPhotoFiles([incoming.files[0]]);
        setSigFiles([incoming.files[1]]);
      } else {
        setPhotoFiles([incoming.files[0]]);
        setSigFiles([]);
      }
      setHandoffNotice(`Loaded from ${incoming.sourceLabel}`);
    } else {
      setPhotoFiles([]);
      setSigFiles([]);
      setHandoffNotice(null);
    }
  }, [tool.slug, consumeFilesForTool]);

  // Live preview for Name & Date on Photo
  useEffect(() => {
    if (tool.slug !== 'name-date-on-photo' || photoFiles.length === 0) {
      setLivePreviewUrl(null);
      return;
    }
    let cancelled = false;
    renderNameDatePhotoCanvas(photoFiles[0], {
      candidateName,
      dateText,
      uppercaseName,
      includeDopPrefix,
      preset: examPreset,
      targetKb,
      addBorder,
    })
      .then((canvas) => {
        if (!cancelled) setLivePreviewUrl(canvas.toDataURL('image/jpeg', 0.88));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    tool.slug,
    photoFiles,
    candidateName,
    dateText,
    uppercaseName,
    includeDopPrefix,
    examPreset,
    targetKb,
    addBorder,
  ]);

  // Live preview for Photo + Signature Joiner
  useEffect(() => {
    if (tool.slug !== 'photo-signature-joiner' || photoFiles.length === 0 || sigFiles.length === 0) {
      if (tool.slug === 'photo-signature-joiner') setLivePreviewUrl(null);
      return;
    }
    let cancelled = false;
    renderPhotoSignatureJoinCanvas(photoFiles[0], sigFiles[0], {
      layout: joinLayout,
      cleanWhiteSignature: cleanWhiteSig,
      addBorder: joinBorder,
      targetKb: joinTargetKb,
    })
      .then((canvas) => {
        if (!cancelled) setLivePreviewUrl(canvas.toDataURL('image/jpeg', 0.88));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tool.slug, photoFiles, sigFiles, joinLayout, cleanWhiteSig, joinBorder, joinTargetKb]);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setError(null);
    try {
      if (tool.slug === 'photo-signature-joiner') {
        const [p, s] = await Promise.all([
          createSampleImageFile('photo'),
          createSampleImageFile('signature'),
        ]);
        setPhotoFiles([p]);
        setSigFiles([s]);
      } else {
        setPhotoFiles([await createSampleImageFile('photo')]);
      }
    } finally {
      setLoadingSample(false);
    }
  };

  const handleGenerate = async () => {
    setProcessing(true);
    setError(null);
    try {
      if (tool.slug === 'name-date-on-photo') {
        if (photoFiles.length === 0) throw new Error('Select a photo first.');
        const base = photoFiles[0].name.replace(/\.[^.]+$/, '');
        const res = await stampNameAndDateOnPhotoLocal(photoFiles[0], {
          candidateName,
          dateText,
          uppercaseName,
          includeDopPrefix,
          preset: examPreset,
          targetKb,
          addBorder,
        });
        setResult({
          blob: res.blob,
          filename: `${base}-name-date.jpg`,
          originalBytes: photoFiles[0].size,
          summaryNote: `${res.width} × ${res.height} px · Target ≤ ${targetKb} KB · Quality ${Math.round(
            res.achievedQuality * 100
          )}%`,
          previewImageUrl: res.dataUrl,
        });
      } else {
        if (photoFiles.length === 0 || sigFiles.length === 0) {
          throw new Error('Select both a passport photo and a signature image.');
        }
        const base = photoFiles[0].name.replace(/\.[^.]+$/, '');
        const res = await joinPhotoAndSignatureLocal(photoFiles[0], sigFiles[0], {
          layout: joinLayout,
          cleanWhiteSignature: cleanWhiteSig,
          addBorder: joinBorder,
          targetKb: joinTargetKb,
        });
        setResult({
          blob: res.blob,
          filename: `${base}-photo-signature.jpg`,
          originalBytes: photoFiles[0].size + sigFiles[0].size,
          summaryNote: `${res.width} × ${res.height} px (${joinLayout}) · Target ≤ ${joinTargetKb} KB`,
          previewImageUrl: res.dataUrl,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate image.');
    } finally {
      setProcessing(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        result={result}
        currentSlug={tool.slug}
        onReset={() => {
          setResult(null);
          setPhotoFiles([]);
          setSigFiles([]);
          setHandoffNotice(null);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {handoffNotice && (
        <div
          data-testid="handoff-banner"
          className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-4 py-2.5 text-xs font-medium text-blue-800 dark:text-blue-200"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            {handoffNotice} — ready to customize below.
          </span>
          <button
            type="button"
            onClick={() => setHandoffNotice(null)}
            className="text-blue-700 dark:text-blue-300 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {hi && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <p className="font-semibold">{hi.presetNote}</p>
          <p className="mt-0.5 opacity-90">{hi.tip}</p>
        </div>
      )}

      {tool.slug === 'name-date-on-photo' ? (
        <FileDropzone
          accept={tool.accept}
          files={photoFiles}
          onFilesChange={setPhotoFiles}
          label={hi ? hi.chooseFile : 'Select your passport photograph'}
          helperText={
            hi
              ? hi.privacyNote
              : 'Processed locally in your browser — files never leave your device.'
          }
          onLoadSample={handleLoadSample}
          sampleButtonLabel={hi ? hi.sampleButton : 'Load Sample Portrait'}
          buttonLabel={examLang === 'hi' ? 'फोटो चुनें' : 'Choose File'}
          replaceButtonLabel={examLang === 'hi' ? 'दूसरी फोटो चुनें' : 'Choose Another File'}
          loadingSample={loadingSample}
        />
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FileDropzone
              inputId="join-photo-input"
              accept={tool.accept}
              files={photoFiles}
              onFilesChange={setPhotoFiles}
              label={examLang === 'hi' ? '1. पासपोर्ट फोटो चुनें' : '1. Select Passport Photo'}
              helperText={examLang === 'hi' ? 'JPG / PNG / WebP फोटो' : 'Slot 1 — Candidate photograph'}
              onLoadSample={handleLoadSample}
              sampleButtonLabel={hi ? hi.sampleButton : 'Load Sample Photo + Sign'}
              buttonLabel={examLang === 'hi' ? 'फोटो चुनें' : 'Choose File'}
              replaceButtonLabel={examLang === 'hi' ? 'दूसरी फोटो चुनें' : 'Choose Another File'}
              loadingSample={loadingSample}
            />
            <FileDropzone
              inputId="join-sign-input"
              accept={tool.accept}
              files={sigFiles}
              onFilesChange={setSigFiles}
              label={examLang === 'hi' ? '2. हस्ताक्षर (Signature) चुनें' : '2. Select Signature Image'}
              helperText={
                examLang === 'hi'
                  ? 'सफेद कागज पर किया गया हस्ताक्षर'
                  : 'Slot 2 — Handwritten signature on white paper'
              }
              buttonLabel={examLang === 'hi' ? 'हस्ताक्षर चुनें' : 'Choose File'}
              replaceButtonLabel={examLang === 'hi' ? 'दूसरा हस्ताक्षर चुनें' : 'Choose Another File'}
            />
          </div>
          {photoFiles.length > 0 && sigFiles.length === 0 && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-slate-700 bg-zinc-50 dark:bg-slate-800/60 px-4 py-2.5 text-xs text-zinc-700 dark:text-slate-300">
              <span>Photo loaded! Now add your signature in Slot 2 or load a sample signature.</span>
              <button
                type="button"
                onClick={async () => setSigFiles([await createSampleImageFile('signature')])}
                className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Load Sample Signature
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {/* Interactive Controls + Live Canvas Preview */}
      {tool.slug === 'name-date-on-photo' && photoFiles.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-xl border border-zinc-200 dark:border-slate-700 bg-zinc-50/80 dark:bg-slate-800/50 p-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="exam-candidate-name"
                  className="block text-xs font-medium text-zinc-700 dark:text-slate-300 mb-1"
                >
                  {examLang === 'hi' ? 'उम्मीदवार का नाम (Candidate Name)' : 'Candidate Full Name'}
                </label>
                <input
                  id="exam-candidate-name"
                  type="text"
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  placeholder="AARAV SHARMA"
                  className="w-full rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="exam-dop-date"
                  className="block text-xs font-medium text-zinc-700 dark:text-slate-300 mb-1"
                >
                  {examLang === 'hi' ? 'फोटो की तारीख (Date of Photo)' : 'Date of Photo (DOP)'}
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="exam-dop-date"
                    type="text"
                    value={dateText}
                    onChange={(e) => setDateText(e.target.value)}
                    placeholder="DD-MM-YYYY"
                    className="flex-1 min-w-0 rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-zinc-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setDateText(formatTodayIndian())}
                    title="Set today's date"
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-200 hover:bg-zinc-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                    {examLang === 'hi' ? 'आज' : 'Today'}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-zinc-700 dark:text-slate-300 mb-2">
                {examLang === 'hi' ? 'परीक्षा पोर्टल प्रीसेट' : 'Exam Portal Preset'}
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'ssc', label: 'SSC / RRB (3.5×4.5 cm · ≤50 KB)', kb: 50 },
                    { id: 'neet', label: 'NEET / NTA (≤100 KB)', kb: 100 },
                    { id: 'upsc', label: 'UPSC Square (≤50 KB)', kb: 50 },
                    { id: 'original', label: 'Keep Original Ratio', kb: 100 },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setExamPreset(p.id);
                      setTargetKb(p.kb);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      examPreset === p.id
                        ? 'bg-zinc-950 dark:bg-blue-600 text-white border-zinc-950 dark:border-blue-600'
                        : 'bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-200 border-zinc-300 dark:border-slate-600 hover:bg-zinc-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label
                  htmlFor="exam-target-kb"
                  className="block text-xs font-medium text-zinc-700 dark:text-slate-300 mb-1"
                >
                  {hi ? hi.targetKbLabel : 'Max Output Size (KB)'}
                </label>
                <input
                  id="exam-target-kb"
                  type="number"
                  min={15}
                  max={500}
                  value={targetKb}
                  onChange={(e) => setTargetKb(Number(e.target.value) || 50)}
                  className="w-36 rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-zinc-950 dark:text-white"
                />
              </div>

              <div className="space-y-1.5 text-xs text-zinc-800 dark:text-slate-200">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={uppercaseName}
                    onChange={(e) => setUppercaseName(e.target.checked)}
                  />
                  {examLang === 'hi' ? 'नाम बड़े अक्षरों (CAPS) में लिखें' : 'Format name in UPPERCASE'}
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeDopPrefix}
                    onChange={(e) => setIncludeDopPrefix(e.target.checked)}
                  />
                  {examLang === 'hi' ? 'तारीख के आगे "DOP:" लिखें' : 'Include "DOP:" prefix before date'}
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={addBorder}
                    onChange={(e) => setAddBorder(e.target.checked)}
                  />
                  {examLang === 'hi' ? 'चारों तरफ पतला बॉर्डर जोड़ें' : 'Add clean black outer border'}
                </label>
              </div>
            </div>

            <button
              type="button"
              data-testid="run-tool-btn"
              onClick={handleGenerate}
              disabled={processing}
              className="px-6 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50"
            >
              {processing
                ? 'Generating photo...'
                : hi
                  ? hi.runButton
                  : 'Create Name & Date Photo'}
            </button>
          </div>

          <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-xl border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400 mb-3">
              {examLang === 'hi' ? 'लाइव प्रीव्यू' : 'Live Official Strip Preview'}
            </p>
            {livePreviewUrl && (
              <img
                src={livePreviewUrl}
                alt="Live preview of photo with name and date strip"
                data-testid="exam-live-preview"
                className="max-h-72 w-auto rounded border border-zinc-200 shadow-sm"
              />
            )}
          </div>
        </div>
      )}

      {tool.slug === 'photo-signature-joiner' && photoFiles.length > 0 && sigFiles.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-xl border border-zinc-200 dark:border-slate-700 bg-zinc-50/80 dark:bg-slate-800/50 p-5">
          <div className="lg:col-span-6 space-y-4">
            <div>
              <p className="text-xs font-medium text-zinc-700 dark:text-slate-300 mb-2">
                {examLang === 'hi' ? 'लेआउट चुनें' : 'Composite Layout'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'stacked',
                      label: examLang === 'hi' ? 'ऊपर फोटो + नीचे साइन' : 'Stacked (Photo Top)',
                    },
                    {
                      id: 'side-by-side',
                      label: examLang === 'hi' ? 'बाएँ फोटो + दाएँ साइन' : 'Side-by-Side',
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setJoinLayout(item.id)}
                    className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      joinLayout === item.id
                        ? 'bg-zinc-950 dark:bg-blue-600 text-white border-zinc-950 dark:border-blue-600'
                        : 'bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-200 border-zinc-300 dark:border-slate-600'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="join-target-kb"
                className="block text-xs font-medium text-zinc-700 dark:text-slate-300 mb-1"
              >
                {hi ? hi.targetKbLabel : 'Target Max Size (KB)'}
              </label>
              <input
                id="join-target-kb"
                type="number"
                min={20}
                max={500}
                value={joinTargetKb}
                onChange={(e) => setJoinTargetKb(Number(e.target.value) || 50)}
                className="w-36 rounded-lg border border-zinc-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-zinc-950 dark:text-white"
              />
            </div>

            <div className="space-y-2 text-xs text-zinc-800 dark:text-slate-200">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={cleanWhiteSig}
                  onChange={(e) => setCleanWhiteSig(e.target.checked)}
                />
                {examLang === 'hi'
                  ? 'हस्ताक्षर का बैकग्राउंड साफ सफेद करें'
                  : 'Whiten signature paper background & darken ink'}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={joinBorder}
                  onChange={(e) => setJoinBorder(e.target.checked)}
                />
                {examLang === 'hi' ? 'फोटो और साइन बॉक्स पर हल्का बॉर्डर' : 'Add clean box borders'}
              </label>
            </div>

            <button
              type="button"
              data-testid="run-tool-btn"
              onClick={handleGenerate}
              disabled={processing}
              className="px-6 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50"
            >
              {processing
                ? 'Joining locally...'
                : hi
                  ? hi.runButton
                  : 'Join Photo & Signature'}
            </button>
          </div>

          <div className="lg:col-span-6 flex flex-col items-center justify-center rounded-xl border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400 mb-3">
              {examLang === 'hi' ? 'संयुक्त प्रीव्यू' : 'Live Joined Preview'}
            </p>
            {livePreviewUrl && (
              <img
                src={livePreviewUrl}
                alt="Live preview of combined photo and signature"
                data-testid="exam-live-preview"
                className="max-h-72 w-auto rounded border border-zinc-200 shadow-sm"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
