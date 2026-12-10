import { useEffect, useRef, useState } from 'react';
import {
  RotateCw,
  Copy,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Undo2,
  Type,
  Highlighter,
  Eraser,
  PenLine,
  EyeOff,
  Loader2,
} from 'lucide-react';
import type { ToolSpec } from '../../data/tools';
import { FileDropzone } from '../FileDropzone';
import { ResultPanel, type ProcessedOutput } from '../ResultPanel';
import {
  renderPdfThumbnails,
  renderPdfPageCanvas,
  redactPdfPermanentLocal,
  type RenderedPagePreview,
  type RedactionBox,
} from '../../utils/pdfRenderOps';
import {
  organizePdfPages,
  embedAnnotationsToPdf,
  type OrganizeInstruction,
  type PdfVisualAnnotation,
} from '../../utils/pdfLibOps';
import { createSamplePdfFile } from '../../utils/sampleFiles';
import { bytesToBlob } from '../../utils/toolMath';
import { useAppState } from '../../context/AppStateContext';

interface OrgCard extends OrganizeInstruction {
  uid: string;
  previewUrl: string;
}

export function PdfVisualWorkspace({ tool }: { tool: ToolSpec }) {
  const { consumeFilesForTool } = useAppState();
  const [files, setFiles] = useState<File[]>([]);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  // Organize state
  const [orgCards, setOrgCards] = useState<OrgCard[]>([]);

  // Visual page editor / signer / redactor state
  const [pagePreviews, setPagePreviews] = useState<RenderedPagePreview[]>([]);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [pageImageUrl, setPageImageUrl] = useState<string | null>(null);

  // Edit PDF state
  const [editMode, setEditMode] = useState<'text' | 'highlight' | 'whiteout'>('text');
  const [editText, setEditText] = useState('Approved by FormatMitra');
  const [editColor, setEditColor] = useState('#DC2626');
  const [editFontSize, setEditFontSize] = useState(14);
  const [annotations, setAnnotations] = useState<PdfVisualAnnotation[]>([]);

  // Sign PDF state
  const [sigTab, setSigTab] = useState<'draw' | 'type'>('draw');
  const [typedSig, setTypedSig] = useState('Aarav Sharma');
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  // Redact PDF state
  const [redactions, setRedactions] = useState<RedactionBox[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurr, setDragCurr] = useState<{ x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Reset when switching tool slug and pick up handoff files
  useEffect(() => {
    const incoming = consumeFilesForTool(tool.slug);
    setFiles(incoming && incoming.files.length > 0 ? incoming.files : []);
    setPdfBytes(null);
    setOrgCards([]);
    setPagePreviews([]);
    setActivePageIdx(0);
    setPageImageUrl(null);
    setAnnotations([]);
    setRedactions([]);
    setResult(null);
    setError(null);
  }, [tool.slug, consumeFilesForTool]);

  // Load previews when file changes
  useEffect(() => {
    let cancelled = false;
    async function loadFile() {
      if (files.length === 0) {
        setPdfBytes(null);
        setOrgCards([]);
        setPagePreviews([]);
        setPageImageUrl(null);
        return;
      }
      setLoadingPreview(true);
      setError(null);
      setResult(null);
      try {
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        if (cancelled) return;
        setPdfBytes(bytes);
        const thumbs = await renderPdfThumbnails(bytes, tool.slug === 'organize-pdf' ? 0.55 : 0.35);
        if (cancelled) return;
        setPagePreviews(thumbs);
        setActivePageIdx(0);
        if (tool.slug === 'organize-pdf') {
          setOrgCards(
            thumbs.map((t, i) => ({
              uid: `p-${i}-${Date.now()}`,
              sourceIndex: i,
              extraRotation: 0,
              previewUrl: t.dataUrl,
            }))
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to read this PDF file.');
        }
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    }
    loadFile();
    return () => {
      cancelled = true;
    };
  }, [files, tool.slug]);

  // Render crisp full-res active page for Edit / Sign / Redact
  useEffect(() => {
    let cancelled = false;
    async function renderActive() {
      if (!pdfBytes || tool.slug === 'organize-pdf' || pagePreviews.length === 0) return;
      try {
        const canvas = await renderPdfPageCanvas(pdfBytes, activePageIdx + 1, 1.5);
        if (!cancelled) {
          setPageImageUrl(canvas.toDataURL('image/jpeg', 0.9));
        }
      } catch {
        // Fallback to thumbnail
        if (!cancelled && pagePreviews[activePageIdx]) {
          setPageImageUrl(pagePreviews[activePageIdx].dataUrl);
        }
      }
    }
    renderActive();
    return () => {
      cancelled = true;
    };
  }, [pdfBytes, activePageIdx, pagePreviews, tool.slug]);

  // Build typed signature PNG automatically when in type tab
  useEffect(() => {
    if (tool.slug !== 'sign-pdf' || sigTab !== 'type') return;
    const c = document.createElement('canvas');
    c.width = 440;
    c.height = 120;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.font = 'italic 44px Georgia, serif';
    ctx.fillStyle = '#09090B';
    ctx.textBaseline = 'middle';
    ctx.fillText(typedSig.trim() || 'Signature', 18, 62);
    setSigDataUrl(c.toDataURL('image/png'));
  }, [tool.slug, sigTab, typedSig]);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      const sample = await createSamplePdfFile('primary');
      setFiles([sample]);
    } finally {
      setLoadingSample(false);
    }
  };

  // Signature pad drawing handlers
  const handleSigPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    ctx.strokeStyle = '#09090B';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
  };

  const handleSigPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
    ctx.stroke();
  };

  const handleSigPointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = sigCanvasRef.current;
    if (canvas) setSigDataUrl(canvas.toDataURL('image/png'));
  };

  const clearSigCanvas = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setSigDataUrl(null);
  };

  const dataUrlToBytes = (dataUrl: string): Uint8Array => {
    const base64 = dataUrl.split(',')[1] || '';
    const bin = atob(base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  };

  // Click / drag placement on page stage
  const getRelPoint = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = stageRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleStageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const pt = getRelPoint(e);

    if (tool.slug === 'redact-pdf') {
      setDragStart(pt);
      setDragCurr(pt);
      return;
    }

    if (tool.slug === 'sign-pdf') {
      if (!sigDataUrl) {
        setError('Draw or type your signature first, then click on the page to place it.');
        return;
      }
      setError(null);
      setAnnotations((prev) => [
        ...prev,
        {
          pageIndex: activePageIdx,
          type: 'signature',
          xPct: Math.max(0, pt.x - 0.12),
          yPct: Math.max(0, pt.y - 0.03),
          wPct: 0.28,
          pngBytes: dataUrlToBytes(sigDataUrl),
        },
      ]);
      return;
    }

    if (tool.slug === 'edit-pdf') {
      if (editMode === 'text') {
        if (!editText.trim()) return;
        setAnnotations((prev) => [
          ...prev,
          {
            pageIndex: activePageIdx,
            type: 'text',
            xPct: pt.x,
            yPct: pt.y,
            text: editText.trim(),
            fontSize: editFontSize,
            colorHex: editColor,
          },
        ]);
      } else {
        setAnnotations((prev) => [
          ...prev,
          {
            pageIndex: activePageIdx,
            type: editMode,
            xPct: Math.max(0, pt.x - 0.14),
            yPct: Math.max(0, pt.y - 0.015),
            wPct: 0.28,
            hPct: 0.038,
            colorHex: editMode === 'highlight' ? '#FDE047' : '#FFFFFF',
          },
        ]);
      }
    }
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool.slug === 'redact-pdf' && dragStart) {
      setDragCurr(getRelPoint(e));
    }
  };

  const handleStageMouseUp = () => {
    if (tool.slug === 'redact-pdf' && dragStart && dragCurr) {
      const xPct = Math.min(dragStart.x, dragCurr.x);
      const yPct = Math.min(dragStart.y, dragCurr.y);
      const wPct = Math.max(0.05, Math.abs(dragCurr.x - dragStart.x));
      const hPct = Math.max(0.025, Math.abs(dragCurr.y - dragStart.y));
      setRedactions((prev) => [...prev, { pageIndex: activePageIdx, xPct, yPct, wPct, hPct }]);
      setDragStart(null);
      setDragCurr(null);
    }
  };

  const handleSave = async () => {
    if (!pdfBytes) return;
    setProcessing(true);
    setError(null);
    try {
      const baseName = (files[0]?.name || 'document').replace(/\.pdf$/i, '');

      if (tool.slug === 'organize-pdf') {
        const out = await organizePdfPages(
          pdfBytes,
          orgCards.map(({ sourceIndex, extraRotation }) => ({ sourceIndex, extraRotation }))
        );
        setResult({
          blob: bytesToBlob(out, 'application/pdf'),
          filename: `${baseName}-organized.pdf`,
          originalBytes: pdfBytes.byteLength,
          summaryNote: `${orgCards.length} pages saved in your custom order.`,
        });
      } else if (tool.slug === 'redact-pdf') {
        if (redactions.length === 0) {
          throw new Error('Draw at least one black redaction box on the page before applying.');
        }
        const out = await redactPdfPermanentLocal(pdfBytes, redactions);
        setResult({
          blob: bytesToBlob(out, 'application/pdf'),
          filename: `${baseName}-redacted.pdf`,
          originalBytes: pdfBytes.byteLength,
          summaryNote: `${redactions.length} area(s) permanently burned into rasterized pages.`,
        });
      } else {
        if (annotations.length === 0) {
          throw new Error(
            tool.slug === 'sign-pdf'
              ? 'Click anywhere on the PDF preview to place your signature first.'
              : 'Click on the PDF preview to place at least one text box, highlight, or whiteout.'
          );
        }
        const out = await embedAnnotationsToPdf(pdfBytes, annotations);
        setResult({
          blob: bytesToBlob(out, 'application/pdf'),
          filename: `${baseName}-${tool.slug === 'sign-pdf' ? 'signed' : 'edited'}.pdf`,
          originalBytes: pdfBytes.byteLength,
          summaryNote: `${annotations.length} item(s) embedded directly into your PDF.`,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export PDF.');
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
          setFiles([]);
          setAnnotations([]);
          setRedactions([]);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {!pdfBytes && (
        <FileDropzone
          accept=".pdf,application/pdf"
          files={files}
          onFilesChange={setFiles}
          onLoadSample={handleLoadSample}
          sampleButtonLabel="Load Sample 3-Page PDF"
          loadingSample={loadingSample}
        />
      )}

      {loadingPreview && (
        <div className="py-12 text-center text-sm text-zinc-600 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Rendering local page previews...
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* ORGANIZE PDF THUMBNAIL GRID */}
      {pdfBytes && tool.slug === 'organize-pdf' && orgCards.length > 0 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200">
            <p className="text-sm text-zinc-700">
              <span className="font-semibold text-zinc-950">{files[0]?.name}</span> ·{' '}
              <span className="font-mono tabular-nums">{orgCards.length} pages</span>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFiles([])}
                className="px-3.5 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100"
              >
                Change PDF
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={processing}
                className="px-5 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {processing ? 'Saving...' : 'Save Organized PDF'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {orgCards.map((card, idx) => (
              <div
                key={card.uid}
                className="rounded-xl border border-zinc-200 bg-white p-3 flex flex-col items-center gap-2.5"
              >
                <div className="w-full aspect-[3/4] bg-zinc-50 rounded-lg border border-zinc-200 flex items-center justify-center overflow-hidden p-2">
                  <img
                    src={card.previewUrl}
                    alt={`Page ${idx + 1}`}
                    style={{ transform: `rotate(${card.extraRotation}deg)` }}
                    className="max-h-full max-w-full object-contain transition-transform"
                  />
                </div>
                <p className="text-xs font-mono tabular-nums text-zinc-600">
                  Page {idx + 1} (src {card.sourceIndex + 1})
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Move page ${idx + 1} left`}
                    disabled={idx === 0}
                    onClick={() => {
                      const next = [...orgCards];
                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                      setOrgCards(next);
                    }}
                    className="p-1.5 rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-100 disabled:opacity-30"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move page ${idx + 1} right`}
                    disabled={idx === orgCards.length - 1}
                    onClick={() => {
                      const next = [...orgCards];
                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                      setOrgCards(next);
                    }}
                    className="p-1.5 rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-100 disabled:opacity-30"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Rotate page ${idx + 1}`}
                    onClick={() =>
                      setOrgCards((prev) =>
                        prev.map((c, i) =>
                          i === idx ? { ...c, extraRotation: (c.extraRotation + 90) % 360 } : c
                        )
                      )
                    }
                    className="p-1.5 rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Duplicate page ${idx + 1}`}
                    onClick={() => {
                      const clone = { ...card, uid: `dup-${Date.now()}-${Math.random()}` };
                      const next = [...orgCards];
                      next.splice(idx + 1, 0, clone);
                      setOrgCards(next);
                    }}
                    className="p-1.5 rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete page ${idx + 1}`}
                    disabled={orgCards.length <= 1}
                    onClick={() => setOrgCards((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded border border-zinc-200 text-zinc-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VISUAL STAGE FOR EDIT PDF, SIGN PDF, AND REDACT PDF */}
      {pdfBytes && tool.slug !== 'organize-pdf' && pagePreviews.length > 0 && (
        <div className="space-y-5">
          {/* Top toolbar */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-4">
            {tool.slug === 'edit-pdf' && (
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex items-center gap-1 p-1 bg-white border border-zinc-200 rounded-lg">
                  {(
                    [
                      { id: 'text', label: 'Add Text', Icon: Type },
                      { id: 'highlight', label: 'Highlight', Icon: Highlighter },
                      { id: 'whiteout', label: 'Whiteout', Icon: Eraser },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setEditMode(id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        editMode === id
                          ? 'bg-zinc-950 text-white'
                          : 'text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                {editMode === 'text' && (
                  <>
                    <div className="flex-1 min-w-[180px]">
                      <label htmlFor="pdf-edit-text" className="block text-xs font-medium text-zinc-600 mb-1">
                        Text to place on click
                      </label>
                      <input
                        id="pdf-edit-text"
                        type="text"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="pdf-edit-size" className="block text-xs font-medium text-zinc-600 mb-1">
                        Size
                      </label>
                      <input
                        id="pdf-edit-size"
                        type="number"
                        min={8}
                        max={48}
                        value={editFontSize}
                        onChange={(e) => setEditFontSize(Number(e.target.value) || 14)}
                        className="w-20 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="pdf-edit-color" className="block text-xs font-medium text-zinc-600 mb-1">
                        Color
                      </label>
                      <input
                        id="pdf-edit-color"
                        type="color"
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value)}
                        className="h-9 w-11 rounded border border-zinc-300 bg-white p-0.5"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {tool.slug === 'sign-pdf' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 p-1 bg-white border border-zinc-200 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setSigTab('draw')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                        sigTab === 'draw' ? 'bg-zinc-950 text-white' : 'text-zinc-700'
                      }`}
                    >
                      <PenLine className="w-3.5 h-3.5" />
                      Draw Signature
                    </button>
                    <button
                      type="button"
                      onClick={() => setSigTab('type')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                        sigTab === 'type' ? 'bg-zinc-950 text-white' : 'text-zinc-700'
                      }`}
                    >
                      <Type className="w-3.5 h-3.5" />
                      Type Signature
                    </button>
                  </div>
                  <p className="text-xs text-zinc-600">
                    Step 1: Create signature · Step 2: Click on the PDF page below to place it
                  </p>
                </div>

                {sigTab === 'draw' ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <canvas
                      ref={sigCanvasRef}
                      width={420}
                      height={110}
                      onPointerDown={handleSigPointerDown}
                      onPointerMove={handleSigPointerMove}
                      onPointerUp={handleSigPointerUp}
                      onPointerLeave={handleSigPointerUp}
                      className="rounded-lg border border-zinc-300 bg-white touch-none cursor-crosshair max-w-full"
                    />
                    <button
                      type="button"
                      onClick={clearSigCanvas}
                      className="px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100"
                    >
                      Clear Pad
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      value={typedSig}
                      onChange={(e) => setTypedSig(e.target.value)}
                      aria-label="Typed signature text"
                      className="w-64 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                    />
                    {sigDataUrl && (
                      <img
                        src={sigDataUrl}
                        alt="Signature preview"
                        className="h-12 bg-white border border-zinc-200 rounded px-2"
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {tool.slug === 'redact-pdf' && (
              <div className="flex items-center gap-2 text-sm text-zinc-700">
                <EyeOff className="w-4 h-4 text-zinc-900 shrink-0" />
                <span>
                  Click and drag anywhere on the page below to draw permanent black redaction boxes.
                  Boxes are burned into rasterized pages so hidden text cannot be copied.
                </span>
              </div>
            )}

            {/* Page navigation & Save row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-200">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activePageIdx === 0}
                  onClick={() => setActivePageIdx((p) => Math.max(0, p - 1))}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 disabled:opacity-40"
                >
                  Prev Page
                </button>
                <span className="text-xs font-mono tabular-nums text-zinc-700">
                  Page {activePageIdx + 1} / {pagePreviews.length}
                </span>
                <button
                  type="button"
                  disabled={activePageIdx >= pagePreviews.length - 1}
                  onClick={() => setActivePageIdx((p) => Math.min(pagePreviews.length - 1, p + 1))}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 disabled:opacity-40"
                >
                  Next Page
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (tool.slug === 'redact-pdf') setRedactions((r) => r.slice(0, -1));
                    else setAnnotations((a) => a.slice(0, -1));
                  }}
                  disabled={
                    tool.slug === 'redact-pdf' ? redactions.length === 0 : annotations.length === 0
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 disabled:opacity-40"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={processing}
                  className="px-5 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  {processing
                    ? 'Processing...'
                    : tool.slug === 'sign-pdf'
                      ? 'Download Signed PDF'
                      : tool.slug === 'redact-pdf'
                        ? 'Apply Permanent Redaction'
                        : 'Save Edited PDF'}
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Page Preview Stage */}
          <div className="flex justify-center bg-zinc-100 rounded-xl border border-zinc-200 p-4 overflow-auto">
            {pageImageUrl && (
              <div
                ref={stageRef}
                onMouseDown={handleStageMouseDown}
                onMouseMove={handleStageMouseMove}
                onMouseUp={handleStageMouseUp}
                className="relative inline-block shadow-sm border border-zinc-300 bg-white select-none cursor-crosshair max-w-full"
              >
                <img
                  src={pageImageUrl}
                  alt={`PDF page ${activePageIdx + 1}`}
                  draggable={false}
                  className="block max-h-[680px] w-auto"
                />

                {/* Overlay Annotations */}
                {annotations
                  .filter((a) => a.pageIndex === activePageIdx)
                  .map((a, idx) => {
                    if (a.type === 'text') {
                      return (
                        <span
                          key={idx}
                          style={{
                            left: `${a.xPct * 100}%`,
                            top: `${a.yPct * 100}%`,
                            color: a.colorHex,
                            fontSize: `${a.fontSize ?? 14}px`,
                          }}
                          className="absolute font-bold pointer-events-none leading-none whitespace-nowrap"
                        >
                          {a.text}
                        </span>
                      );
                    }
                    if (a.type === 'highlight' || a.type === 'whiteout') {
                      return (
                        <div
                          key={idx}
                          style={{
                            left: `${a.xPct * 100}%`,
                            top: `${a.yPct * 100}%`,
                            width: `${(a.wPct ?? 0.28) * 100}%`,
                            height: `${(a.hPct ?? 0.038) * 100}%`,
                            backgroundColor:
                              a.type === 'whiteout' ? '#FFFFFF' : 'rgba(253, 224, 71, 0.45)',
                          }}
                          className="absolute pointer-events-none border border-zinc-300/60"
                        />
                      );
                    }
                    if (a.type === 'signature' && sigDataUrl) {
                      return (
                        <img
                          key={idx}
                          src={sigDataUrl}
                          alt="Placed signature"
                          style={{
                            left: `${a.xPct * 100}%`,
                            top: `${a.yPct * 100}%`,
                            width: `${(a.wPct ?? 0.28) * 100}%`,
                          }}
                          className="absolute pointer-events-none"
                        />
                      );
                    }
                    return null;
                  })}

                {/* Overlay Redactions */}
                {redactions
                  .filter((r) => r.pageIndex === activePageIdx)
                  .map((r, idx) => (
                    <div
                      key={idx}
                      style={{
                        left: `${r.xPct * 100}%`,
                        top: `${r.yPct * 100}%`,
                        width: `${r.wPct * 100}%`,
                        height: `${r.hPct * 100}%`,
                      }}
                      className="absolute bg-black pointer-events-none"
                    />
                  ))}

                {/* Live Redaction Drag Preview */}
                {dragStart && dragCurr && (
                  <div
                    style={{
                      left: `${Math.min(dragStart.x, dragCurr.x) * 100}%`,
                      top: `${Math.min(dragStart.y, dragCurr.y) * 100}%`,
                      width: `${Math.abs(dragCurr.x - dragStart.x) * 100}%`,
                      height: `${Math.abs(dragCurr.y - dragStart.y) * 100}%`,
                    }}
                    className="absolute bg-black/70 border border-red-500 pointer-events-none"
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
