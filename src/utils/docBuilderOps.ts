import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

// A4 dimensions in PDF points
const A4_W = 595.28;
const A4_H = 841.89;

/**
 * Sanitizes strings for PDF StandardFonts (WinAnsi) so currency symbols like ₹ or
 * em-dashes never cause pdf-lib encoding exceptions.
 */
export function sanitizePdfText(input: string): string {
  return (input || '')
    .replace(/₹/g, 'Rs. ')
    .replace(/€/g, 'EUR ')
    .replace(/£/g, 'GBP ')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = sanitizePdfText(text).trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

/* ============================================================================
 * 1. ATS RESUME PDF BUILDER
 * ============================================================================ */

export interface ResumeExperienceItem {
  role: string;
  company: string;
  period: string;
  bullets: string;
}

export interface ResumeEducationItem {
  degree: string;
  institution: string;
  year: string;
  score: string;
}

export interface ResumeData {
  template: 'executive' | 'modern';
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  summary: string;
  skills: string;
  experiences: ResumeExperienceItem[];
  education: ResumeEducationItem[];
  projects: string;
}

export const DEFAULT_RESUME_DATA: ResumeData = {
  template: 'modern',
  fullName: 'Aarav Sharma',
  headline: 'Full-Stack Software Engineer',
  email: 'aarav.sharma@example.com',
  phone: '+91 98765 43210',
  location: 'Hyderabad, India',
  linkedin: 'linkedin.com/in/aaravsharma',
  summary:
    'Product-focused software engineer with 3+ years building fast web applications, browser-local document tools, and accessible React interfaces with measurable performance gains.',
  skills:
    'TypeScript, React, Node.js, PostgreSQL, Tailwind CSS, REST APIs, Git, Cloudflare Pages, Automated Testing',
  experiences: [
    {
      role: 'Software Engineer',
      company: 'Deccan Digital Systems',
      period: '2024 – Present',
      bullets:
        'Built browser-local document processing pipelines cutting cloud compute costs by 65%.\nImproved Core Web Vitals (LCP under 1.4s) across 40+ high-traffic landing pages.\nMentored 2 junior engineers and introduced automated end-to-end verification.',
    },
    {
      role: 'Frontend Developer',
      company: 'Kaveri Tech Labs',
      period: '2022 – 2024',
      bullets:
        'Developed responsive analytics dashboards serving 50,000+ monthly active users.\nDesigned reusable accessible form components reducing QA bug count by 40%.',
    },
  ],
  education: [
    {
      degree: 'B.Tech in Computer Science & Engineering',
      institution: 'JNTU Hyderabad',
      year: '2018 – 2022',
      score: 'CGPA: 8.6 / 10',
    },
  ],
  projects:
    'FormatMitra Local Suite — Privacy-first browser utility platform offering 80+ offline-ready PDF, OCR, and exam document tools with zero server uploads.',
};

export async function buildResumePdf(data: ResumeData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${sanitizePdfText(data.fullName || 'Resume')} - Resume`);
  doc.setCreator('FormatMitra ATS Resume Builder');

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const margin = 46;
  const contentW = A4_W - margin * 2;
  const accent = data.template === 'modern' ? rgb(0.145, 0.388, 0.922) : rgb(0.08, 0.08, 0.1);
  const ink = rgb(0.07, 0.07, 0.09);
  const muted = rgb(0.35, 0.37, 0.42);
  const ruleColor = rgb(0.84, 0.86, 0.89);

  let page: PDFPage = doc.addPage([A4_W, A4_H]);
  let y = A4_H - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = doc.addPage([A4_W, A4_H]);
      y = A4_H - margin;
    }
  };

  if (data.template === 'modern') {
    page.drawRectangle({ x: 0, y: A4_H - 8, width: A4_W, height: 8, color: accent });
  }

  // Name & Headline
  const nameText = sanitizePdfText(data.fullName || 'YOUR NAME');
  page.drawText(nameText, { x: margin, y: y - 20, size: 22, font: bold, color: ink });
  y -= 28;

  if (data.headline.trim()) {
    page.drawText(sanitizePdfText(data.headline), {
      x: margin,
      y: y - 10,
      size: 11.5,
      font: bold,
      color: accent,
    });
    y -= 18;
  }

  // Contact line
  const contactParts = [data.email, data.phone, data.location, data.linkedin]
    .map((s) => sanitizePdfText(s).trim())
    .filter(Boolean);
  if (contactParts.length > 0) {
    const contactLines = wrapTextLines(contactParts.join('  |  '), regular, 9.5, contentW);
    for (const line of contactLines) {
      page.drawText(line, { x: margin, y: y - 10, size: 9.5, font: regular, color: muted });
      y -= 13;
    }
  }

  y -= 8;
  page.drawLine({
    start: { x: margin, y },
    end: { x: A4_W - margin, y },
    thickness: 1,
    color: data.template === 'modern' ? accent : ruleColor,
  });
  y -= 18;

  const drawSectionHeading = (title: string) => {
    ensureSpace(34);
    page.drawText(sanitizePdfText(title.toUpperCase()), {
      x: margin,
      y,
      size: 10.5,
      font: bold,
      color: accent,
    });
    y -= 5;
    page.drawLine({
      start: { x: margin, y },
      end: { x: A4_W - margin, y },
      thickness: 0.6,
      color: ruleColor,
    });
    y -= 14;
  };

  // Summary
  if (data.summary.trim()) {
    drawSectionHeading('Professional Summary');
    const lines = wrapTextLines(data.summary, regular, 10, contentW);
    for (const l of lines) {
      ensureSpace(15);
      page.drawText(l, { x: margin, y, size: 10, font: regular, color: ink });
      y -= 14;
    }
    y -= 8;
  }

  // Experience
  const validExp = data.experiences.filter((e) => e.role.trim() || e.company.trim());
  if (validExp.length > 0) {
    drawSectionHeading('Experience');
    for (const exp of validExp) {
      ensureSpace(40);
      const roleLine = sanitizePdfText(
        [exp.role.trim(), exp.company.trim()].filter(Boolean).join(' - ')
      );
      page.drawText(roleLine, { x: margin, y, size: 10.5, font: bold, color: ink });
      if (exp.period.trim()) {
        const pText = sanitizePdfText(exp.period.trim());
        const pw = regular.widthOfTextAtSize(pText, 9.5);
        page.drawText(pText, {
          x: A4_W - margin - pw,
          y,
          size: 9.5,
          font: regular,
          color: muted,
        });
      }
      y -= 14;

      const rawBullets = exp.bullets
        .split(/\r?\n/)
        .map((b) => b.trim())
        .filter(Boolean);
      for (const b of rawBullets) {
        const wrapped = wrapTextLines(b, regular, 9.8, contentW - 14);
        wrapped.forEach((wl, idx) => {
          ensureSpace(14);
          if (idx === 0) {
            page.drawText('-', { x: margin + 2, y, size: 9.8, font: bold, color: accent });
          }
          page.drawText(wl, { x: margin + 12, y, size: 9.8, font: regular, color: ink });
          y -= 13.5;
        });
      }
      y -= 7;
    }
  }

  // Education
  const validEdu = data.education.filter((e) => e.degree.trim() || e.institution.trim());
  if (validEdu.length > 0) {
    drawSectionHeading('Education');
    for (const edu of validEdu) {
      ensureSpace(32);
      page.drawText(sanitizePdfText(edu.degree || ''), {
        x: margin,
        y,
        size: 10.5,
        font: bold,
        color: ink,
      });
      if (edu.year.trim()) {
        const yt = sanitizePdfText(edu.year.trim());
        const yw = regular.widthOfTextAtSize(yt, 9.5);
        page.drawText(yt, { x: A4_W - margin - yw, y, size: 9.5, font: regular, color: muted });
      }
      y -= 13.5;
      const sub = [edu.institution, edu.score].map((s) => sanitizePdfText(s).trim()).filter(Boolean).join('  |  ');
      if (sub) {
        page.drawText(sub, { x: margin, y, size: 9.5, font: regular, color: muted });
        y -= 14;
      }
      y -= 4;
    }
  }

  // Skills
  if (data.skills.trim()) {
    drawSectionHeading('Core Skills');
    const lines = wrapTextLines(data.skills, regular, 10, contentW);
    for (const l of lines) {
      ensureSpace(14);
      page.drawText(l, { x: margin, y, size: 10, font: regular, color: ink });
      y -= 14;
    }
    y -= 8;
  }

  // Projects / Achievements
  if (data.projects.trim()) {
    drawSectionHeading('Key Projects & Achievements');
    const lines = wrapTextLines(data.projects, regular, 9.8, contentW);
    for (const l of lines) {
      ensureSpace(14);
      page.drawText(l, { x: margin, y, size: 9.8, font: regular, color: ink });
      y -= 14;
    }
  }

  return doc.save();
}

/* ============================================================================
 * 2. INDIAN MARRIAGE / JOB BIODATA PDF BUILDER
 * ============================================================================ */

export interface BiodataData {
  mode: 'marriage' | 'job';
  style: 'classic' | 'modern';
  headingTitle: string;
  fullName: string;
  dob: string;
  heightOrExp: string;
  education: string;
  occupation: string;
  incomeOrLocation: string;
  religionOrLanguages: string;
  fatherName: string;
  motherName: string;
  siblings: string;
  nativePlace: string;
  contactPhone: string;
  contactEmail: string;
  address: string;
  aboutNotes: string;
}

export const DEFAULT_BIODATA_DATA: BiodataData = {
  mode: 'marriage',
  style: 'classic',
  headingTitle: 'BIODATA',
  fullName: 'Ananya Deshmukh',
  dob: '14 August 1998 (28 Years)',
  heightOrExp: '5 ft 5 in',
  education: 'M.B.A. (Finance) – Symbiosis Pune',
  occupation: 'Senior Financial Analyst at Infosys',
  incomeOrLocation: 'Pune, Maharashtra',
  religionOrLanguages: 'Hindu · Marathi, Hindi, English',
  fatherName: 'Shri Rajesh Deshmukh (Retired Bank Manager)',
  motherName: 'Smt. Sunita Deshmukh (Homemaker)',
  siblings: '1 Younger Brother (Software Engineer, Bengaluru)',
  nativePlace: 'Nagpur, Maharashtra',
  contactPhone: '+91 98230 11223',
  contactEmail: 'deshmukh.family@example.com',
  address: 'Kothrud, Pune – 411038, Maharashtra',
  aboutNotes:
    'Warm, family-oriented, enjoys classical music, reading, and weekend trekking.',
};

export async function buildBiodataPdf(
  data: BiodataData,
  photo?: { bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${sanitizePdfText(data.fullName || 'Biodata')} - Biodata`);
  doc.setCreator('FormatMitra Indian Biodata Maker');

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([A4_W, A4_H]);
  const isClassic = data.style === 'classic';
  const primary = isClassic ? rgb(0.55, 0.14, 0.16) : rgb(0.145, 0.388, 0.922);
  const gold = rgb(0.76, 0.56, 0.22);
  const ink = rgb(0.09, 0.09, 0.11);
  const muted = rgb(0.36, 0.38, 0.43);

  // Decorative Classic Double Border or Clean Modern Top Accent
  if (isClassic) {
    page.drawRectangle({
      x: 24,
      y: 24,
      width: A4_W - 48,
      height: A4_H - 48,
      borderColor: primary,
      borderWidth: 2,
    });
    page.drawRectangle({
      x: 31,
      y: 31,
      width: A4_W - 62,
      height: A4_H - 62,
      borderColor: gold,
      borderWidth: 0.9,
    });
  } else {
    page.drawRectangle({ x: 0, y: A4_H - 12, width: A4_W, height: 12, color: primary });
  }

  const margin = 52;
  let y = A4_H - 68;

  // Centered Document Title
  const titleText = sanitizePdfText((data.headingTitle || 'BIODATA').toUpperCase());
  const titleW = bold.widthOfTextAtSize(titleText, 20);
  page.drawText(titleText, {
    x: (A4_W - titleW) / 2,
    y,
    size: 20,
    font: bold,
    color: primary,
  });
  y -= 10;
  page.drawLine({
    start: { x: margin + 90, y },
    end: { x: A4_W - margin - 90, y },
    thickness: 1.2,
    color: isClassic ? gold : primary,
  });
  y -= 28;

  // Optional embedded photo frame in top-right
  let hasPhoto = false;
  if (photo) {
    try {
      const embedded =
        photo.mime === 'image/png'
          ? await doc.embedPng(photo.bytes)
          : await doc.embedJpg(photo.bytes);
      const boxW = 104;
      const boxH = 128;
      const boxX = A4_W - margin - boxW;
      const boxY = y - boxH + 10;
      const scale = Math.min(boxW / embedded.width, boxH / embedded.height);
      const dw = embedded.width * scale;
      const dh = embedded.height * scale;
      page.drawRectangle({
        x: boxX - 2,
        y: boxY - 2,
        width: boxW + 4,
        height: boxH + 4,
        borderColor: isClassic ? gold : rgb(0.8, 0.82, 0.86),
        borderWidth: 1,
        color: rgb(0.98, 0.98, 0.99),
      });
      page.drawImage(embedded, {
        x: boxX + (boxW - dw) / 2,
        y: boxY + (boxH - dh) / 2,
        width: dw,
        height: dh,
      });
      hasPhoto = true;
    } catch {
      // ignore unreadable photo
    }
  }

  const drawSection = (
    heading: string,
    rows: { label: string; value: string }[],
    narrowRight = false
  ) => {
    const valid = rows.filter((r) => r.value.trim().length > 0);
    if (valid.length === 0) return;

    const rightEdge = narrowRight ? A4_W - margin - 122 : A4_W - margin;
    page.drawText(sanitizePdfText(heading.toUpperCase()), {
      x: margin,
      y,
      size: 11,
      font: bold,
      color: primary,
    });
    y -= 6;
    page.drawLine({
      start: { x: margin, y },
      end: { x: rightEdge, y },
      thickness: 0.7,
      color: rgb(0.85, 0.85, 0.88),
    });
    y -= 16;

    const labelW = 132;
    const valueX = margin + labelW;
    const maxValW = Math.max(120, rightEdge - valueX);

    for (const row of valid) {
      if (y < 60) break;
      page.drawText(sanitizePdfText(row.label), {
        x: margin,
        y,
        size: 10,
        font: bold,
        color: muted,
      });
      page.drawText(':', { x: valueX - 10, y, size: 10, font: bold, color: muted });
      const wrapped = wrapTextLines(row.value, regular, 10, maxValW);
      wrapped.forEach((wl, idx) => {
        page.drawText(wl, {
          x: valueX,
          y: y - idx * 14,
          size: 10,
          font: regular,
          color: ink,
        });
      });
      y -= Math.max(1, wrapped.length) * 14 + 5;
    }
    y -= 12;
  };

  drawSection(
    'Personal Details',
    [
      { label: 'Full Name', value: data.fullName },
      { label: 'Date of Birth', value: data.dob },
      {
        label: data.mode === 'marriage' ? 'Height' : 'Experience',
        value: data.heightOrExp,
      },
      {
        label: data.mode === 'marriage' ? 'Religion / Languages' : 'Languages Known',
        value: data.religionOrLanguages,
      },
      { label: 'Qualification', value: data.education },
      { label: 'Occupation / Role', value: data.occupation },
      {
        label: data.mode === 'marriage' ? 'Work Location' : 'Current Location',
        value: data.incomeOrLocation,
      },
    ],
    hasPhoto
  );

  // Ensure subsequent full-width section sits below photo box if photo is taller
  if (hasPhoto && y > A4_H - 240) {
    y = A4_H - 245;
  }

  if (data.mode === 'marriage') {
    drawSection('Family Background', [
      { label: "Father's Name", value: data.fatherName },
      { label: "Mother's Name", value: data.motherName },
      { label: 'Siblings', value: data.siblings },
      { label: 'Native Place', value: data.nativePlace },
    ]);
  } else {
    drawSection('Background & Declaration', [
      { label: "Father's Name", value: data.fatherName },
      { label: 'Permanent Hometown', value: data.nativePlace },
    ]);
  }

  drawSection('Contact Information', [
    { label: 'Phone / WhatsApp', value: data.contactPhone },
    { label: 'Email', value: data.contactEmail },
    { label: 'Address', value: data.address },
  ]);

  if (data.aboutNotes.trim()) {
    drawSection(data.mode === 'marriage' ? 'About & Interests' : 'Career Objective', [
      { label: 'Summary', value: data.aboutNotes },
    ]);
  }

  return doc.save();
}

