import { Document, Packer, Paragraph, HeadingLevel, TextRun, PageBreak } from 'docx';

export class PdfWithoutSelectableTextError extends Error {
  constructor() {
    super('No selectable text was found. If this PDF is a scan, use PDF OCR to recognise the text first.');
    this.name = 'PdfWithoutSelectableTextError';
  }
}

export async function exportPdfTextToDocx(
  pages: ReadonlyArray<{ lines: ReadonlyArray<{ text: string; fontSize: number }> }>,
  opts: { includePageBreaks?: boolean; detectHeadings?: boolean } = {}
): Promise<{ blob: Blob; wordCount: number; pageCount: number; pagesWithoutText: number }> {
  const pagesWithoutText = pages.filter((page) => !page.lines.some((line) => line.text.trim())).length;
  if (pagesWithoutText === pages.length) throw new PdfWithoutSelectableTextError();
  const allFontSizes = pages.flatMap((p) => p.lines.map((l) => l.fontSize));
  const sortedFonts = [...allFontSizes].sort((a, b) => a - b);
  const medianFont = sortedFonts[Math.floor(sortedFonts.length / 2)] || 11;

  const children: Paragraph[] = [];
  let wordCount = 0;

  pages.forEach((page, pIdx) => {
    for (const line of page.lines) {
      if (!line.text.trim()) continue;
      wordCount += line.text.split(/\s+/).filter(Boolean).length;

      const isH1 = opts.detectHeadings !== false && line.fontSize >= medianFont * 1.45;
      const isH2 = opts.detectHeadings !== false && !isH1 && line.fontSize >= medianFont * 1.18;

      children.push(
        new Paragraph({
          heading: isH1 ? HeadingLevel.HEADING_1 : isH2 ? HeadingLevel.HEADING_2 : undefined,
          spacing: { after: isH1 ? 180 : isH2 ? 120 : 80 },
          children: [
            new TextRun({
              text: line.text,
              bold: isH1 || isH2,
              size: Math.round(Math.max(18, Math.min(44, line.fontSize * 1.9))),
            }),
          ],
        })
      );
    }
    if (opts.includePageBreaks !== false && pIdx < pages.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });
  const blob = await Packer.toBlob(doc);
  return { blob, wordCount, pageCount: pages.length, pagesWithoutText };
}

