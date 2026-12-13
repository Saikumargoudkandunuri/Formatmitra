export interface GuideArticle {
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  category: string;
  readTime: string;
  publishedDate: string;
  image: string;
  imageAlt: string;
  excerpt: string;
  relatedToolSlugs: string[];
  sections: {
    heading: string;
    paragraphs: string[];
    bullets?: string[];
  }[];
}

export const GUIDES: GuideArticle[] = [
  {
    slug: 'compress-pdf-to-100kb-for-ssc-upsc-exams',
    title: 'How to Compress a PDF Under 100 KB for SSC, UPSC & Government Forms',
    seoTitle: 'Compress PDF to 100 KB for SSC & UPSC Forms | FormatMitra',
    seoDescription: 'Step-by-step guide to shrinking marksheets, caste certificates, and ID proofs under 100 KB without losing readability or uploading sensitive files.',
    category: 'Exam Uploads',
    readTime: '4 min read',
    publishedDate: 'December 2026',
    image: '/src/assets/images/guide_exam_documents_1796733053529.jpg',
    imageAlt: 'Stacked ivory application sheets, steel ruler, fountain pen, and passport photo frames on stone surface',
    excerpt: 'Government recruitment portals reject oversized PDFs immediately. Learn how to hit 100 KB cleanly while keeping roll numbers and stamps readable.',
    relatedToolSlugs: ['compress-pdf-to-100kb', 'compress-pdf-to-200kb', 'grayscale-pdf', 'split-pdf'],
    sections: [
      {
        heading: 'Why exam portals enforce strict 100 KB PDF limits',
        paragraphs: [
          'Indian national and state recruitment portals such as SSC, UPSC, IBPS, and State PSC receive millions of applications during a single exam window. Keeping uploaded marksheets and category certificates under 100 KB prevents storage bottlenecks and speeds up verification.',
          'Phone scanner apps frequently produce 1.5 MB to 4 MB PDFs because they embed full 12-megapixel camera photos inside every page. Reducing resolution to a calibrated 100–130 DPI makes text sharp on screen while cutting file size by more than 90%.',
        ],
      },
      {
        heading: 'Exact workflow to hit 100 KB without blurry text',
        paragraphs: [
          'Follow this three-step browser-local workflow so your private certificates never leave your device:',
        ],
        bullets: [
          'Step 1: Open FormatMitra Compress PDF to 100 KB and select your scanned certificate.',
          'Step 2: If your document has 2+ pages or dark background shading, check the Grayscale option to remove unnecessary color channels.',
          'Step 3: Click Compress to 100 KB—the adaptive binary-search optimizer finds the highest quality setting that stays safely below 100 KB.',
        ],
      },
      {
        heading: 'Troubleshooting multi-page documents',
        paragraphs: [
          'If a 4-page PDF still approaches the limit, first verify whether the portal actually needs all four pages. Use Delete PDF Pages or Extract Pages to keep only the required front/back sides, then run the 100 KB compressor again.',
        ],
      },
    ],
  },
  {
    slug: 'pdf-to-word-without-uploading-sensitive-documents',
    title: 'How to Convert PDF to Word Without Uploading Confidential Files',
    seoTitle: 'Convert PDF to Word Without Uploading Files | FormatMitra',
    seoDescription: 'Why browser-local PDF to Word conversion protects resumes, legal contracts, and bank documents compared to cloud converters.',
    category: 'Privacy & PDF',
    readTime: '5 min read',
    publishedDate: 'December 2026',
    image: '/src/assets/images/privacy_local_workspace_1796733055899.jpg',
    imageAlt: 'Minimalist studio desk with white paper documents, laptop, and crimson geometric bookmark',
    excerpt: 'Traditional online converters upload your contracts and resumes to remote cloud servers. Learn how to convert a text PDF in your browser and when a scan needs OCR instead.',
    relatedToolSlugs: ['pdf-to-word', 'pdf-to-text-ocr', 'word-to-pdf', 'redact-pdf', 'compare-pdf'],
    sections: [
      {
        heading: 'The hidden cost of cloud-based PDF converters',
        paragraphs: [
          'Most online PDF sites transfer your entire document over the internet to third-party servers, store it in temporary buckets, run server-side conversion scripts, and stream the output back. Even when services promise deletion after an hour, sensitive contracts, tax filings, and resumes have already left your control.',
        ],
      },
      {
        heading: 'How browser-local PDF to Word works on FormatMitra',
        paragraphs: [
          'FormatMitra loads lightweight PDF parsing and OpenXML document builders directly into your browser tab. When you select a PDF, text lines, coordinates, and font sizes are read in local RAM and packaged directly into a standard .docx file.',
          'The page and its conversion components must load first. Your file is processed on your device rather than uploaded to a conversion server.',
        ],
      },
      {
        heading: 'Tips for the cleanest Word conversion results',
        paragraphs: [
          'Try selecting and copying a few words in the PDF first. If you can select text, use PDF to Word. If you can only select the whole page as an image, use PDF OCR for English or Hindi scans and review the recognised text before saving as Word.',
        ],
      },
    ],
  },
  {
    slug: 'indian-exam-photo-signature-size-specifications',
    title: 'Complete Photo & Signature Size Guide for Indian Competitive Exams',
    seoTitle: 'SSC, UPSC, NEET Photo & Signature Size Guide | FormatMitra',
    seoDescription: 'Reference table of exact KB limits and pixel dimensions for SSC, UPSC, IBPS, NEET, JEE, and PAN card photo and signature uploads.',
    category: 'Exam Uploads',
    readTime: '6 min read',
    publishedDate: 'December 2026',
    image: '/src/assets/images/guide_exam_documents_1796733053529.jpg',
    imageAlt: 'Neatly arranged application sheets and passport frames on cool stone surface',
    excerpt: 'Stop guessing pixel sizes and KB limits. Use this clean specification reference for SSC, UPSC, IBPS, GATE, and PAN card uploads.',
    relatedToolSlugs: ['compress-image-to-20kb', 'compress-photo-to-50kb', 'passport-photo-maker', 'signature-resizer'],
    sections: [
      {
        heading: 'Standard photo and signature requirements across portals',
        paragraphs: [
          'While every notification should be double-checked before final submission, most Indian exam boards follow consistent size bands:',
        ],
        bullets: [
          'SSC (CGL / CHSL / MTS): Photo 20 KB–50 KB (3.5 × 4.5 cm), Signature 10 KB–20 KB (4.0 × 2.0 cm / ~140×60 px).',
          'UPSC (CSE / NDA / CDS): Photo 20 KB–300 KB (350×350 to 1000×1000 px), Signature 20 KB–300 KB on plain white paper.',
          'IBPS / SBI Banking: Photo 20 KB–50 KB (200×230 px), Signature 10 KB–20 KB (140×60 px) in black ink.',
          'PAN Card (NSDL / UTIITSL): Photo 25×35 mm under 50 KB (200 DPI), Signature 2×4.5 cm under 50 KB.',
        ],
      },
      {
        heading: 'How to fix gray phone photos of handwritten signatures',
        paragraphs: [
          'Taking a phone photo of your signature under indoor tube lights leaves a gray cast that increases JPEG file size and looks muddy. Use FormatMitra Signature Resizer with the Clean White Background switch enabled to push background paper to pure white while keeping ink strokes crisp and strictly under 20 KB.',
        ],
      },
    ],
  },
  {
    slug: 'duplex-scanning-alternate-mix-and-bates-numbering',
    title: 'Advanced PDF Workflows: Duplex Alternate-Mix, Split Spreads & Bates Numbering',
    seoTitle: 'Alternate Mix, Split Spreads & Bates PDF Guide | FormatMitra',
    seoDescription: 'Master power-user PDF workflows: interleaving single-sided duplex scans, cutting two-page book spreads, and applying legal Bates numbering.',
    category: 'Power Workflows',
    readTime: '5 min read',
    publishedDate: 'December 2026',
    image: '/src/assets/images/guide_pdf_workflow_1796733056793.jpg',
    imageAlt: 'Folded architectural white paper layers with subtle crimson paper edge accent',
    excerpt: 'Go beyond basic merging. Learn three time-saving document workflows used by legal teams, researchers, and busy offices.',
    relatedToolSlugs: ['alternate-mix-pdf', 'split-pdf-in-half', 'bates-numbering', 'nup-pdf'],
    sections: [
      {
        heading: '01. Collating single-sided scanner stacks with Alternate & Mix',
        paragraphs: [
          'If your office scanner lacks an automatic duplex feeder, scan all front (odd) sides into one PDF, flip the stack, and scan all back (even) sides into a second PDF. Load both into Alternate & Mix PDF, toggle Reverse Order on the second file, and receive a perfectly ordered document in one click.',
        ],
      },
      {
        heading: '02. Turning two-page book scans into mobile-friendly pages',
        paragraphs: [
          'Reading double-page landscape book spreads on a phone forces constant pinching and zooming. Split Pages in Half cleanly bisects every spread along the center gutter without re-compressing text, doubling page count into crisp single-page reading order.',
        ],
      },
      {
        heading: '03. Sequential Bates Numbering for legal exhibits',
        paragraphs: [
          'Legal productions require unique, uninterrupted page identifiers across dozens of exhibits. Load all exhibits into Bates Numbering, set a prefix like EXHIBIT-A-, and FormatMitra stamps sequential zero-padded IDs cleanly across every file without ever uploading privileged documents.',
        ],
      },
    ],
  },
  {
    slug: 'compress-audio-and-video-locally-without-uploads',
    title: 'How to Compress Large Videos & Voice Recordings Without Uploading',
    seoTitle: 'Compress Video & Audio Locally in Browser | FormatMitra',
    seoDescription: 'Shrink personal videos and voice recordings locally in your browser using HTML5 MediaRecorder and Web Audio API with zero upload delays.',
    category: 'Media Optimization',
    readTime: '4 min read',
    publishedDate: 'December 2026',
    image: '/src/assets/images/privacy_local_workspace_1796733055899.jpg',
    imageAlt: 'Clean modern desk workspace with aluminum laptop and documents in natural daylight',
    excerpt: 'Uploading a 100 MB video to an online compressor wastes data and time. Learn how to shrink audio and video right inside your browser.',
    relatedToolSlugs: ['compress-video', 'compress-audio', 'video-to-audio'],
    sections: [
      {
        heading: 'Why local media compression is faster on mobile data',
        paragraphs: [
          'Cloud video compressors force you to upload the entire raw 100 MB video first and then download the output. On cellular connections, uploading alone can take minutes. Browser-local compression skips the network completely.',
        ],
      },
      {
        heading: 'Choosing the right video resolution and audio sample rate',
        paragraphs: [
          'For WhatsApp, email, or LMS homework portals, 480p at 1 Mbps delivers clean motion at a fraction of 1080p size. For spoken voice memos and lectures, switching audio to 16 kHz or 22 kHz Mono shrinks raw WAV recordings by up to 80% while keeping speech crystal clear.',
        ],
      },
    ],
  },
  {
    slug: 'prepare-clean-print-ready-pdfs-resize-crop-nup',
    title: 'Preparing Print-Ready PDFs: Crop, Resize to A4 & N-Up Handouts',
    seoTitle: 'Prepare Print-Ready PDFs: Crop, A4 & N-Up | FormatMitra',
    seoDescription: 'Fix mixed Letter/A4 margins, trim wasted whitespace, and arrange 2-up or 4-up slide handouts before printing to save paper and ink.',
    category: 'Print & Layout',
    readTime: '4 min read',
    publishedDate: 'December 2026',
    image: '/src/assets/images/guide_pdf_workflow_1796733056793.jpg',
    imageAlt: 'Precision folded white paper sheets casting architectural shadows',
    excerpt: 'Three quick local steps to turn mismatched lecture slides and mixed-size PDFs into clean, ink-saving print packets.',
    relatedToolSlugs: ['crop-pdf', 'resize-pdf', 'nup-pdf', 'grayscale-pdf'],
    sections: [
      {
        heading: 'Fix mixed page sizes before printing',
        paragraphs: [
          'When you merge downloaded US Letter reports with Indian A4 certificates, printers often clip headers or shrink pages unpredictably. Running Resize PDF Pages to A4 centers every page proportionally on uniform sheets.',
        ],
      },
      {
        heading: 'Cut paper and toner usage by 75% on lecture slides',
        paragraphs: [
          'Before printing a 60-page lecture deck, run Grayscale PDF to remove colored slide backgrounds and then use N-Up PDF (4 pages per sheet) with hairline borders. Your 60-page deck prints neatly onto 15 crisp sheets.',
        ],
      },
    ],
  },
];

export const GUIDE_BY_SLUG: Record<string, GuideArticle> = Object.fromEntries(
  GUIDES.map((g) => [g.slug, g])
);
