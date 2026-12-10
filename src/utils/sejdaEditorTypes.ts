export type SejdaFontFamily = 'Helvetica' | 'TimesRoman' | 'Courier';

export type SejdaToolMode =
  | 'text'
  | 'links'
  | 'form-text'
  | 'form-textarea'
  | 'form-checkbox'
  | 'form-dropdown'
  | 'stamp-check'
  | 'stamp-cross'
  | 'stamp-dot'
  | 'image'
  | 'sign'
  | 'whiteout'
  | 'highlight'
  | 'strikethrough'
  | 'underline'
  | 'freehand'
  | 'shape-rect'
  | 'shape-ellipse'
  | 'shape-line'
  | 'shape-arrow';

export interface SejdaCustomFont {
  id: string;
  name: string;
  cssFamily: string;
  bytes: Uint8Array;
}

export interface DetectedPdfTextBlock {
  id: string;
  pageUid: string;
  sourcePageIndex: number;
  originalText: string;
  /** Normalized top-left bounding box (0..1) relative to page for coverup mask */
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  /** Exact normalized text start X & baseline Y (from top, 0..1) for zero-shift editing */
  textStartXPct: number;
  baselineYPct: number;
  /** Exact PDF font size in points (sub-point precision) */
  fontSizePt: number;
  fontFamily: SejdaFontFamily;
  bold: boolean;
  italic: boolean;
  /** Exact detected/sampled ink color and underlying background color */
  colorHex: string;
  backgroundHex: string;
  /** Human-readable original font label from PDF font descriptor (e.g. "Helvetica Bold") */
  originalFontName: string;
  /** Precision CSS font-family stack matching the original PDF font */
  cssFontFamily: string;
  /** Optional key into extracted PDF embedded font bytes */
  embeddedFontKey?: string;
}

export interface SejdaPageState {
  uid: string;
  /** Source page index (0-based), or null if newly inserted blank page */
  sourcePageIndex: number | null;
  extraRotation: number; // 0 | 90 | 180 | 270
  widthPt: number;
  heightPt: number;
  /** Lossless high-DPI PNG data URL */
  previewUrl: string;
}

export interface SejdaSavedSignature {
  id: string;
  label: string;
  dataUrl: string;
  width: number;
  height: number;
}

export type SejdaOverlayObject =
  | {
      id: string;
      pageUid: string;
      kind: 'text';
      /** If editing an existing PDF text block, mask the original bbox with exact sampled backgroundHex */
      sourceBlockId?: string;
      origXPct?: number;
      origYPct?: number;
      origWPct?: number;
      origHPct?: number;
      /** Exact start X & baseline Y from top (0..1) so untouched chars stay sub-pixel aligned */
      textStartXPct?: number;
      baselineYPct?: number;
      /** Original properties snapshot for "Match Original" reset */
      origFontFamily?: SejdaFontFamily;
      origBold?: boolean;
      origItalic?: boolean;
      origFontSizePt?: number;
      origColorHex?: string;
      origBackgroundHex?: string;
      deleted?: boolean;
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      text: string;
      fontSizePt: number;
      fontFamily: SejdaFontFamily;
      bold: boolean;
      italic: boolean;
      colorHex: string;
      backgroundHex?: string;
      originalFontName?: string;
      cssFontFamily?: string;
      embeddedFontKey?: string;
      customFontId?: string;
      useOriginalFont?: boolean;
    }
  | {
      id: string;
      pageUid: string;
      kind: 'whiteout';
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      fillHex: string;
      borderHex: string;
      borderWidth: number;
    }
  | {
      id: string;
      pageUid: string;
      kind: 'link';
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      linkType: 'url' | 'page';
      url: string;
      targetPage: number; // 1-based
    }
  | {
      id: string;
      pageUid: string;
      kind: 'form';
      formType: 'text' | 'textarea' | 'checkbox' | 'dropdown';
      fieldName: string;
      defaultValue: string;
      checked?: boolean;
      options?: string[];
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
    }
  | {
      id: string;
      pageUid: string;
      kind: 'stamp';
      symbol: 'check' | 'cross' | 'dot';
      xPct: number;
      yPct: number;
      sizePt: number;
      colorHex: string;
    }
  | {
      id: string;
      pageUid: string;
      kind: 'image' | 'signature';
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      dataUrl: string;
      mime: 'image/png' | 'image/jpeg';
    }
  | {
      id: string;
      pageUid: string;
      kind: 'highlight' | 'strikethrough' | 'underline';
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      colorHex: string;
    }
  | {
      id: string;
      pageUid: string;
      kind: 'shape';
      shapeType: 'rect' | 'ellipse' | 'line' | 'arrow';
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      strokeHex: string;
      fillHex: string; // 'transparent' or hex
      strokeWidth: number;
    }
  | {
      id: string;
      pageUid: string;
      kind: 'freehand';
      points: { xPct: number; yPct: number }[];
      strokeHex: string;
      strokeWidth: number;
    };

export interface SejdaEditorSnapshot {
  pages: SejdaPageState[];
  objects: SejdaOverlayObject[];
}
