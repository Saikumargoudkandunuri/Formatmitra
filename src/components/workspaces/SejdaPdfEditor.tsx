import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Type,
  Link2,
  FormInput,
  Image as ImageIcon,
  PenLine,
  Eraser,
  Highlighter,
  Shapes,
  Search,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  ChevronDown,
  Bold,
  Italic,
  Trash2,
  Copy,
  Check,
  X,
  Plus,
  RotateCw,
  RotateCcw,
  Upload,
  ArrowUp,
  ArrowDown,
  Loader2,
  Move,
  CheckSquare,
  ListFilter,
  Square,
  Circle,
  Minus,
  ArrowUpRight,
  Pencil,
  Strikethrough,
  Underline,
  FilePlus2,
} from 'lucide-react';
import { FileDropzone } from '../FileDropzone';
import { ResultPanel, type ProcessedOutput } from '../ResultPanel';
import { SejdaSignatureModal } from './SejdaSignatureModal';
import { loadSejdaPdfPagesLocal } from '../../utils/pdfRenderOps';
import {
  applySejdaEditsToPdf,
  findAndReplaceTextInDocument,
} from '../../utils/sejdaEditorOps';
import type {
  DetectedPdfTextBlock,
  SejdaCustomFont,
  SejdaEditorSnapshot,
  SejdaFontFamily,
  SejdaOverlayObject,
  SejdaPageState,
  SejdaSavedSignature,
  SejdaToolMode,
} from '../../utils/sejdaEditorTypes';
import { createSamplePdfFile } from '../../utils/sampleFiles';
import { bytesToBlob } from '../../utils/toolMath';
import { useAppState } from '../../context/AppStateContext';

interface SejdaPdfEditorProps {
  onEditingStateChange?: (editing: boolean) => void;
}

const FONT_CSS_MAP: Record<SejdaFontFamily, string> = {
  Helvetica: 'Arial, Helvetica, sans-serif',
  TimesRoman: 'Georgia, "Times New Roman", serif',
  Courier: '"Courier New", Courier, monospace',
};

const QUICK_COLORS = ['#111827', '#1D4ED8', '#DC2626', '#15803D', '#7C3AED', '#B45309'];
const HIGHLIGHT_COLORS = ['#FDE047', '#86EFAC', '#93C5FD', '#F9A8D4'];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createSampleStampDataUrl(): { dataUrl: string; w: number; h: number } {
  const c = document.createElement('canvas');
  c.width = 280;
  c.height = 100;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.strokeStyle = '#15803D';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 268, 88);
    ctx.strokeStyle = '#15803D';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(12, 12, 256, 76);
    ctx.fillStyle = '#15803D';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('APPROVED', 140, 44);
    ctx.font = '600 12px monospace';
    ctx.fillText('VERIFIED LOCALLY', 140, 70);
  }
  return { dataUrl: c.toDataURL('image/png'), w: 280, h: 100 };
}