/* ============================================================================
 * 3. GST / FREELANCE INVOICE PDF BUILDER + PURE TAX CALCULATOR
 * ============================================================================ */

export interface InvoiceLineItem {
  description: string;
  qty: number;
  rate: number;
}

export type InvoiceTaxMode = 'cgst-sgst' | 'igst' | 'none';
export type InvoiceCurrency = 'INR' | 'USD' | 'EUR';

export interface InvoiceData {
  businessName: string;
  businessAddress: string;
  businessGstin: string;
  clientName: string;
  clientAddress: string;
  clientGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  currency: InvoiceCurrency;
  taxMode: InvoiceTaxMode;
  gstRatePercent: number;
  discountAmount: number;
  upiId: string;
  notes: string;
  items: InvoiceLineItem[];
}

export interface InvoiceTotals {
  subtotal: number;
  discount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  grandTotal: number;
}

export const DEFAULT_INVOICE_DATA: InvoiceData = {
  businessName: 'FormatMitra Studio Solutions',
  businessAddress: 'Banjara Hills, Hyderabad, Telangana 500034',
  businessGstin: '36AABCF1234K1Z5',
  clientName: 'Deccan Retail Ventures Pvt. Ltd.',
  clientAddress: 'Indiranagar, Bengaluru, Karnataka 560038',
  clientGstin: '29AABCD5678L1Z9',
  invoiceNumber: 'INV-2026-014',
  invoiceDate: new Date().toISOString().slice(0, 10),
  dueDate: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
  currency: 'INR',
  taxMode: 'cgst-sgst',
  gstRatePercent: 18,
  discountAmount: 0,
  upiId: 'studio@okicici',
  notes: 'Thank you for your business. Payment due within 14 days via UPI or NEFT.',
  items: [
    { description: 'Website UI/UX Design & Responsive Development', qty: 1, rate: 25000 },
    { description: 'SEO Setup, Sitemap & Performance Optimization', qty: 1, rate: 8500 },
  ],
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Pure deterministic GST / freelance invoice calculator.
 */
export function computeInvoiceTotals(
  items: InvoiceLineItem[],
  taxMode: InvoiceTaxMode,
  gstRatePercent: number,
  discountAmount = 0
): InvoiceTotals {
  const subtotal = round2(
    items.reduce((sum, item) => {
      const q = Math.max(0, Number.isFinite(item.qty) ? item.qty : 0);
      const r = Math.max(0, Number.isFinite(item.rate) ? item.rate : 0);
      return sum + q * r;
    }, 0)
  );

  const safeDiscount = round2(
    Math.min(subtotal, Math.max(0, Number.isFinite(discountAmount) ? discountAmount : 0))
  );
  const taxableAmount = round2(Math.max(0, subtotal - safeDiscount));
  const rate = Math.max(0, Math.min(50, Number.isFinite(gstRatePercent) ? gstRatePercent : 0));

  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (taxMode === 'cgst-sgst' && rate > 0) {
    cgstAmount = round2((taxableAmount * (rate / 2)) / 100);
    sgstAmount = round2((taxableAmount * (rate / 2)) / 100);
  } else if (taxMode === 'igst' && rate > 0) {
    igstAmount = round2((taxableAmount * rate) / 100);
  }

  const totalTax = round2(cgstAmount + sgstAmount + igstAmount);
  const grandTotal = round2(taxableAmount + totalTax);

  return {
    subtotal,
    discount: safeDiscount,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalTax,
    grandTotal,
  };
}

export function formatCurrencyValue(amount: number, currency: InvoiceCurrency, forPdf = false): string {
  const prefix =
    currency === 'INR' ? (forPdf ? 'Rs. ' : '₹') : currency === 'USD' ? '$' : forPdf ? 'EUR ' : '€';
  return `${prefix}${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function buildInvoicePdf(data: InvoiceData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${sanitizePdfText(data.invoiceNumber || '001')}`);
  doc.setCreator('FormatMitra GST Invoice Generator');

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([A4_W, A4_H]);
  const margin = 46;
  const contentW = A4_W - margin * 2;
  const accent = rgb(0.145, 0.388, 0.922);
  const ink = rgb(0.07, 0.07, 0.1);
  const muted = rgb(0.38, 0.4, 0.46);
  const lightBg = rgb(0.965, 0.97, 0.985);
  const border = rgb(0.84, 0.86, 0.9);

  // Top Accent Bar
  page.drawRectangle({ x: 0, y: A4_H - 10, width: A4_W, height: 10, color: accent });

  let y = A4_H - 54;

  // Business Header (Left) & TAX INVOICE title (Right)
  page.drawText(sanitizePdfText(data.businessName || 'Your Business'), {
    x: margin,
    y,
    size: 17,
    font: bold,
    color: ink,
  });

  const heading = data.taxMode === 'none' ? 'INVOICE' : 'TAX INVOICE';
  const headingW = bold.widthOfTextAtSize(heading, 20);
  page.drawText(heading, {
    x: A4_W - margin - headingW,
    y,
    size: 20,
    font: bold,
    color: accent,
  });

  y -= 16;
  const bizLines = wrapTextLines(data.businessAddress, regular, 9.5, 290);
  for (const l of bizLines) {
    page.drawText(l, { x: margin, y, size: 9.5, font: regular, color: muted });
    y -= 13;
  }
  if (data.businessGstin.trim()) {
    page.drawText(`GSTIN: ${sanitizePdfText(data.businessGstin)}`, {
      x: margin,
      y,
      size: 9.5,
      font: bold,
      color: ink,
    });
    y -= 13;
  }

  // Invoice Metadata Right Box
  const metaRightX = A4_W - margin;
  let metaY = A4_H - 76;
  const drawMetaLine = (label: string, val: string) => {
    const text = `${label}: ${sanitizePdfText(val)}`;
    const tw = regular.widthOfTextAtSize(text, 9.5);
    page.drawText(text, { x: metaRightX - tw, y: metaY, size: 9.5, font: regular, color: muted });
    metaY -= 14;
  };
  drawMetaLine('Invoice #', data.invoiceNumber || 'INV-001');
  drawMetaLine('Date', data.invoiceDate || '');
  if (data.dueDate.trim()) drawMetaLine('Due Date', data.dueDate);

  y = Math.min(y, metaY) - 18;

  // Bill To Box
  page.drawRectangle({
    x: margin,
    y: y - 64,
    width: contentW,
    height: 64,
    color: lightBg,
    borderColor: border,
    borderWidth: 0.8,
  });
  page.drawText('BILL TO', { x: margin + 12, y: y - 16, size: 8.5, font: bold, color: accent });
  page.drawText(sanitizePdfText(data.clientName || 'Client Name'), {
    x: margin + 12,
    y: y - 31,
    size: 11,
    font: bold,
    color: ink,
  });
  const clientAddr = sanitizePdfText(
    [data.clientAddress, data.clientGstin ? `GSTIN: ${data.clientGstin}` : '']
      .filter(Boolean)
      .join('  |  ')
  );
  page.drawText(clientAddr.slice(0, 95), {
    x: margin + 12,
    y: y - 47,
    size: 9,
    font: regular,
    color: muted,
  });

  y -= 86;

  // Table Header
  const colDesc = margin + 10;
  const colQty = margin + 305;
  const colRate = margin + 365;
  const colAmt = A4_W - margin - 10;

  page.drawRectangle({ x: margin, y: y - 22, width: contentW, height: 22, color: ink });
  page.drawText('ITEM DESCRIPTION', { x: colDesc, y: y - 15, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  page.drawText('QTY', { x: colQty, y: y - 15, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  page.drawText('RATE', { x: colRate, y: y - 15, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  const amtHdrW = bold.widthOfTextAtSize('AMOUNT', 8.5);
  page.drawText('AMOUNT', { x: colAmt - amtHdrW, y: y - 15, size: 8.5, font: bold, color: rgb(1, 1, 1) });

  y -= 24;

  // Table Rows
  for (const item of data.items) {
    if (!item.description.trim() && item.rate === 0) continue;
    const descLines = wrapTextLines(item.description || 'Service Item', regular, 9.8, 280);
    const rowH = Math.max(24, descLines.length * 14 + 10);
    if (y - rowH < 170) break;

    descLines.forEach((dl, idx) => {
      page.drawText(dl, { x: colDesc, y: y - 15 - idx * 14, size: 9.8, font: regular, color: ink });
    });

    page.drawText(String(item.qty), {
      x: colQty,
      y: y - 15,
      size: 9.8,
      font: regular,
      color: ink,
    });
    page.drawText(formatCurrencyValue(item.rate, data.currency, true), {
      x: colRate,
      y: y - 15,
      size: 9.8,
      font: regular,
      color: ink,
    });

    const lineTotal = formatCurrencyValue(item.qty * item.rate, data.currency, true);
    const ltw = bold.widthOfTextAtSize(lineTotal, 9.8);
    page.drawText(lineTotal, { x: colAmt - ltw, y: y - 15, size: 9.8, font: bold, color: ink });

    y -= rowH;
    page.drawLine({
      start: { x: margin, y },
      end: { x: A4_W - margin, y },
      thickness: 0.6,
      color: border,
    });
  }

  // Totals Summary Box (Right)
  const totals = computeInvoiceTotals(
    data.items,
    data.taxMode,
    data.gstRatePercent,
    data.discountAmount
  );

  y -= 18;
  const sumLabelX = margin + 275;
  const drawSumRow = (label: string, amount: number, isBold = false) => {
    const f = isBold ? bold : regular;
    const sz = isBold ? 11.5 : 9.8;
    const col = isBold ? accent : ink;
    page.drawText(label, { x: sumLabelX, y, size: sz, font: f, color: isBold ? ink : muted });
    const valStr = formatCurrencyValue(amount, data.currency, true);
    const vw = f.widthOfTextAtSize(valStr, sz);
    page.drawText(valStr, { x: colAmt - vw, y, size: sz, font: f, color: col });
    y -= isBold ? 20 : 16;
  };

  drawSumRow('Subtotal', totals.subtotal);
  if (totals.discount > 0) {
    drawSumRow('Discount (-)', totals.discount);
  }
  if (data.taxMode === 'cgst-sgst' && data.gstRatePercent > 0) {
    drawSumRow(`CGST (${data.gstRatePercent / 2}%)`, totals.cgstAmount);
    drawSumRow(`SGST (${data.gstRatePercent / 2}%)`, totals.sgstAmount);
  } else if (data.taxMode === 'igst' && data.gstRatePercent > 0) {
    drawSumRow(`IGST (${data.gstRatePercent}%)`, totals.igstAmount);
  }
  page.drawLine({
    start: { x: sumLabelX, y: y + 8 },
    end: { x: A4_W - margin, y: y + 8 },
    thickness: 1,
    color: ink,
  });
  y -= 4;
  drawSumRow('Grand Total', totals.grandTotal, true);

  // Payment / UPI & Notes Footer
  let footY = Math.min(y - 24, 145);
  if (data.upiId.trim()) {
    page.drawText(`UPI Payment ID: ${sanitizePdfText(data.upiId)}`, {
      x: margin,
      y: footY,
      size: 10,
      font: bold,
      color: ink,
    });
    footY -= 16;
  }
  if (data.notes.trim()) {
    const noteLines = wrapTextLines(data.notes, regular, 9, contentW);
    for (const nl of noteLines.slice(0, 4)) {
      page.drawText(nl, { x: margin, y: footY, size: 9, font: regular, color: muted });
      footY -= 13;
    }
  }

  return doc.save();
}
