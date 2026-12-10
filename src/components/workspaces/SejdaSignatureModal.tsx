import { useEffect, useRef, useState } from 'react';
import { X, PenLine, Type, Upload, Eraser } from 'lucide-react';
import type { SejdaSavedSignature } from '../../utils/sejdaEditorTypes';

interface SejdaSignatureModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (sig: SejdaSavedSignature) => void;
}

const TYPED_STYLES = [
  { id: 'georgia', label: 'Classic Cursive', font: 'italic 46px Georgia, "Times New Roman", serif' },
  { id: 'brush', label: 'Handwritten', font: 'italic 48px "Brush Script MT", "Segoe Script", cursive' },
  { id: 'palatino', label: 'Formal Script', font: 'italic 42px "Palatino Linotype", Palatino, serif' },
  { id: 'sans', label: 'Clean Print', font: '600 38px system-ui, -apple-system, sans-serif' },
];

const INK_COLORS = [
  { label: 'Black Ink', hex: '#09090B' },
  { label: 'Royal Blue', hex: '#1D4ED8' },
  { label: 'Dark Navy', hex: '#1E3A8A' },
  { label: 'Crimson', hex: '#B91C1C' },
];

export function SejdaSignatureModal({ open, onClose, onSave }: SejdaSignatureModalProps) {
  const [tab, setTab] = useState<'type' | 'draw' | 'upload'>('type');
  const [typedText, setTypedText] = useState('Aarav Sharma');
  const [selectedStyleIdx, setSelectedStyleIdx] = useState(0);
  const [inkColor, setInkColor] = useState('#09090B');
  const [uploadedPreview, setUploadedPreview] = useState<{ dataUrl: string; w: number; h: number } | null>(null);
  const [hasDrawn, setHasDrawn] = useState(false);

  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const renderTypedSignatureDataUrl = (text: string, fontCss: string, color: string): string => {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 130;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.font = fontCss;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.fillText(text.trim() || 'Signature', 20, 68);
    return c.toDataURL('image/png');
  };

  const handleDrawDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    setHasDrawn(true);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
  };

  const handleDrawMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = drawCanvasRef.current;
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

  const handleDrawUp = () => {
    drawingRef.current = false;
  };

  const clearPad = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        // Normalize to transparent PNG via canvas for reliable pdf-lib embedPng
        const maxW = 500;
        const scale = Math.min(1, maxW / img.width);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        setUploadedPreview({ dataUrl: c.toDataURL('image/png'), w: c.width, h: c.height });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    if (tab === 'type') {
      const style = TYPED_STYLES[selectedStyleIdx];
      const dataUrl = renderTypedSignatureDataUrl(typedText, style.font, inkColor);
      if (!dataUrl) return;
      onSave({
        id: `sig-${Date.now()}`,
        label: typedText.trim() || 'Signature',
        dataUrl,
        width: 480,
        height: 130,
      });
      onClose();
      return;
    }

    if (tab === 'draw') {
      const canvas = drawCanvasRef.current;
      if (!canvas || !hasDrawn) return;
      onSave({
        id: `sig-${Date.now()}`,
        label: 'Drawn Signature',
        dataUrl: canvas.toDataURL('image/png'),
        width: canvas.width,
        height: canvas.height,
      });
      onClose();
      return;
    }

    if (tab === 'upload' && uploadedPreview) {
      onSave({
        id: `sig-${Date.now()}`,
        label: 'Uploaded Signature',
        dataUrl: uploadedPreview.dataUrl,
        width: uploadedPreview.w,
        height: uploadedPreview.h,
      });
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create new signature"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-zinc-950">Create Signature</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close signature dialog"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-4 flex items-center gap-1 border-b border-zinc-200">
          {(
            [
              { id: 'type', label: 'Type', Icon: Type },
              { id: 'draw', label: 'Draw', Icon: PenLine },
              { id: 'upload', label: 'Upload Image', Icon: Upload },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors -mb-px ${
                tab === id
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-zinc-600 hover:text-zinc-950'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-5 space-y-4">
          {/* Ink Color Swatches (Type & Draw) */}
          {tab !== 'upload' && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-zinc-600">Ink color</span>
              <div className="flex items-center gap-2">
                {INK_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={c.label}
                    onClick={() => setInkColor(c.hex)}
                    style={{ backgroundColor: c.hex }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      inkColor === c.hex ? 'border-emerald-600 scale-110' : 'border-zinc-200'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {tab === 'type' && (
            <div className="space-y-3">
              <div>
                <label htmlFor="sejda-sig-input" className="block text-xs font-medium text-zinc-700 mb-1">
                  Your name
                </label>
                <input
                  id="sejda-sig-input"
                  type="text"
                  value={typedText}
                  onChange={(e) => setTypedText(e.target.value)}
                  placeholder="Type your signature..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {TYPED_STYLES.map((st, idx) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStyleIdx(idx)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      selectedStyleIdx === idx
                        ? 'border-emerald-600 bg-emerald-50/40'
                        : 'border-zinc-200 bg-white hover:border-zinc-400'
                    }`}
                  >
                    <p className="text-[11px] text-zinc-500 mb-1">{st.label}</p>
                    <p
                      style={{
                        color: inkColor,
                        fontFamily:
                          st.id === 'brush'
                            ? '"Brush Script MT", "Segoe Script", cursive'
                            : st.id === 'sans'
                              ? 'system-ui, sans-serif'
                              : 'Georgia, serif',
                        fontStyle: st.id === 'sans' ? 'normal' : 'italic',
                      }}
                      className="text-2xl truncate leading-tight"
                    >
                      {typedText.trim() || 'Signature'}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'draw' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-zinc-600">
                <span>Draw your signature with mouse, trackpad, or touch</span>
                <button
                  type="button"
                  onClick={clearPad}
                  className="inline-flex items-center gap-1 text-zinc-700 hover:text-red-600 font-medium"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>
              <canvas
                ref={drawCanvasRef}
                width={460}
                height={150}
                onPointerDown={handleDrawDown}
                onPointerMove={handleDrawMove}
                onPointerUp={handleDrawUp}
                onPointerLeave={handleDrawUp}
                className="w-full h-36 rounded-xl border border-zinc-300 bg-zinc-50/60 touch-none cursor-crosshair"
              />
            </div>
          )}

          {tab === 'upload' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-8 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 hover:border-zinc-400 text-sm font-medium text-zinc-700 flex flex-col items-center gap-2"
              >
                <Upload className="w-5 h-5 text-zinc-500" />
                Choose Signature Image (PNG or JPG)
              </button>
              {uploadedPreview && (
                <div className="rounded-xl border border-zinc-200 p-3 bg-white flex justify-center">
                  <img
                    src={uploadedPreview.dataUrl}
                    alt="Uploaded signature preview"
                    className="max-h-24 w-auto object-contain"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="save-signature-btn"
            onClick={handleSave}
            disabled={(tab === 'draw' && !hasDrawn) || (tab === 'upload' && !uploadedPreview)}
            className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-40"
          >
            Save Signature
          </button>
        </div>
      </div>
    </div>
  );
}