export function SejdaPdfEditor({ onEditingStateChange }: SejdaPdfEditorProps) {
  const { consumeFilesForTool } = useAppState();
  const [files, setFiles] = useState<File[]>(() => {
    const incoming = consumeFilesForTool('edit-pdf');
    return incoming && incoming.files.length > 0 ? incoming.files : [];
  });
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  // Core document state + undo/redo stacks + extracted/custom fonts
  const [pages, setPages] = useState<SejdaPageState[]>([]);
  const [detectedBlocks, setDetectedBlocks] = useState<DetectedPdfTextBlock[]>([]);
  const [extractedFonts, setExtractedFonts] = useState<Record<string, Uint8Array>>({});
  const [customFonts, setCustomFonts] = useState<SejdaCustomFont[]>([]);
  const [objects, setObjects] = useState<SejdaOverlayObject[]>([]);
  const [undoStack, setUndoStack] = useState<SejdaEditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<SejdaEditorSnapshot[]>([]);

  // Active tool & menus
  const [activeTool, setActiveTool] = useState<SejdaToolMode>('text');
  const [openMenu, setOpenMenu] = useState<'forms' | 'images' | 'sign' | 'annotate' | 'shapes' | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  // Saved signatures & pending image/signature placement
  const [signatures, setSignatures] = useState<SejdaSavedSignature[]>([]);
  const [activeSignatureId, setActiveSignatureId] = useState<string | null>(null);
  const [sigModalOpen, setSigModalOpen] = useState(false);
  const [pendingImage, setPendingImage] = useState<{ dataUrl: string; mime: 'image/png' | 'image/jpeg'; aspect: number } | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const fontUploadTargetIdRef = useRef<string | null>(null);

  // Find & Replace bar
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [replaceNotice, setReplaceNotice] = useState<string | null>(null);

  // Live drawing / dragging interaction state
  const [drawDraft, setDrawDraft] = useState<{
    pageUid: string;
    startX: number;
    startY: number;
    currX: number;
    currY: number;
    points?: { xPct: number; yPct: number }[];
  } | null>(null);

  const dragOpRef = useRef<{
    type: 'move' | 'resize';
    objId: string;
    pageEl: HTMLDivElement;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    snapshotTaken: boolean;
  } | null>(null);

  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const deskRef = useRef<HTMLDivElement | null>(null);
  const [deskWidth, setDeskWidth] = useState<number>(840);

  useEffect(() => {
    onEditingStateChange?.(Boolean(pdfBytes && !result));
  }, [pdfBytes, result, onEditingStateChange]);

  // Deselect any active object when switching tools so floating popovers never obscure placement
  useEffect(() => {
    setSelectedId(null);
  }, [activeTool]);

  // Track available desk width so PDF pages fit cleanly on both mobile (390px) and desktop (1440px)
  useEffect(() => {
    const el = deskRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setDeskWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [pdfBytes, result]);

  // Close dropdown menus on outside click
  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  // Load PDF pages + clickable text blocks when files change
  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (files.length === 0) {
        setPdfBytes(null);
        setPages([]);
        setDetectedBlocks([]);
        setExtractedFonts({});
        setObjects([]);
        setUndoStack([]);
        setRedoStack([]);
        setSelectedId(null);
        return;
      }
      setLoadingPdf(true);
      setError(null);
      setResult(null);
      try {
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        if (cancelled) return;
        // Render at lossless HiDPI PNG quality (~216-240 DPI) and extract exact PDF fonts + ink/bg colors
        const loaded = await loadSejdaPdfPagesLocal(bytes, undefined, 40);
        if (cancelled) return;
        setPdfBytes(bytes);
        setPages(loaded.pages);
        setDetectedBlocks(loaded.textBlocks);
        setExtractedFonts(loaded.extractedFonts);
        setObjects([]);
        setUndoStack([]);
        setRedoStack([]);
        setSelectedId(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to open this PDF file.');
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [files]);

  const pushSnapshot = useCallback(
    (nextPages: SejdaPageState[], nextObjects: SejdaOverlayObject[]) => {
      setUndoStack((prev) => [...prev.slice(-39), { pages, objects }]);
      setRedoStack([]);
      setPages(nextPages);
      setObjects(nextObjects);
    },
    [pages, objects]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, { pages, objects }]);
    setUndoStack((u) => u.slice(0, -1));
    setPages(prev.pages);
    setObjects(prev.objects);
    setSelectedId(null);
  }, [undoStack, pages, objects]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, { pages, objects }]);
    setRedoStack((r) => r.slice(0, -1));
    setPages(next.pages);
    setObjects(next.objects);
    setSelectedId(null);
  }, [redoStack, pages, objects]);

  // Global keyboard shortcuts (Ctrl+Z, Ctrl+Y, Delete/Escape)
  useEffect(() => {
    if (!pdfBytes || result) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isEditingInput) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !isEditingInput) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      } else if (e.key === 'Escape') {
        setSelectedId(null);
        setOpenMenu(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && !isEditingInput) {
        e.preventDefault();
        deleteObject(selectedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pdfBytes, result, selectedId, handleUndo, handleRedo]);

  // Window pointer move/up for smooth drag & resize of overlay objects
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const op = dragOpRef.current;
      if (!op) return;
      const rect = op.pageEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dxPct = (e.clientX - op.startClientX) / rect.width;
      const dyPct = (e.clientY - op.startClientY) / rect.height;

      if (!op.snapshotTaken && (Math.abs(dxPct) > 0.002 || Math.abs(dyPct) > 0.002)) {
        op.snapshotTaken = true;
        setUndoStack((prev) => [...prev.slice(-39), { pages, objects }]);
        setRedoStack([]);
      }

      setObjects((prev) =>
        prev.map((obj) => {
          if (obj.id !== op.objId || obj.kind === 'freehand') return obj;
          if (op.type === 'move') {
            return {
              ...obj,
              xPct: Math.max(0, Math.min(0.97, op.origX + dxPct)),
              yPct: Math.max(0, Math.min(0.97, op.origY + dyPct)),
            };
          }
          if ('wPct' in obj && 'hPct' in obj) {
            return {
              ...obj,
              wPct: Math.max(0.025, Math.min(1 - obj.xPct, op.origW + dxPct)),
              hPct: Math.max(0.018, Math.min(1 - obj.yPct, op.origH + dyPct)),
            };
          }
          return obj;
        })
      );
    };

    const onMouseUp = () => {
      dragOpRef.current = null;
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [pages, objects]);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      const sample = await createSamplePdfFile('primary');
      setFiles([sample]);
    } finally {
      setLoadingSample(false);
    }
  };

  const updateObject = (id: string, updater: (obj: SejdaOverlayObject) => SejdaOverlayObject, recordHistory = false) => {
    if (recordHistory) {
      setUndoStack((prev) => [...prev.slice(-39), { pages, objects }]);
      setRedoStack([]);
    }
    setObjects((prev) => prev.map((o) => (o.id === id ? updater(o) : o)));
  };

  const deleteObject = (id: string) => {
    const target = objects.find((o) => o.id === id);
    if (!target) return;
    // If deleting an edited existing PDF text block, keep a whiteout mask (`deleted: true`) so the original PDF text disappears!
    if (target.kind === 'text' && target.sourceBlockId && !target.deleted) {
      pushSnapshot(
        pages,
        objects.map((o) => (o.id === id && o.kind === 'text' ? { ...o, deleted: true, text: '' } : o))
      );
    } else {
      pushSnapshot(
        pages,
        objects.filter((o) => o.id !== id)
      );
    }
    setSelectedId(null);
  };

  const duplicateObject = (id: string) => {
    const target = objects.find((o) => o.id === id);
    if (!target || target.kind === 'freehand') return;
    const copy: SejdaOverlayObject = {
      ...target,
      id: makeId(target.kind),
      ...(target.kind === 'text' ? { sourceBlockId: undefined } : {}),
      xPct: Math.min(0.85, target.xPct + 0.025),
      yPct: Math.min(0.88, target.yPct + 0.025),
    } as SejdaOverlayObject;
    pushSnapshot(pages, [...objects, copy]);
    setSelectedId(copy.id);
  };

  // Click an existing detected PDF text block -> turn it into an editable inline text box with exact original font, ink, bg & baseline
  const activateExistingTextBlock = (blk: DetectedPdfTextBlock) => {
    const existing = objects.find((o) => o.kind === 'text' && o.sourceBlockId === blk.id);
    if (existing) {
      if (existing.kind === 'text' && existing.deleted) {
        updateObject(
          existing.id,
          (o) => (o.kind === 'text' ? { ...o, deleted: false, text: blk.originalText } : o),
          true
        );
      }
      setSelectedId(existing.id);
      return;
    }

    const newObj: SejdaOverlayObject = {
      id: makeId('txt'),
      pageUid: blk.pageUid,
      kind: 'text',
      sourceBlockId: blk.id,
      origXPct: blk.xPct,
      origYPct: blk.yPct,
      origWPct: blk.wPct,
      origHPct: blk.hPct,
      textStartXPct: blk.textStartXPct,
      baselineYPct: blk.baselineYPct,
      origFontFamily: blk.fontFamily,
      origBold: blk.bold,
      origItalic: blk.italic,
      origFontSizePt: blk.fontSizePt,
      origColorHex: blk.colorHex,
      origBackgroundHex: blk.backgroundHex,
      xPct: blk.textStartXPct,
      yPct: blk.yPct,
      wPct: Math.max(blk.wPct + 0.04, 0.16),
      hPct: Math.max(blk.hPct, 0.016),
      text: blk.originalText,
      fontSizePt: blk.fontSizePt,
      fontFamily: blk.fontFamily,
      bold: blk.bold,
      italic: blk.italic,
      colorHex: blk.colorHex,
      backgroundHex: blk.backgroundHex,
      originalFontName: blk.originalFontName,
      cssFontFamily: blk.cssFontFamily,
      embeddedFontKey: blk.embeddedFontKey,
      useOriginalFont: true,
    };
    pushSnapshot(pages, [...objects, newObj]);
    setSelectedId(newObj.id);
  };

  // Load a user-uploaded .ttf or .otf font directly into browser CSS FontFace + pdf-lib fontkit registry
  const handleCustomFontSelect = async (file: File | undefined) => {
    if (!file) return;
    try {
      const ab = await file.arrayBuffer();
      const bytes = new Uint8Array(ab);
      const id = makeId('cfont');
      const cleanLabel = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Custom Font';
      const cssFamily = `SejdaCustomFont_${id.replace(/[^a-zA-Z0-9]/g, '')}`;

      if (typeof FontFace !== 'undefined' && typeof document !== 'undefined' && document.fonts) {
        const ff = new FontFace(cssFamily, ab);
        await ff.load();
        document.fonts.add(ff);
      }

      const newFont: SejdaCustomFont = { id, name: cleanLabel, cssFamily, bytes };
      setCustomFonts((prev) => [...prev, newFont]);

      const targetId = fontUploadTargetIdRef.current || selectedId;
      if (targetId) {
        updateObject(
          targetId,
          (o) =>
            o.kind === 'text'
              ? { ...o, customFontId: id, useOriginalFont: false }
              : o,
          true
        );
      }
      fontUploadTargetIdRef.current = null;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this font file. Please use a valid .ttf or .otf font.');
    }
  };

  // Page management operations (exact Sejda per-page bar)
  const insertBlankPageAfter = (idx: number) => {
    const refPage = pages[idx];
    const blank: SejdaPageState = {
      uid: makeId('blank'),
      sourcePageIndex: null,
      extraRotation: 0,
      widthPt: refPage?.widthPt || 595.28,
      heightPt: refPage?.heightPt || 841.89,
      previewUrl: '',
    };
    const next = [...pages];
    next.splice(idx + 1, 0, blank);
    pushSnapshot(next, objects);
  };

  const duplicatePage = (idx: number) => {
    const orig = pages[idx];
    const cloneUid = makeId('dup');
    const clone: SejdaPageState = { ...orig, uid: cloneUid };
    const nextPages = [...pages];
    nextPages.splice(idx + 1, 0, clone);
    // Also clone detected blocks for that page so the duplicated page is editable
    const origBlocks = detectedBlocks.filter((b) => b.pageUid === orig.uid);
    if (origBlocks.length > 0) {
      setDetectedBlocks((prev) => [
        ...prev,
        ...origBlocks.map((b) => ({ ...b, id: makeId('blk'), pageUid: cloneUid })),
      ]);
    }
    pushSnapshot(nextPages, objects);
  };

  const rotatePage = (idx: number) => {
    const next = pages.map((p, i) =>
      i === idx ? { ...p, extraRotation: (p.extraRotation + 90) % 360 } : p
    );
    pushSnapshot(next, objects);
  };

  const movePage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= pages.length) return;
    const next = [...pages];
    [next[idx], next[target]] = [next[target], next[idx]];
    pushSnapshot(next, objects);
  };

  const deletePage = (idx: number) => {
    if (pages.length <= 1) return;
    const removedUid = pages[idx].uid;
    pushSnapshot(
      pages.filter((_, i) => i !== idx),
      objects.filter((o) => o.pageUid !== removedUid)
    );
  };

  // Find & Replace matching count preview
  const findMatchCount = useMemo(() => {
    if (!findQuery) return 0;
    const res = findAndReplaceTextInDocument(detectedBlocks, objects, findQuery, findQuery, matchCase);
    return res.replacedCount;
  }, [detectedBlocks, objects, findQuery, matchCase]);

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const res = findAndReplaceTextInDocument(detectedBlocks, objects, findQuery, replaceQuery, matchCase);
    if (res.replacedCount > 0) {
      pushSnapshot(pages, res.nextObjects);
      setReplaceNotice(`Replaced ${res.replacedCount} occurrence${res.replacedCount === 1 ? '' : 's'} across document.`);
    } else {
      setReplaceNotice('No matching text found.');
    }
  };

  // Handle uploading an image for placement
  const handleImageFileSelect = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const maxW = 900;
        const scale = Math.min(1, maxW / img.width);
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        setPendingImage({
          dataUrl: c.toDataURL('image/png'),
          mime: 'image/png',
          aspect: c.width / c.height,
        });
        setActiveTool('image');
        setOpenMenu(null);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  // Stage pointer handlers for clicking/dragging on a specific PDF page
  const getPageRelCoords = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      rect,
    };
  };

  const isDragDrawTool = (mode: SejdaToolMode) =>
    mode === 'whiteout' ||
    mode === 'links' ||
    mode === 'highlight' ||
    mode === 'strikethrough' ||
    mode === 'underline' ||
    mode === 'freehand' ||
    mode === 'shape-rect' ||
    mode === 'shape-ellipse' ||
    mode === 'shape-line' ||
    mode === 'shape-arrow';

  const handlePageMouseDown = (page: SejdaPageState, e: React.MouseEvent<HTMLDivElement>) => {
    const targetEl = e.target as HTMLElement;
    if (targetEl.closest('[data-overlay-control="true"]')) return;
    // Allow non-text tools (Forms, Sign, Whiteout, Links, Annotate, Shapes, Images) to place right over existing text blocks
    const clickedOverlay = targetEl.closest('[data-overlay-item="true"]') as HTMLElement | null;
    if (clickedOverlay) {
      const overlayKind = clickedOverlay.getAttribute('data-overlay-kind');
      if (activeTool === 'text' || overlayKind !== 'text') return;
    }
    setOpenMenu(null);

    const pt = getPageRelCoords(e);

    if (isDragDrawTool(activeTool)) {
      setSelectedId(null);
      setDrawDraft({
        pageUid: page.uid,
        startX: pt.x,
        startY: pt.y,
        currX: pt.x,
        currY: pt.y,
        points: activeTool === 'freehand' ? [{ xPct: pt.x, yPct: pt.y }] : undefined,
      });
      return;
    }

    if (activeTool === 'text') {
      // If user already had an item selected, clicking blank space deselects first OR creates new text
      const newObj: SejdaOverlayObject = {
        id: makeId('txt'),
        pageUid: page.uid,
        kind: 'text',
        xPct: Math.min(0.8, pt.x),
        yPct: Math.max(0, pt.y - 0.012),
        wPct: 0.28,
        hPct: 0.036,
        text: 'Type your text here',
        fontSizePt: 14,
        fontFamily: 'Helvetica',
        bold: false,
        italic: false,
        colorHex: '#111827',
      };
      pushSnapshot(pages, [...objects, newObj]);
      setSelectedId(newObj.id);
      return;
    }

    if (activeTool === 'form-text' || activeTool === 'form-textarea' || activeTool === 'form-checkbox' || activeTool === 'form-dropdown') {
      const formType =
        activeTool === 'form-textarea'
          ? 'textarea'
          : activeTool === 'form-checkbox'
            ? 'checkbox'
            : activeTool === 'form-dropdown'
              ? 'dropdown'
              : 'text';
      const wPct = formType === 'checkbox' ? 0.034 : 0.28;
      const hPct = formType === 'checkbox' ? 0.025 : formType === 'textarea' ? 0.09 : 0.036;
      const newForm: SejdaOverlayObject = {
        id: makeId('form'),
        pageUid: page.uid,
        kind: 'form',
        formType,
        fieldName: `${formType}_field_${objects.filter((o) => o.kind === 'form').length + 1}`,
        defaultValue: formType === 'dropdown' ? 'Option 1' : '',
        checked: formType === 'checkbox' ? true : undefined,
        options: formType === 'dropdown' ? ['Option 1', 'Option 2', 'Option 3'] : undefined,
        xPct: Math.max(0, Math.min(1 - wPct, pt.x - wPct / 2)),
        yPct: Math.max(0, Math.min(1 - hPct, pt.y - hPct / 2)),
        wPct,
        hPct,
      };
      pushSnapshot(pages, [...objects, newForm]);
      setSelectedId(newForm.id);
      return;
    }

    if (activeTool === 'stamp-check' || activeTool === 'stamp-cross' || activeTool === 'stamp-dot') {
      const symbol = activeTool === 'stamp-check' ? 'check' : activeTool === 'stamp-cross' ? 'cross' : 'dot';
      const stamp: SejdaOverlayObject = {
        id: makeId('stamp'),
        pageUid: page.uid,
        kind: 'stamp',
        symbol,
        xPct: pt.x,
        yPct: pt.y,
        sizePt: 18,
        colorHex: symbol === 'check' ? '#15803D' : symbol === 'cross' ? '#DC2626' : '#111827',
      };
      pushSnapshot(pages, [...objects, stamp]);
      setSelectedId(stamp.id);
      return;
    }

    if (activeTool === 'sign') {
      const sig = signatures.find((s) => s.id === activeSignatureId) || signatures[0];
      if (!sig) {
        setSigModalOpen(true);
        return;
      }
      const wPct = 0.24;
      const pageAspect = page.widthPt / page.heightPt;
      const sigAspect = sig.width / Math.max(1, sig.height);
      const hPct = Math.max(0.035, Math.min(0.2, (wPct * pageAspect) / sigAspect));
      const sigObj: SejdaOverlayObject = {
        id: makeId('sig'),
        pageUid: page.uid,
        kind: 'signature',
        xPct: Math.max(0, Math.min(1 - wPct, pt.x - wPct / 2)),
        yPct: Math.max(0, Math.min(1 - hPct, pt.y - hPct / 2)),
        wPct,
        hPct,
        dataUrl: sig.dataUrl,
        mime: 'image/png',
      };
      pushSnapshot(pages, [...objects, sigObj]);
      setSelectedId(sigObj.id);
      return;
    }

    if (activeTool === 'image') {
      if (!pendingImage) {
        imageInputRef.current?.click();
        return;
      }
      const wPct = 0.26;
      const pageAspect = page.widthPt / page.heightPt;
      const hPct = Math.max(0.04, Math.min(0.35, (wPct * pageAspect) / Math.max(0.2, pendingImage.aspect)));
      const imgObj: SejdaOverlayObject = {
        id: makeId('img'),
        pageUid: page.uid,
        kind: 'image',
        xPct: Math.max(0, Math.min(1 - wPct, pt.x - wPct / 2)),
        yPct: Math.max(0, Math.min(1 - hPct, pt.y - hPct / 2)),
        wPct,
        hPct,
        dataUrl: pendingImage.dataUrl,
        mime: pendingImage.mime,
      };
      pushSnapshot(pages, [...objects, imgObj]);
      setSelectedId(imgObj.id);
    }
  };

  const handlePageMouseMove = (page: SejdaPageState, e: React.MouseEvent<HTMLDivElement>) => {
    if (!drawDraft || drawDraft.pageUid !== page.uid) return;
    const pt = getPageRelCoords(e);
    setDrawDraft((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        currX: pt.x,
        currY: pt.y,
        points: prev.points ? [...prev.points, { xPct: pt.x, yPct: pt.y }] : undefined,
      };
    });
  };

  const handlePageMouseUp = (page: SejdaPageState) => {
    if (!drawDraft || drawDraft.pageUid !== page.uid) return;

    if (activeTool === 'freehand') {
      const pts = drawDraft.points || [];
      if (pts.length >= 2) {
        const stroke: SejdaOverlayObject = {
          id: makeId('draw'),
          pageUid: page.uid,
          kind: 'freehand',
          points: pts,
          strokeHex: '#DC2626',
          strokeWidth: 2,
        };
        pushSnapshot(pages, [...objects, stroke]);
        setSelectedId(stroke.id);
      }
      setDrawDraft(null);
      return;
    }

    const rawW = Math.abs(drawDraft.currX - drawDraft.startX);
    const rawH = Math.abs(drawDraft.currY - drawDraft.startY);
    const xPct = Math.min(drawDraft.startX, drawDraft.currX);
    const yPct = Math.min(drawDraft.startY, drawDraft.currY);
    const wPct = Math.max(0.06, rawW);
    const hPct = Math.max(0.025, rawH);

    let created: SejdaOverlayObject | null = null;
    if (activeTool === 'whiteout') {
      created = {
        id: makeId('whiteout'),
        pageUid: page.uid,
        kind: 'whiteout',
        xPct,
        yPct,
        wPct: Math.max(0.14, rawW),
        hPct: Math.max(0.032, rawH),
        fillHex: '#FFFFFF',
        borderHex: 'transparent',
        borderWidth: 0,
      };
    } else if (activeTool === 'links') {
      created = {
        id: makeId('link'),
        pageUid: page.uid,
        kind: 'link',
        xPct,
        yPct,
        wPct: Math.max(0.16, rawW),
        hPct: Math.max(0.032, rawH),
        linkType: 'url',
        url: 'https://formatmitra.dpdns.org',
        targetPage: 1,
      };
    } else if (activeTool === 'highlight' || activeTool === 'strikethrough' || activeTool === 'underline') {
      created = {
        id: makeId(activeTool),
        pageUid: page.uid,
        kind: activeTool,
        xPct,
        yPct,
        wPct: Math.max(0.18, rawW),
        hPct: Math.max(0.024, rawH),
        colorHex: activeTool === 'highlight' ? '#FDE047' : activeTool === 'strikethrough' ? '#DC2626' : '#2563EB',
      };
    } else if (activeTool.startsWith('shape-')) {
      const shapeType = activeTool.replace('shape-', '') as 'rect' | 'ellipse' | 'line' | 'arrow';
      created = {
        id: makeId('shape'),
        pageUid: page.uid,
        kind: 'shape',
        shapeType,
        xPct: shapeType === 'line' || shapeType === 'arrow' ? drawDraft.startX : xPct,
        yPct: shapeType === 'line' || shapeType === 'arrow' ? drawDraft.startY : yPct,
        wPct:
          shapeType === 'line' || shapeType === 'arrow'
            ? Math.abs(drawDraft.currX - drawDraft.startX) < 0.02
              ? 0.18
              : drawDraft.currX - drawDraft.startX
            : Math.max(0.12, wPct),
        hPct:
          shapeType === 'line' || shapeType === 'arrow'
            ? drawDraft.currY - drawDraft.startY
            : Math.max(0.06, hPct),
        strokeHex: '#DC2626',
        fillHex: 'transparent',
        strokeWidth: 2,
      };
    }

    if (created) {
      pushSnapshot(pages, [...objects, created]);
      setSelectedId(created.id);
    }
    setDrawDraft(null);
  };

  const startDragOrResize = (
    type: 'move' | 'resize',
    obj: SejdaOverlayObject,
    e: React.MouseEvent
  ) => {
    if (obj.kind === 'freehand') return;
    e.stopPropagation();
    const pageEl = (e.currentTarget as HTMLElement).closest('[data-pdf-page-stage="true"]') as HTMLDivElement | null;
    if (!pageEl) return;
    setSelectedId(obj.id);
    dragOpRef.current = {
      type,
      objId: obj.id,
      pageEl,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: obj.xPct,
      origY: obj.yPct,
      origW: 'wPct' in obj ? obj.wPct : 0.04,
      origH: 'hPct' in obj ? obj.hPct : 0.04,
      snapshotTaken: false,
    };
  };

  const handleApplyChanges = async () => {
    if (!pdfBytes) return;
    setProcessing(true);
    setError(null);
    try {
      const fontRegistry: Record<string, Uint8Array> = { ...extractedFonts };
      for (const cf of customFonts) {
        fontRegistry[cf.id] = cf.bytes;
      }
      const outBytes = await applySejdaEditsToPdf(pdfBytes, pages, objects, fontRegistry);
      const baseName = (files[0]?.name || 'document').replace(/\.pdf$/i, '');
      setResult({
        blob: bytesToBlob(outBytes, 'application/pdf'),
        filename: `${baseName}-edited.pdf`,
        originalBytes: pdfBytes.byteLength,
        summaryNote: `Applied ${objects.length} edit${objects.length === 1 ? '' : 's'} across ${pages.length} page${pages.length === 1 ? '' : 's'} with exact vector typography locally in your browser.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply edits to PDF.');
    } finally {
      setProcessing(false);
    }
  };

  // Track which existing PDF text blocks are already converted into overlays
  const editedBlockIds = useMemo(() => {
    const set = new Set<string>();
    for (const o of objects) {
      if (o.kind === 'text' && o.sourceBlockId) set.add(o.sourceBlockId);
    }
    return set;
  }, [objects]);

  const activeToolHint = useMemo(() => {
    switch (activeTool) {
      case 'text':
        return 'Click any existing PDF text to edit it in place, or click empty space to add new text.';
      case 'links':
        return 'Click and drag across text or an area to add a clickable web link or internal page jump.';
      case 'whiteout':
        return 'Click and drag to cover unwanted text, numbers, or graphics with a crisp whiteout mask.';
      case 'form-text':
      case 'form-textarea':
      case 'form-checkbox':
      case 'form-dropdown':
        return 'Click anywhere on the document to place a real fillable PDF form field.';
      case 'stamp-check':
      case 'stamp-cross':
      case 'stamp-dot':
        return 'Click on any checkbox or form option to place a clean checkmark, cross, or dot.';
      case 'sign':
        return signatures.length > 0
          ? 'Click anywhere on the page to place your saved signature.'
          : 'Create your signature first, then click the page to place it.';
      case 'image':
        return pendingImage
          ? 'Click anywhere on the page to place your image, then drag corners to resize.'
          : 'Choose an image or stamp from the Images menu to insert.';
      case 'highlight':
      case 'strikethrough':
      case 'underline':
        return `Click and drag across text to apply a ${activeTool}.`;
      case 'freehand':
        return 'Click and drag freely on the page to draw smooth vector ink strokes.';
      default:
        return 'Click and drag on the page to draw your shape.';
    }
  }, [activeTool, signatures.length, pendingImage]);

  if (result) {
    return (
      <div className="space-y-4">
        <ResultPanel
          result={result}
          currentSlug="edit-pdf"
          onReset={() => {
            setResult(null);
            setFiles([]);
          }}
        />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setResult(null)}
            className="text-xs font-medium text-zinc-700 hover:text-zinc-950 underline underline-offset-4"
          >
            Continue editing this PDF
          </button>
        </div>
      </div>
    );
  }

  if (!pdfBytes && !loadingPdf) {
    return (
      <div className="space-y-4">
        <FileDropzone
          accept=".pdf,application/pdf"
          files={files}
          onFilesChange={setFiles}
          onLoadSample={handleLoadSample}
          sampleButtonLabel="Load Sample 3-Page PDF"
          loadingSample={loadingSample}
          label="Upload PDF file to edit"
          helperText="Click existing text to edit, whiteout, add links, fillable forms, signatures & shapes — 100% browser-local."
        />
        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}
      </div>
    );
  }

  if (loadingPdf) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto" />
        <p className="text-sm font-medium text-zinc-800">Preparing interactive PDF editor &amp; text layer...</p>
        <p className="text-xs text-zinc-500">Extracting editable text blocks locally in your browser.</p>
      </div>
    );
  }

  const totalEditsCount =
    objects.length +
    pages.filter((p) => p.sourcePageIndex === null || p.extraRotation !== 0).length;

  return (
    <div className="space-y-0 -mx-5 sm:-mx-8 -mt-5 sm:-mt-8 -mb-5 sm:-mb-8" data-testid="sejda-editor-root">
      {/* Hidden image picker input */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          handleImageFileSelect(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="sr-only"
      />
      {/* Hidden custom font (.ttf/.otf) picker input */}
      <input
        ref={fontInputRef}
        type="file"
        accept=".ttf,.otf,font/ttf,font/otf"
        onChange={(e) => {
          void handleCustomFontSelect(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="sr-only"
      />

      {/* TOP SEJDA-STYLE EDITOR TOOLBAR */}
      <div
        ref={toolbarRef}
        className="sm:sticky sm:top-16 z-30 bg-white border-b border-zinc-200 rounded-t-2xl"
      >
        <div className="px-3 sm:px-4 py-2 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {/* Text */}
          <button
            type="button"
            data-testid="tool-btn-text"
            onClick={() => {
              setActiveTool('text');
              setOpenMenu(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTool === 'text'
                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/30'
                : 'text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <Type className="w-4 h-4" aria-hidden="true" />
            Text
          </button>

          {/* Links */}
          <button
            type="button"
            data-testid="tool-btn-links"
            onClick={() => {
              setActiveTool('links');
              setOpenMenu(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTool === 'links'
                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/30'
                : 'text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <Link2 className="w-4 h-4" aria-hidden="true" />
            Links
          </button>

          {/* Forms Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              data-testid="tool-btn-forms"
              aria-expanded={openMenu === 'forms'}
              onClick={() => setOpenMenu(openMenu === 'forms' ? null : 'forms')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTool.startsWith('form-') || activeTool.startsWith('stamp-')
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/30'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <FormInput className="w-4 h-4" aria-hidden="true" />
              Forms
              <ChevronDown className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
            </button>
          </div>

          {/* Images Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              data-testid="tool-btn-images"
              aria-expanded={openMenu === 'images'}
              onClick={() => setOpenMenu(openMenu === 'images' ? null : 'images')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTool === 'image'
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/30'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <ImageIcon className="w-4 h-4" aria-hidden="true" />
              Images
              <ChevronDown className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
            </button>
          </div>

          {/* Sign Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              data-testid="tool-btn-sign"
              aria-expanded={openMenu === 'sign'}
              onClick={() => setOpenMenu(openMenu === 'sign' ? null : 'sign')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTool === 'sign'
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/30'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <PenLine className="w-4 h-4" aria-hidden="true" />
              Sign
              <ChevronDown className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
            </button>
          </div>

          {/* Whiteout */}
          <button
            type="button"
            data-testid="tool-btn-whiteout"
            onClick={() => {
              setActiveTool('whiteout');
              setOpenMenu(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTool === 'whiteout'
                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/30'
                : 'text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <Eraser className="w-4 h-4" aria-hidden="true" />
            Whiteout
          </button>

          {/* Annotate Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              data-testid="tool-btn-annotate"
              aria-expanded={openMenu === 'annotate'}
              onClick={() => setOpenMenu(openMenu === 'annotate' ? null : 'annotate')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTool === 'highlight' ||
                activeTool === 'strikethrough' ||
                activeTool === 'underline' ||
                activeTool === 'freehand'
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/30'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <Highlighter className="w-4 h-4" aria-hidden="true" />
              Annotate
              <ChevronDown className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
            </button>
          </div>

          {/* Shapes Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              data-testid="tool-btn-shapes"
              aria-expanded={openMenu === 'shapes'}
              onClick={() => setOpenMenu(openMenu === 'shapes' ? null : 'shapes')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTool.startsWith('shape-')
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/30'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <Shapes className="w-4 h-4" aria-hidden="true" />
              Shapes
              <ChevronDown className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
            </button>
          </div>

          <div className="h-5 w-px bg-zinc-200 mx-1 shrink-0" aria-hidden="true" />

          {/* Find & Replace */}
          <button
            type="button"
            data-testid="tool-btn-find"
            onClick={() => {
              setFindOpen((v) => !v);
              setOpenMenu(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              findOpen
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            Find &amp; Replace
          </button>

          {/* Undo / Redo */}
          <div className="flex items-center gap-0.5 ml-auto shrink-0">
            <button
              type="button"
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              className="p-2 rounded-lg text-zinc-700 hover:bg-zinc-100 disabled:opacity-35"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Redo"
              title="Redo (Ctrl+Y)"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              className="p-2 rounded-lg text-zinc-700 hover:bg-zinc-100 disabled:opacity-35"
            >
              <Redo2 className="w-4 h-4" />
            </button>

            <div className="h-5 w-px bg-zinc-200 mx-1 hidden sm:block" aria-hidden="true" />

            {/* Zoom */}
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.65, Math.round((z - 0.15) * 100) / 100))}
              className="p-2 rounded-lg text-zinc-700 hover:bg-zinc-100 hidden sm:inline-flex"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono tabular-nums text-zinc-600 w-11 text-center hidden sm:inline">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(2.0, Math.round((z + 0.15) * 100) / 100))}
              className="p-2 rounded-lg text-zinc-700 hover:bg-zinc-100 hidden sm:inline-flex"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-menu Strip (clean inline dropdown tray so it never clips on overflow-x-auto!) */}
        {openMenu === 'forms' && (
          <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-zinc-500 mr-1">Fillable Fields:</span>
            {(
              [
                { id: 'form-text', label: 'Text Input', Icon: FormInput },
                { id: 'form-textarea', label: 'Textarea', Icon: Type },
                { id: 'form-checkbox', label: 'Checkbox', Icon: CheckSquare },
                { id: 'form-dropdown', label: 'Dropdown', Icon: ListFilter },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTool(id);
                  setOpenMenu(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-200 text-zinc-800 hover:border-emerald-600 hover:text-emerald-800"
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
            <span className="text-[11px] font-semibold text-zinc-500 ml-2 mr-1">Quick Marks:</span>
            <button
              type="button"
              onClick={() => {
                setActiveTool('stamp-check');
                setOpenMenu(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-200 text-emerald-700 hover:border-emerald-600"
            >
              <Check className="w-3.5 h-3.5" /> Checkmark
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTool('stamp-cross');
                setOpenMenu(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-200 text-red-700 hover:border-red-600"
            >
              <X className="w-3.5 h-3.5" /> Cross
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTool('stamp-dot');
                setOpenMenu(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-200 text-zinc-800 hover:border-zinc-900"
            >
              ● Bullet Dot
            </button>
          </div>
        )}

        {openMenu === 'images' && (
          <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Plus className="w-3.5 h-3.5" />
              New Image from Device
            </button>
            <button
              type="button"
              onClick={() => {
                const stamp = createSampleStampDataUrl();
                setPendingImage({
                  dataUrl: stamp.dataUrl,
                  mime: 'image/png',
                  aspect: stamp.w / stamp.h,
                });
                setActiveTool('image');
                setOpenMenu(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-200 text-zinc-800 hover:border-emerald-600"
            >
              Insert “APPROVED” Stamp
            </button>
          </div>
        )}

        {openMenu === 'sign' && (
          <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="new-signature-btn"
              onClick={() => {
                setOpenMenu(null);
                setSigModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Plus className="w-3.5 h-3.5" />
              New Signature
            </button>
            {signatures.map((sig) => (
              <button
                key={sig.id}
                type="button"
                onClick={() => {
                  setActiveSignatureId(sig.id);
                  setActiveTool('sign');
                  setOpenMenu(null);
                }}
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg border bg-white hover:border-emerald-600 ${
                  activeSignatureId === sig.id ? 'border-emerald-600' : 'border-zinc-200'
                }`}
              >
                <img src={sig.dataUrl} alt={sig.label} className="h-6 w-auto object-contain" />
                <span className="text-xs text-zinc-700">{sig.label}</span>
              </button>
            ))}
          </div>
        )}

        {openMenu === 'annotate' && (
          <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'highlight', label: 'Highlight', Icon: Highlighter },
                { id: 'strikethrough', label: 'Strikethrough', Icon: Strikethrough },
                { id: 'underline', label: 'Underline', Icon: Underline },
                { id: 'freehand', label: 'Freehand Draw', Icon: Pencil },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTool(id);
                  setOpenMenu(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-200 text-zinc-800 hover:border-emerald-600 hover:text-emerald-800"
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        )}

        {openMenu === 'shapes' && (
          <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'shape-rect', label: 'Rectangle', Icon: Square },
                { id: 'shape-ellipse', label: 'Ellipse', Icon: Circle },
                { id: 'shape-line', label: 'Line', Icon: Minus },
                { id: 'shape-arrow', label: 'Arrow', Icon: ArrowUpRight },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTool(id);
                  setOpenMenu(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-200 text-zinc-800 hover:border-emerald-600 hover:text-emerald-800"
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Find & Replace Drawer */}
        {findOpen && (
          <div
            data-testid="find-replace-bar"
            className="px-4 py-3 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center gap-2.5"
          >
            <input
              type="text"
              aria-label="Find text in PDF"
              placeholder="Find text..."
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setReplaceNotice(null);
              }}
              className="w-44 sm:w-52 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs focus:border-zinc-900 focus:outline-none"
            />
            <input
              type="text"
              aria-label="Replace with text"
              placeholder="Replace with..."
              value={replaceQuery}
              onChange={(e) => setReplaceQuery(e.target.value)}
              className="w-44 sm:w-52 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs focus:border-zinc-900 focus:outline-none"
            />
            <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={matchCase}
                onChange={(e) => setMatchCase(e.target.checked)}
              />
              Match case
            </label>
            <button
              type="button"
              data-testid="replace-all-btn"
              disabled={!findQuery}
              onClick={handleReplaceAll}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40"
            >
              Replace All ({findMatchCount})
            </button>
            {replaceNotice && (
              <span className="text-xs font-medium text-emerald-700" data-testid="replace-notice">
                {replaceNotice}
              </span>
            )}
            <button
              type="button"
              aria-label="Close Find and Replace"
              onClick={() => setFindOpen(false)}
              className="ml-auto p-1 text-zinc-500 hover:text-zinc-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quiet Helper Hint Strip */}
        <div className="px-4 py-1.5 bg-zinc-50/70 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600">
          <span>{activeToolHint}</span>
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums text-zinc-500">
              {files[0]?.name} · {pages.length} {pages.length === 1 ? 'page' : 'pages'} · {detectedBlocks.length} editable text blocks
            </span>
            <button
              type="button"
              onClick={() => setFiles([])}
              className="font-medium text-zinc-700 hover:text-red-600"
            >
              Change PDF
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="mx-4 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* MULTI-PAGE INTERACTIVE DOCUMENT CANVAS DESK */}
      <div
        ref={deskRef}
        className="bg-zinc-200/70 px-3 sm:px-6 py-5 sm:py-8 overflow-x-auto min-h-[520px]"
      >
        <div className="flex flex-col gap-8">
          {pages.map((page, pageIdx) => {
            const availW = Math.max(280, deskWidth - 32);
            const idealW = Math.min(820, Math.max(540, page.widthPt * 1.25));
            const baseWidthPx = Math.min(availW, idealW) * zoom;
            const aspectRatio = page.widthPt / Math.max(1, page.heightPt);
            const pageHeightPx = baseWidthPx / aspectRatio;
            const pageBlocks = detectedBlocks.filter((b) => b.pageUid === page.uid);
            const pageObjects = objects.filter((o) => o.pageUid === page.uid);

            return (
              <div
                key={page.uid}
                style={{ width: `${baseWidthPx}px` }}
                className="mx-auto flex flex-col gap-2"
              >
                {/* Per-page Sejda action bar */}
                <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 px-1">
                  <span className="font-mono tabular-nums font-semibold text-zinc-700">
                    Page {pageIdx + 1} of {pages.length}
                    {page.sourcePageIndex === null ? ' (Blank)' : ''}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => insertBlankPageAfter(pageIdx)}
                      title="Insert blank page below"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/90 border border-zinc-300 text-zinc-700 hover:bg-white hover:text-zinc-950"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Insert Blank</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicatePage(pageIdx)}
                      title="Duplicate page"
                      aria-label={`Duplicate page ${pageIdx + 1}`}
                      className="p-1.5 rounded bg-white/90 border border-zinc-300 text-zinc-700 hover:bg-white"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => rotatePage(pageIdx)}
                      title="Rotate page 90°"
                      aria-label={`Rotate page ${pageIdx + 1}`}
                      className="p-1.5 rounded bg-white/90 border border-zinc-300 text-zinc-700 hover:bg-white"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={pageIdx === 0}
                      onClick={() => movePage(pageIdx, -1)}
                      aria-label={`Move page ${pageIdx + 1} up`}
                      className="p-1.5 rounded bg-white/90 border border-zinc-300 text-zinc-700 hover:bg-white disabled:opacity-35"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={pageIdx === pages.length - 1}
                      onClick={() => movePage(pageIdx, 1)}
                      aria-label={`Move page ${pageIdx + 1} down`}
                      className="p-1.5 rounded bg-white/90 border border-zinc-300 text-zinc-700 hover:bg-white disabled:opacity-35"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={pages.length <= 1}
                      onClick={() => deletePage(pageIdx)}
                      aria-label={`Delete page ${pageIdx + 1}`}
                      className="p-1.5 rounded bg-white/90 border border-zinc-300 text-zinc-600 hover:text-red-600 hover:bg-red-50 disabled:opacity-35"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* PDF Page Stage */}
                <div
                  data-pdf-page-stage="true"
                  data-testid={`pdf-page-stage-${pageIdx}`}
                  onMouseDown={(e) => handlePageMouseDown(page, e)}
                  onMouseMove={(e) => handlePageMouseMove(page, e)}
                  onMouseUp={() => handlePageMouseUp(page)}
                  style={{
                    width: `${baseWidthPx}px`,
                    height: `${pageHeightPx}px`,
                  }}
                  className={`relative bg-white shadow-md border border-zinc-300 select-none ${
                    activeTool === 'text'
                      ? 'cursor-text'
                      : isDragDrawTool(activeTool)
                        ? 'cursor-crosshair'
                        : 'cursor-copy'
                  }`}
                >
                  {/* Rendered PDF Page Image (lossless high-DPI PNG) */}
                  {page.previewUrl ? (
                    <img
                      src={page.previewUrl}
                      alt={`PDF page ${pageIdx + 1}`}
                      data-testid={`pdf-page-img-${pageIdx}`}
                      draggable={false}
                      style={{
                        transform: page.extraRotation ? `rotate(${page.extraRotation}deg)` : undefined,
                        imageRendering: 'auto',
                      }}
                      className="w-full h-full object-contain pointer-events-none block"
                    />
                  ) : (
                    <div className="w-full h-full bg-white pointer-events-none" />
                  )}

                  {/* CLICKABLE EXISTING PDF TEXT BLOCKS (Sejda Click-to-Edit Layer) */}
                  {activeTool === 'text' &&
                    page.extraRotation === 0 &&
                    pageBlocks
                      .filter((blk) => !editedBlockIds.has(blk.id))
                      .map((blk) => (
                        <button
                          key={blk.id}
                          type="button"
                          data-overlay-item="true"
                          data-overlay-kind="text"
                          data-testid="pdf-detected-text-block"
                          data-original-font={blk.originalFontName}
                          data-color-hex={blk.colorHex}
                          data-bg-hex={blk.backgroundHex}
                          title={`Click to edit (${blk.originalFontName}, ${blk.fontSizePt}pt): "${blk.originalText}"`}
                          aria-label={`Edit existing text: ${blk.originalText}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            activateExistingTextBlock(blk);
                          }}
                          style={{
                            left: `${blk.xPct * 100}%`,
                            top: `${blk.yPct * 100}%`,
                            width: `${blk.wPct * 100}%`,
                            height: `${blk.hPct * 100}%`,
                          }}
                          className="absolute bg-transparent border border-transparent hover:border-blue-500/80 hover:bg-blue-500/10 rounded-[2px] cursor-text transition-colors text-left"
                        />
                      ))}

                  {/* SVG LAYER FOR FREEHAND & VECTOR LINE/ARROW SHAPES */}
                  <svg
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    viewBox="0 0 1000 1000"
                    preserveAspectRatio="none"
                  >
                    {pageObjects.map((obj) => {
                      if (obj.kind === 'freehand' && obj.points.length >= 2) {
                        const d = obj.points
                          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.xPct * 1000} ${p.yPct * 1000}`)
                          .join(' ');
                        return (
                          <path
                            key={obj.id}
                            d={d}
                            fill="none"
                            stroke={obj.strokeHex}
                            strokeWidth={obj.strokeWidth * 1.4}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        );
                      }
                      if (obj.kind === 'shape' && (obj.shapeType === 'line' || obj.shapeType === 'arrow')) {
                        const x1 = obj.xPct * 1000;
                        const y1 = obj.yPct * 1000;
                        const x2 = (obj.xPct + obj.wPct) * 1000;
                        const y2 = (obj.yPct + obj.hPct) * 1000;
                        const angle = Math.atan2(y2 - y1, x2 - x1);
                        const headLen = 18;
                        const ax1 = x2 - Math.cos(angle - Math.PI / 6) * headLen;
                        const ay1 = y2 - Math.sin(angle - Math.PI / 6) * headLen;
                        const ax2 = x2 - Math.cos(angle + Math.PI / 6) * headLen;
                        const ay2 = y2 - Math.sin(angle + Math.PI / 6) * headLen;
                        return (
                          <g key={obj.id}>
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke={obj.strokeHex}
                              strokeWidth={obj.strokeWidth * 1.5}
                              strokeLinecap="round"
                            />
                            {obj.shapeType === 'arrow' && (
                              <polyline
                                points={`${ax1},${ay1} ${x2},${y2} ${ax2},${ay2}`}
                                fill="none"
                                stroke={obj.strokeHex}
                                strokeWidth={obj.strokeWidth * 1.5}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            )}
                          </g>
                        );
                      }
                      return null;
                    })}

                    {/* Live freehand draft */}
                    {drawDraft &&
                      drawDraft.pageUid === page.uid &&
                      activeTool === 'freehand' &&
                      drawDraft.points &&
                      drawDraft.points.length >= 2 && (
                        <path
                          d={drawDraft.points
                            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.xPct * 1000} ${p.yPct * 1000}`)
                            .join(' ')}
                          fill="none"
                          stroke="#DC2626"
                          strokeWidth={3}
                          strokeLinecap="round"
                        />
                      )}
                  </svg>

                  {/* INTERACTIVE OVERLAY OBJECTS */}
                  {pageObjects.map((obj) => {
                    const isSelected = selectedId === obj.id;
                    const fontScaleRatio = baseWidthPx / Math.max(1, page.widthPt);

                    // 1. Existing-text background coverup mask (exact sampled background color — blends invisibly on tinted/colored boxes)
                    const origMask =
                      obj.kind === 'text' &&
                      obj.sourceBlockId &&
                      obj.origXPct !== undefined &&
                      obj.origYPct !== undefined &&
                      obj.origWPct !== undefined &&
                      obj.origHPct !== undefined ? (
                        <div
                          key={`${obj.id}-mask`}
                          data-testid="sejda-text-cover-mask"
                          data-bg-hex={obj.backgroundHex || '#FFFFFF'}
                          style={{
                            left: `${Math.max(0, obj.origXPct * 100 - 0.15)}%`,
                            top: `${Math.max(0, obj.origYPct * 100 - 0.12)}%`,
                            width: `${obj.origWPct * 100 + 0.45}%`,
                            height: `${obj.origHPct * 100 + 0.3}%`,
                            backgroundColor: obj.backgroundHex || '#FFFFFF',
                          }}
                          className="absolute pointer-events-none"
                        />
                      ) : null;

                    if (obj.kind === 'text') {
                      if (obj.deleted) return origMask;

                      const activeCustomFont = obj.customFontId
                        ? customFonts.find((cf) => cf.id === obj.customFontId)
                        : undefined;
                      const resolvedCssFont = activeCustomFont
                        ? `"${activeCustomFont.cssFamily}", ${FONT_CSS_MAP[obj.fontFamily]}`
                        : obj.useOriginalFont !== false && obj.cssFontFamily
                          ? obj.cssFontFamily
                          : FONT_CSS_MAP[obj.fontFamily];
                      const fontSelectValue = obj.customFontId
                        ? `custom:${obj.customFontId}`
                        : obj.useOriginalFont !== false && obj.originalFontName
                          ? 'original'
                          : obj.fontFamily;
                      const computedFontSizePx = Math.max(8, obj.fontSizePt * fontScaleRatio);
                      const seamlessBg = obj.backgroundHex || '#FFFFFF';

                      return (
                        <div key={obj.id}>
                          {origMask}
                          <div
                            data-overlay-item="true"
                            data-overlay-kind="text"
                            data-testid="sejda-text-overlay"
                            data-original-font={obj.originalFontName || ''}
                            data-color-hex={obj.colorHex}
                            data-bg-hex={seamlessBg}
                            onClick={(e) => {
                              if (activeTool !== 'text') return;
                              e.stopPropagation();
                              setSelectedId(obj.id);
                            }}
                            style={{
                              left: `${obj.xPct * 100}%`,
                              top: `${obj.yPct * 100}%`,
                              minWidth: `${Math.max(6, obj.wPct * 100)}%`,
                              backgroundColor: isSelected ? seamlessBg : 'transparent',
                            }}
                            className={`absolute group ${
                              activeTool !== 'text' ? 'pointer-events-none' : ''
                            } ${
                              isSelected
                                ? 'z-20 ring-1 ring-blue-500 rounded-[1px]'
                                : 'z-10 hover:ring-1 hover:ring-blue-400/70'
                            }`}
                          >
                            {/* SEJDA FLOATING TEXT FORMATTING POPOVER */}
                            {isSelected && (
                              <div
                                data-testid="floating-text-toolbar"
                                data-overlay-control="true"
                                onMouseDown={(e) => e.stopPropagation()}
                                className="absolute -top-12 left-0 z-30 flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 shadow-lg whitespace-nowrap"
                              >
                                <button
                                  type="button"
                                  aria-label="Drag text box"
                                  onMouseDown={(e) => startDragOrResize('move', obj, e)}
                                  className="p-1 rounded text-zinc-500 hover:bg-zinc-100 cursor-move"
                                  title="Drag to move"
                                >
                                  <Move className="w-3.5 h-3.5" />
                                </button>

                                <select
                                  aria-label="Font family"
                                  value={fontSelectValue}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === '__upload__') {
                                      fontUploadTargetIdRef.current = obj.id;
                                      fontInputRef.current?.click();
                                      return;
                                    }
                                    if (val === 'original') {
                                      updateObject(
                                        obj.id,
                                        (o) =>
                                          o.kind === 'text'
                                            ? {
                                                ...o,
                                                useOriginalFont: true,
                                                customFontId: undefined,
                                                fontFamily: o.origFontFamily || o.fontFamily,
                                              }
                                            : o,
                                        true
                                      );
                                      return;
                                    }
                                    if (val.startsWith('custom:')) {
                                      const cfId = val.slice('custom:'.length);
                                      updateObject(
                                        obj.id,
                                        (o) =>
                                          o.kind === 'text'
                                            ? { ...o, customFontId: cfId, useOriginalFont: false }
                                            : o,
                                        true
                                      );
                                      return;
                                    }
                                    updateObject(
                                      obj.id,
                                      (o) =>
                                        o.kind === 'text'
                                          ? {
                                              ...o,
                                              fontFamily: val as SejdaFontFamily,
                                              useOriginalFont: false,
                                              customFontId: undefined,
                                            }
                                          : o,
                                      true
                                    );
                                  }}
                                  className="max-w-[168px] text-xs rounded border border-zinc-200 bg-zinc-50 px-1.5 py-1 text-zinc-800"
                                >
                                  {obj.originalFontName && (
                                    <option value="original">Original: {obj.originalFontName}</option>
                                  )}
                                  <option value="Helvetica">Sans (Helvetica)</option>
                                  <option value="TimesRoman">Serif (Times)</option>
                                  <option value="Courier">Mono (Courier)</option>
                                  {customFonts.map((cf) => (
                                    <option key={cf.id} value={`custom:${cf.id}`}>
                                      {cf.name} (Custom)
                                    </option>
                                  ))}
                                  <option value="__upload__">+ Upload Font (.ttf / .otf)</option>
                                </select>

                                <button
                                  type="button"
                                  aria-label="Upload custom font"
                                  title="Upload custom .ttf or .otf font"
                                  onClick={() => {
                                    fontUploadTargetIdRef.current = obj.id;
                                    fontInputRef.current?.click();
                                  }}
                                  className="p-1.5 rounded text-zinc-600 hover:bg-zinc-100"
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  aria-label="Toggle bold"
                                  aria-pressed={obj.bold}
                                  onClick={() =>
                                    updateObject(
                                      obj.id,
                                      (o) => (o.kind === 'text' ? { ...o, bold: !o.bold } : o),
                                      true
                                    )
                                  }
                                  className={`p-1.5 rounded text-xs ${
                                    obj.bold ? 'bg-zinc-900 text-white' : 'text-zinc-700 hover:bg-zinc-100'
                                  }`}
                                >
                                  <Bold className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  aria-label="Toggle italic"
                                  aria-pressed={obj.italic}
                                  onClick={() =>
                                    updateObject(
                                      obj.id,
                                      (o) => (o.kind === 'text' ? { ...o, italic: !o.italic } : o),
                                      true
                                    )
                                  }
                                  className={`p-1.5 rounded text-xs ${
                                    obj.italic ? 'bg-zinc-900 text-white' : 'text-zinc-700 hover:bg-zinc-100'
                                  }`}
                                >
                                  <Italic className="w-3.5 h-3.5" />
                                </button>

                                <div className="flex items-center border border-zinc-200 rounded bg-zinc-50">
                                  <button
                                    type="button"
                                    aria-label="Decrease font size"
                                    onClick={() =>
                                      updateObject(
                                        obj.id,
                                        (o) =>
                                          o.kind === 'text'
                                            ? { ...o, fontSizePt: Math.max(6, Math.round((o.fontSizePt - 0.5) * 10) / 10) }
                                            : o,
                                        true
                                      )
                                    }
                                    className="px-1.5 py-0.5 text-xs text-zinc-700 hover:bg-zinc-200"
                                  >
                                    -
                                  </button>
                                  <span className="px-1.5 text-xs font-mono tabular-nums text-zinc-800">
                                    {Math.round(obj.fontSizePt * 10) / 10}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Increase font size"
                                    onClick={() =>
                                      updateObject(
                                        obj.id,
                                        (o) =>
                                          o.kind === 'text'
                                            ? { ...o, fontSizePt: Math.min(72, Math.round((o.fontSizePt + 0.5) * 10) / 10) }
                                            : o,
                                        true
                                      )
                                    }
                                    className="px-1.5 py-0.5 text-xs text-zinc-700 hover:bg-zinc-200"
                                  >
                                    +
                                  </button>
                                </div>

                                <input
                                  type="color"
                                  aria-label="Text color"
                                  title="Text ink color"
                                  value={obj.colorHex}
                                  onChange={(e) =>
                                    updateObject(
                                      obj.id,
                                      (o) => (o.kind === 'text' ? { ...o, colorHex: e.target.value } : o),
                                      false
                                    )
                                  }
                                  className="w-6 h-6 rounded border border-zinc-200 p-0 cursor-pointer"
                                />

                                {obj.sourceBlockId && (
                                  <>
                                    <input
                                      type="color"
                                      aria-label="Background mask color"
                                      title="Background cover color (auto-matched)"
                                      value={obj.backgroundHex || '#FFFFFF'}
                                      onChange={(e) =>
                                        updateObject(
                                          obj.id,
                                          (o) =>
                                            o.kind === 'text' ? { ...o, backgroundHex: e.target.value } : o,
                                          false
                                        )
                                      }
                                      className="w-5 h-5 rounded border border-zinc-300 p-0 cursor-pointer"
                                    />
                                    <button
                                      type="button"
                                      aria-label="Match original style"
                                      title="Match original PDF font, size & colors"
                                      onClick={() =>
                                        updateObject(
                                          obj.id,
                                          (o) =>
                                            o.kind === 'text'
                                              ? {
                                                  ...o,
                                                  fontFamily: o.origFontFamily ?? o.fontFamily,
                                                  bold: o.origBold ?? o.bold,
                                                  italic: o.origItalic ?? o.italic,
                                                  fontSizePt: o.origFontSizePt ?? o.fontSizePt,
                                                  colorHex: o.origColorHex ?? o.colorHex,
                                                  backgroundHex: o.origBackgroundHex ?? o.backgroundHex,
                                                  useOriginalFont: true,
                                                  customFontId: undefined,
                                                }
                                              : o,
                                          true
                                        )
                                      }
                                      className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  aria-label="Duplicate text"
                                  onClick={() => duplicateObject(obj.id)}
                                  className="p-1.5 rounded text-zinc-600 hover:bg-zinc-100"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete text"
                                  onClick={() => deleteObject(obj.id)}
                                  className="p-1.5 rounded text-zinc-600 hover:text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            {isSelected ? (
                              <input
                                type="text"
                                autoFocus
                                data-testid="active-text-input"
                                aria-label="Edit PDF text content"
                                value={obj.text}
                                onChange={(e) =>
                                  updateObject(
                                    obj.id,
                                    (o) => (o.kind === 'text' ? { ...o, text: e.target.value } : o),
                                    false
                                  )
                                }
                                style={{
                                  fontFamily: resolvedCssFont,
                                  fontSize: `${computedFontSizePx}px`,
                                  lineHeight: 1.17,
                                  fontWeight: obj.bold ? 700 : 400,
                                  fontStyle: obj.italic ? 'italic' : 'normal',
                                  color: obj.colorHex,
                                  width: `${Math.max(8, obj.text.length + 1.5)}ch`,
                                  WebkitFontSmoothing: 'antialiased',
                                }}
                                className="bg-transparent p-0 m-0 outline-none max-w-full block"
                              />
                            ) : (
                              <span
                                onMouseDown={(e) => {
                                  if (activeTool !== 'text') return;
                                  startDragOrResize('move', obj, e);
                                }}
                                style={{
                                  fontFamily: resolvedCssFont,
                                  fontSize: `${computedFontSizePx}px`,
                                  lineHeight: 1.17,
                                  fontWeight: obj.bold ? 700 : 400,
                                  fontStyle: obj.italic ? 'italic' : 'normal',
                                  color: obj.colorHex,
                                  WebkitFontSmoothing: 'antialiased',
                                }}
                                className="block p-0 m-0 whitespace-pre cursor-move"
                              >
                                {obj.text}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (obj.kind === 'whiteout') {
                      return (
                        <div
                          key={obj.id}
                          data-overlay-item="true"
                          onMouseDown={(e) => startDragOrResize('move', obj, e)}
                          style={{
                            left: `${obj.xPct * 100}%`,
                            top: `${obj.yPct * 100}%`,
                            width: `${obj.wPct * 100}%`,
                            height: `${obj.hPct * 100}%`,
                            backgroundColor: obj.fillHex,
                            border:
                              obj.borderWidth > 0 && obj.borderHex !== 'transparent'
                                ? `${obj.borderWidth}px solid ${obj.borderHex}`
                                : undefined,
                          }}
                          className={`absolute cursor-move ${
                            isSelected ? 'z-20 ring-2 ring-blue-500' : 'z-10 border border-dashed border-zinc-300'
                          }`}
                        >
                          {isSelected && (
                            <>
                              <div
                                onMouseDown={(e) => e.stopPropagation()}
                                className="absolute -top-11 left-0 z-30 flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1 shadow-lg whitespace-nowrap"
                              >
                                <span className="text-[11px] font-medium text-zinc-600">Whiteout</span>
                                <input
                                  type="color"
                                  aria-label="Whiteout fill color"
                                  value={obj.fillHex}
                                  onChange={(e) =>
                                    updateObject(
                                      obj.id,
                                      (o) => (o.kind === 'whiteout' ? { ...o, fillHex: e.target.value } : o)
                                    )
                                  }
                                  className="w-5 h-5 rounded border border-zinc-200"
                                />
                                <button
                                  type="button"
                                  aria-label="Delete whiteout"
                                  onClick={() => deleteObject(obj.id)}
                                  className="p-1 rounded text-zinc-600 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div
                                onMouseDown={(e) => startDragOrResize('resize', obj, e)}
                                className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white cursor-nwse-resize"
                              />
                            </>
                          )}
                        </div>
                      );
                    }

                    if (obj.kind === 'link') {
                      return (
                        <div
                          key={obj.id}
                          data-overlay-item="true"
                          onMouseDown={(e) => startDragOrResize('move', obj, e)}
                          style={{
                            left: `${obj.xPct * 100}%`,
                            top: `${obj.yPct * 100}%`,
                            width: `${obj.wPct * 100}%`,
                            height: `${obj.hPct * 100}%`,
                          }}
                          className={`absolute cursor-move bg-blue-500/15 border border-blue-500/70 rounded-[2px] flex items-center px-1.5 ${
                            isSelected ? 'z-20 ring-2 ring-blue-600' : 'z-10'
                          }`}
                        >
                          <span className="text-[10px] font-mono text-blue-800 truncate pointer-events-none">
                            {obj.linkType === 'url' ? obj.url : `→ Page ${obj.targetPage}`}
                          </span>
                          {isSelected && (
                            <>
                              <div
                                onMouseDown={(e) => e.stopPropagation()}
                                className="absolute -top-12 left-0 z-30 flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 shadow-lg whitespace-nowrap"
                              >
                                <select
                                  aria-label="Link destination type"
                                  value={obj.linkType}
                                  onChange={(e) =>
                                    updateObject(obj.id, (o) =>
                                      o.kind === 'link'
                                        ? { ...o, linkType: e.target.value as 'url' | 'page' }
                                        : o
                                    )
                                  }
                                  className="text-xs rounded border border-zinc-200 px-1.5 py-1"
                                >
                                  <option value="url">Web URL</option>
                                  <option value="page">PDF Page</option>
                                </select>
                                {obj.linkType === 'url' ? (
                                  <input
                                    type="url"
                                    aria-label="Link URL"
                                    value={obj.url}
                                    onChange={(e) =>
                                      updateObject(obj.id, (o) =>
                                        o.kind === 'link' ? { ...o, url: e.target.value } : o
                                      )
                                    }
                                    className="w-44 text-xs rounded border border-zinc-300 px-2 py-1"
                                  />
                                ) : (
                                  <input
                                    type="number"
                                    min={1}
                                    max={pages.length}
                                    aria-label="Target PDF page number"
                                    value={obj.targetPage}
                                    onChange={(e) =>
                                      updateObject(obj.id, (o) =>
                                        o.kind === 'link' ? { ...o, targetPage: Number(e.target.value) || 1 } : o
                                      )
                                    }
                                    className="w-16 text-xs rounded border border-zinc-300 px-2 py-1 font-mono"
                                  />
                                )}
                                <button
                                  type="button"
                                  aria-label="Delete link"
                                  onClick={() => deleteObject(obj.id)}
                                  className="p-1 rounded text-zinc-600 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div
                                onMouseDown={(e) => startDragOrResize('resize', obj, e)}
                                className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white cursor-nwse-resize"
                              />
                            </>
                          )}
                        </div>
                      );
                    }

                    if (obj.kind === 'form') {
                      return (
                        <div
                          key={obj.id}
                          data-overlay-item="true"
                          data-testid="sejda-form-overlay"
                          onMouseDown={(e) => startDragOrResize('move', obj, e)}
                          style={{
                            left: `${obj.xPct * 100}%`,
                            top: `${obj.yPct * 100}%`,
                            width: `${obj.wPct * 100}%`,
                            height: `${obj.hPct * 100}%`,
                          }}
                          className={`absolute cursor-move bg-sky-50/90 border border-sky-500 rounded-[2px] flex items-center px-1.5 ${
                            isSelected ? 'z-20 ring-2 ring-blue-600' : 'z-10'
                          }`}
                        >
                          {obj.formType === 'checkbox' ? (
                            <span className="w-full h-full flex items-center justify-center text-xs font-bold text-sky-900">
                              {obj.checked ? '✓' : ''}
                            </span>
                          ) : (
                            <span className="text-[11px] text-sky-900/80 truncate pointer-events-none">
                              {obj.defaultValue || `[${obj.formType}: ${obj.fieldName}]`}
                            </span>
                          )}
                          {isSelected && (
                            <>
                              <div
                                onMouseDown={(e) => e.stopPropagation()}
                                className="absolute -top-12 left-0 z-30 flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 shadow-lg whitespace-nowrap"
                              >
                                <input
                                  type="text"
                                  aria-label="Form field name"
                                  placeholder="Field name"
                                  value={obj.fieldName}
                                  onChange={(e) =>
                                    updateObject(obj.id, (o) =>
                                      o.kind === 'form' ? { ...o, fieldName: e.target.value } : o
                                    )
                                  }
                                  className="w-28 text-xs rounded border border-zinc-300 px-2 py-1"
                                />
                                {obj.formType === 'checkbox' ? (
                                  <label className="inline-flex items-center gap-1 text-xs text-zinc-700">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(obj.checked)}
                                      onChange={(e) =>
                                        updateObject(obj.id, (o) =>
                                          o.kind === 'form' ? { ...o, checked: e.target.checked } : o
                                        )
                                      }
                                    />
                                    Checked
                                  </label>
                                ) : (
                                  <input
                                    type="text"
                                    aria-label="Default field value"
                                    placeholder="Default value"
                                    value={obj.defaultValue}
                                    onChange={(e) =>
                                      updateObject(obj.id, (o) =>
                                        o.kind === 'form' ? { ...o, defaultValue: e.target.value } : o
                                      )
                                    }
                                    className="w-28 text-xs rounded border border-zinc-300 px-2 py-1"
                                  />
                                )}
                                <button
                                  type="button"
                                  aria-label="Delete form field"
                                  onClick={() => deleteObject(obj.id)}
                                  className="p-1 rounded text-zinc-600 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div
                                onMouseDown={(e) => startDragOrResize('resize', obj, e)}
                                className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white cursor-nwse-resize"
                              />
                            </>
                          )}
                        </div>
                      );
                    }

                    if (obj.kind === 'stamp') {
                      const glyph = obj.symbol === 'check' ? '✓' : obj.symbol === 'cross' ? '✗' : '●';
                      return (
                        <div
                          key={obj.id}
                          data-overlay-item="true"
                          onMouseDown={(e) => startDragOrResize('move', obj, e)}
                          style={{
                            left: `${obj.xPct * 100}%`,
                            top: `${obj.yPct * 100}%`,
                            color: obj.colorHex,
                            fontSize: `${Math.max(14, obj.sizePt * fontScaleRatio)}px`,
                          }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 font-bold leading-none cursor-move px-1 ${
                            isSelected ? 'z-20 ring-2 ring-blue-500 rounded bg-white/80' : 'z-10'
                          }`}
                        >
                          {glyph}
                          {isSelected && (
                            <div
                              onMouseDown={(e) => e.stopPropagation()}
                              className="absolute -top-10 left-0 z-30 flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 shadow-lg whitespace-nowrap"
                            >
                              {QUICK_COLORS.slice(0, 4).map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() =>
                                    updateObject(obj.id, (o) => (o.kind === 'stamp' ? { ...o, colorHex: hex } : o))
                                  }
                                  style={{ backgroundColor: hex }}
                                  className="w-4 h-4 rounded-full border border-zinc-200"
                                />
                              ))}
                              <button
                                type="button"
                                aria-label="Delete mark"
                                onClick={() => deleteObject(obj.id)}
                                className="p-1 text-zinc-600 hover:text-red-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    }

                    if (obj.kind === 'image' || obj.kind === 'signature') {
                      return (
                        <div
                          key={obj.id}
                          data-overlay-item="true"
                          data-testid={obj.kind === 'signature' ? 'sejda-signature-overlay' : 'sejda-image-overlay'}
                          onMouseDown={(e) => startDragOrResize('move', obj, e)}
                          style={{
                            left: `${obj.xPct * 100}%`,
                            top: `${obj.yPct * 100}%`,
                            width: `${obj.wPct * 100}%`,
                            height: `${obj.hPct * 100}%`,
                          }}
                          className={`absolute cursor-move ${
                            isSelected ? 'z-20 ring-2 ring-blue-500' : 'z-10 hover:ring-1 hover:ring-blue-400'
                          }`}
                        >
                          <img
                            src={obj.dataUrl}
                            alt={obj.kind === 'signature' ? 'Placed signature' : 'Inserted image'}
                            draggable={false}
                            className="w-full h-full object-contain pointer-events-none"
                          />
                          {isSelected && (
                            <>
                              <div
                                onMouseDown={(e) => e.stopPropagation()}
                                className="absolute -top-10 left-0 z-30 flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 shadow-lg whitespace-nowrap"
                              >
                                <button
                                  type="button"
                                  aria-label="Duplicate item"
                                  onClick={() => duplicateObject(obj.id)}
                                  className="p-1 text-zinc-600 hover:bg-zinc-100 rounded"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete item"
                                  onClick={() => deleteObject(obj.id)}
                                  className="p-1 text-zinc-600 hover:text-red-600 rounded"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div
                                onMouseDown={(e) => startDragOrResize('resize', obj, e)}
                                className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white cursor-nwse-resize"
                              />
                            </>
                          )}
                        </div>
                      );
                    }

                    if (obj.kind === 'highlight' || obj.kind === 'strikethrough' || obj.kind === 'underline') {
                      return (
                        <div
                          key={obj.id}
                          data-overlay-item="true"
                          onMouseDown={(e) => startDragOrResize('move', obj, e)}
                          style={{
                            left: `${obj.xPct * 100}%`,
                            top: `${obj.yPct * 100}%`,
                            width: `${obj.wPct * 100}%`,
                            height: `${obj.hPct * 100}%`,
                            backgroundColor: obj.kind === 'highlight' ? `${obj.colorHex}66` : 'transparent',
                          }}
                          className={`absolute cursor-move flex items-center ${
                            isSelected ? 'z-20 ring-2 ring-blue-500' : 'z-10'
                          }`}
                        >
                          {obj.kind === 'strikethrough' && (
                            <div style={{ backgroundColor: obj.colorHex }} className="w-full h-[2px]" />
                          )}
                          {obj.kind === 'underline' && (
                            <div
                              style={{ backgroundColor: obj.colorHex }}
                              className="w-full h-[2px] self-end"
                            />
                          )}
                          {isSelected && (
                            <>
                              <div
                                onMouseDown={(e) => e.stopPropagation()}
                                className="absolute -top-10 left-0 z-30 flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 shadow-lg whitespace-nowrap"
                              >
                                {(obj.kind === 'highlight' ? HIGHLIGHT_COLORS : QUICK_COLORS.slice(0, 4)).map((hex) => (
                                  <button
                                    key={hex}
                                    type="button"
                                    onClick={() =>
                                      updateObject(obj.id, (o) =>
                                        o.kind === 'highlight' || o.kind === 'strikethrough' || o.kind === 'underline'
                                          ? { ...o, colorHex: hex }
                                          : o
                                      )
                                    }
                                    style={{ backgroundColor: hex }}
                                    className="w-4 h-4 rounded-full border border-zinc-300"
                                  />
                                ))}
                                <button
                                  type="button"
                                  aria-label="Delete annotation"
                                  onClick={() => deleteObject(obj.id)}
                                  className="p-1 text-zinc-600 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div
                                onMouseDown={(e) => startDragOrResize('resize', obj, e)}
                                className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white cursor-nwse-resize"
                              />
                            </>
                          )}
                        </div>
                      );
                    }

                    if (obj.kind === 'shape' && (obj.shapeType === 'rect' || obj.shapeType === 'ellipse')) {
                      return (
                        <div
                          key={obj.id}
                          data-overlay-item="true"
                          onMouseDown={(e) => startDragOrResize('move', obj, e)}
                          style={{
                            left: `${obj.xPct * 100}%`,
                            top: `${obj.yPct * 100}%`,
                            width: `${obj.wPct * 100}%`,
                            height: `${obj.hPct * 100}%`,
                            border: `${obj.strokeWidth}px solid ${obj.strokeHex}`,
                            backgroundColor: obj.fillHex === 'transparent' ? 'transparent' : `${obj.fillHex}55`,
                            borderRadius: obj.shapeType === 'ellipse' ? '9999px' : '2px',
                          }}
                          className={`absolute cursor-move ${
                            isSelected ? 'z-20 ring-2 ring-blue-500 ring-offset-1' : 'z-10'
                          }`}
                        >
                          {isSelected && (
                            <>
                              <div
                                onMouseDown={(e) => e.stopPropagation()}
                                className="absolute -top-11 left-0 z-30 flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1 shadow-lg whitespace-nowrap"
                              >
                                <input
                                  type="color"
                                  aria-label="Shape border color"
                                  value={obj.strokeHex}
                                  onChange={(e) =>
                                    updateObject(obj.id, (o) =>
                                      o.kind === 'shape' ? { ...o, strokeHex: e.target.value } : o
                                    )
                                  }
                                  className="w-5 h-5 rounded border border-zinc-200"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateObject(obj.id, (o) =>
                                      o.kind === 'shape'
                                        ? { ...o, fillHex: o.fillHex === 'transparent' ? o.strokeHex : 'transparent' }
                                        : o
                                    )
                                  }
                                  className="px-2 py-0.5 text-[11px] font-medium rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                                >
                                  {obj.fillHex === 'transparent' ? 'Fill: None' : 'Fill: Tint'}
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete shape"
                                  onClick={() => deleteObject(obj.id)}
                                  className="p-1 text-zinc-600 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div
                                onMouseDown={(e) => startDragOrResize('resize', obj, e)}
                                className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white cursor-nwse-resize"
                              />
                            </>
                          )}
                        </div>
                      );
                    }

                    return null;
                  })}

                  {/* Live Drag Rectangle Preview */}
                  {drawDraft && drawDraft.pageUid === page.uid && activeTool !== 'freehand' && (
                    <div
                      style={{
                        left: `${Math.min(drawDraft.startX, drawDraft.currX) * 100}%`,
                        top: `${Math.min(drawDraft.startY, drawDraft.currY) * 100}%`,
                        width: `${Math.abs(drawDraft.currX - drawDraft.startX) * 100}%`,
                        height: `${Math.abs(drawDraft.currY - drawDraft.startY) * 100}%`,
                      }}
                      className="absolute pointer-events-none border-2 border-dashed border-emerald-600 bg-emerald-500/10 z-30"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* STICKY BOTTOM SEJDA APPLY CHANGES BAR */}
      <div className="sticky bottom-0 z-30 bg-white border-t border-zinc-200 px-4 sm:px-6 py-3.5 rounded-b-2xl flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-zinc-600 flex items-center gap-2">
          <span className="font-mono tabular-nums font-semibold text-zinc-900">
            {totalEditsCount} {totalEditsCount === 1 ? 'change' : 'changes'}
          </span>
          <span aria-hidden="true">·</span>
          <span>Processed 100% locally in your browser</span>
        </div>

        <button
          type="button"
          data-testid="apply-changes-btn"
          onClick={handleApplyChanges}
          disabled={processing}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50"
        >
          {processing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Applying changes...
            </>
          ) : (
            <>
              <Check className="w-4 h-4" />
              Apply changes
            </>
          )}
        </button>
      </div>

      {/* Signature Creator Modal */}
      <SejdaSignatureModal
        open={sigModalOpen}
        onClose={() => setSigModalOpen(false)}
        onSave={(sig) => {
          setSignatures((prev) => [sig, ...prev]);
          setActiveSignatureId(sig.id);
          setActiveTool('sign');
        }}
      />
    </div>
  );
}
