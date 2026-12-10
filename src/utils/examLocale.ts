import type { ExamLang } from '../context/AppStateContext';

export const EXAM_LOCALE_SLUGS = new Set([
  'name-date-on-photo',
  'photo-signature-joiner',
  'compress-pdf-to-100kb',
  'compress-pdf-to-200kb',
  'compress-image-to-20kb',
  'compress-photo-to-50kb',
  'passport-photo-maker',
  'signature-resizer',
]);

export function isExamLocaleTool(slug: string): boolean {
  return EXAM_LOCALE_SLUGS.has(slug);
}

export interface ExamLocalizedToolCopy {
  title: string;
  subtitle: string;
  tip: string;
  privacyNote: string;
  stepsHeading: string;
  runButton: string;
  chooseFile: string;
  sampleButton: string;
  targetKbLabel: string;
  presetNote: string;
}

const HINDI_BY_SLUG: Record<string, ExamLocalizedToolCopy> = {
  'name-date-on-photo': {
    title: 'फोटो पर नाम और तारीख लिखें (SSC / UPSC / NEET)',
    subtitle:
      'सरकारी परीक्षा फॉर्म के लिए फोटो के नीचे सफेद पट्टी पर उम्मीदवार का नाम और फोटो की तारीख (DOP) लगाएँ और 20–50 KB में डाउनलोड करें।',
    tip: 'SSC CGL, CHSL, MTS, NEET और राज्य परीक्षाओं के लिए फोटो पर साफ काला टेक्स्ट और सफेद पट्टी आवश्यक होती है।',
    privacyNote: '100% ब्राउज़र में प्रोसेस होता है — आपकी फोटो किसी भी सर्वर पर अपलोड नहीं होती।',
    stepsHeading: 'फोटो पर नाम और तारीख कैसे जोड़ें',
    runButton: 'नाम और तारीख वाली फोटो बनाएँ',
    chooseFile: 'अपनी फोटो चुनें',
    sampleButton: 'सैंपल फोटो लोड करें',
    targetKbLabel: 'अधिकतम फाइल साइज़ (KB)',
    presetNote: 'SSC / Railway (20–50 KB) · UPSC / NEET (30–100 KB)',
  },
  'photo-signature-joiner': {
    title: 'फोटो और हस्ताक्षर जोड़ें (Photo + Signature Joiner)',
    subtitle:
      'अपनी पासपोर्ट फोटो और हस्ताक्षर (Signature) को एक ही साफ इमेज में अगल-बगल या ऊपर-नीचे जोड़ें और परीक्षा पोर्टल की KB सीमा में सेव करें।',
    tip: 'ऑनलाइन एडमिट कार्ड, राज्य पोर्टल और स्कॉलरशिप फॉर्म के लिए फोटो और साइन एक साथ अपलोड करने हेतु सर्वोत्तम।',
    privacyNote: 'पूरी तरह सुरक्षित — आपकी फोटो और हस्ताक्षर आपके डिवाइस से बाहर नहीं जाते।',
    stepsHeading: 'फोटो और हस्ताक्षर एक साथ कैसे जोड़ें',
    runButton: 'फोटो + हस्ताक्षर जोड़ें',
    chooseFile: 'फोटो / हस्ताक्षर चुनें',
    sampleButton: 'सैंपल फोटो और साइन लोड करें',
    targetKbLabel: 'लक्ष्य फाइल साइज़ (KB)',
    presetNote: 'ऊपर फोटो + नीचे हस्ताक्षर या बाएँ फोटो + दाएँ हस्ताक्षर चुनें।',
  },
  'compress-pdf-to-100kb': {
    title: 'PDF को 100 KB से कम करें (SSC / UPSC / मार्कशीट)',
    subtitle:
      'मार्कशीट, जाति प्रमाण-पत्र, आधार या डिग्री PDF को स्वतः 100 KB के भीतर कंप्रेस करें — पढ़ने योग्य स्पष्टता के साथ।',
    tip: 'सर्टिफिकेट के लिए ग्रेस्केल (Black & White) चालू रखें ताकि 100 KB से कम में भी अक्षर एकदम साफ रहें।',
    privacyNote: 'जीरो अपलोड — आपके दस्तावेज़ केवल आपके मोबाइल/कंप्यूटर में रहते हैं।',
    stepsHeading: 'PDF को 100 KB से कम कैसे करें',
    runButton: 'PDF को 100 KB में कंप्रेस करें',
    chooseFile: 'PDF फाइल चुनें',
    sampleButton: 'सैंपल PDF लोड करें',
    targetKbLabel: 'लक्ष्य साइज़ (KB)',
    presetNote: 'SSC, UPSC, स्कॉलरशिप और यूनिवर्सिटी पोर्टल (≤100 KB) के लिए उपयुक्त।',
  },
  'compress-pdf-to-200kb': {
    title: 'PDF को 200 KB से कम करें (बैंकिंग / GATE / कॉलेज पोर्टल)',
    subtitle:
      'मल्टी-पेज PDF, बैंक स्टेटमेंट या एडमिशन डॉक्यूमेंट को बिना क्वालिटी खराब किए 200 KB के नीचे लाएँ।',
    tip: 'IBPS, SBI, GATE और कॉलेज काउंसलिंग पोर्टल पर अक्सर 200 KB की अधिकतम सीमा होती है।',
    privacyNote: '100% लोकल ब्राउज़र प्रोसेसिंग — कोई लॉगिन या सर्वर अपलोड नहीं।',
    stepsHeading: 'PDF को 200 KB से कम कैसे करें',
    runButton: 'PDF को 200 KB में कंप्रेस करें',
    chooseFile: 'PDF फाइल चुनें',
    sampleButton: 'सैंपल PDF लोड करें',
    targetKbLabel: 'लक्ष्य साइज़ (KB)',
    presetNote: 'IBPS, GATE, DigiLocker और एडमिशन पोर्टल (≤200 KB) के लिए।',
  },
  'compress-image-to-20kb': {
    title: 'फोटो या इमेज को 20 KB से कम करें (SSC / IBPS / रेलवे)',
    subtitle:
      'पासपोर्ट फोटो या हस्ताक्षर की JPG फाइल को ठीक 20 KB या उससे कम साइज़ में बदलें — बिना धुंधलापन के।',
    tip: 'हस्ताक्षर (10–20 KB) और छोटे फॉर्म फोटो के लिए JPG फॉर्मेट सबसे बेहतर काम करता है।',
    privacyNote: '100% सुरक्षित — आपकी इमेज सर्वर पर नहीं भेजी जाती।',
    stepsHeading: 'इमेज को 20 KB से कम कैसे करें',
    runButton: '20 KB में कंप्रेस करें',
    chooseFile: 'फोटो चुनें',
    sampleButton: 'सैंपल फोटो लोड करें',
    targetKbLabel: 'लक्ष्य साइज़ (KB)',
    presetNote: 'SSC, IBPS, RRB और PAN हस्ताक्षर अपलोड (10–20 KB) के लिए।',
  },
  'compress-photo-to-50kb': {
    title: 'पासपोर्ट फोटो को 50 KB से कम करें (SSC / UPSC / PAN)',
    subtitle:
      'परीक्षा फॉर्म की फोटो को 20 KB से 50 KB की सटीक सीमा में लाएँ — स्पष्ट चेहरे और सही अनुपात के साथ।',
    tip: 'SSC CGL, IBPS PO, रेलवे RRB और NSDL PAN पोर्टल के लिए फोटो 20–50 KB के बीच होनी चाहिए।',
    privacyNote: 'सीधे आपके ब्राउज़र में काम करता है — जीरो अपलोड गारंटी।',
    stepsHeading: 'फोटो को 50 KB में कैसे बदलें',
    runButton: '50 KB में कंप्रेस करें',
    chooseFile: 'फोटो चुनें',
    sampleButton: 'सैंपल फोटो लोड करें',
    targetKbLabel: 'लक्ष्य साइज़ (KB)',
    presetNote: 'SSC, IBPS, PAN कार्ड और स्टेट PSC फॉर्म (20–50 KB) के लिए।',
  },
  'passport-photo-maker': {
    title: 'पासपोर्ट साइज़ फोटो मेकर (35×45 mm + प्रिंट शीट)',
    subtitle:
      'घर बैठे 35×45 mm भारतीय पासपोर्ट, PAN कार्ड या 4×6 / A4 प्रिंट शीट (8 से 30 कॉपी) एक क्लिक में बनाएँ।',
    tip: 'सफेद या हल्के नीले बैकग्राउंड के साथ 300 DPI प्रिंट-रेडी शीट तुरंत डाउनलोड करें।',
    privacyNote: 'आपकी व्यक्तिगत फोटो आपके फोन/कंप्यूटर में ही प्रोसेस होती है।',
    stepsHeading: 'पासपोर्ट फोटो और प्रिंट शीट कैसे बनाएँ',
    runButton: 'पासपोर्ट फोटो बनाएँ',
    chooseFile: 'अपनी फोटो चुनें',
    sampleButton: 'सैंपल फोटो लोड करें',
    targetKbLabel: 'प्रिंट शीट साइज़',
    presetNote: '35×45 mm भारतीय पासपोर्ट · 25×35 mm PAN · 2×2 इंच US वीज़ा।',
  },
  'signature-resizer': {
    title: 'हस्ताक्षर रिसाइज़र (Signature Resizer – 140×60 / 10–20 KB)',
    subtitle:
      'सफेद कागज पर किए गए हस्ताक्षर को SSC (140×60 px), IBPS (200×80 px) या GATE साइज़ में साफ सफेद बैकग्राउंड के साथ तैयार करें।',
    tip: '"Clean white paper" विकल्प से कागज़ की छाया हट जाती है और हस्ताक्षर एकदम गहरे व साफ दिखते हैं।',
    privacyNote: 'आपके हस्ताक्षर पूरी तरह गोपनीय रहते हैं — कोई सर्वर अपलोड नहीं।',
    stepsHeading: 'हस्ताक्षर को सही साइज़ में कैसे बदलें',
    runButton: 'हस्ताक्षर तैयार करें',
    chooseFile: 'हस्ताक्षर की फोटो चुनें',
    sampleButton: 'सैंपल हस्ताक्षर लोड करें',
    targetKbLabel: 'अधिकतम KB सीमा',
    presetNote: 'SSC / RRB (140×60 · ≤20 KB) · IBPS (200×80 · ≤20 KB)',
  },
};

export const EXAM_HUB_COPY = {
  en: {
    kicker: 'Indian Exam & Portal Pack',
    heading: 'Built for SSC, UPSC, IBPS, NEET & Railway upload limits',
    subheading:
      'Stamp Name & Date on exam photos, merge Photo + Signature, hit exact 20 KB / 50 KB / 100 KB / 200 KB limits, and keep Aadhaar or marksheets 100% private.',
  },
  hi: {
    kicker: 'परीक्षा फॉर्म टूल्स (SSC · UPSC · IBPS · NEET)',
    heading: 'सरकारी परीक्षा पोर्टल के सटीक KB और फोटो नियमों के लिए बनाया गया',
    subheading:
      'फोटो पर नाम व तारीख लिखें, फोटो + हस्ताक्षर जोड़ें और PDF/फोटो को ठीक 20 KB, 50 KB, 100 KB या 200 KB में बदलें — बिना किसी सर्वर अपलोड के।',
  },
};

export function getExamUiCopy(lang: ExamLang, slug: string): ExamLocalizedToolCopy | null {
  if (lang !== 'hi') return null;
  return HINDI_BY_SLUG[slug] ?? null;
}
