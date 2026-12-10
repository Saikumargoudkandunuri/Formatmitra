import { useEffect } from 'react';

export interface SeoConfig {
  title: string;
  description: string;
  path: string;
  ogType?: 'website' | 'article';
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  noindex?: boolean;
}

const SITE_ORIGIN_FALLBACK = 'https://formatmitra.dpdns.org';

export function buildCanonicalUrl(path: string, origin?: string): string {
  const base = (origin || SITE_ORIGIN_FALLBACK).replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return cleanPath === '/' ? `${base}/` : `${base}${cleanPath}`;
}

export function buildToolJsonLd(params: {
  name: string;
  description: string;
  url: string;
  categoryLabel: string;
  steps: string[];
  faqs: { question: string; answer: string }[];
  fromFormat?: string;
  toFormat?: string;
}): Record<string, unknown>[] {
  const origin = new URL(params.url).origin;
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: `${params.name} – FormatMitra`,
      url: params.url,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'All',
      browserRequirements: 'Requires modern HTML5 browser (Chrome, Edge, Safari, Firefox)',
      isAccessibleForFree: true,
      description: params.description,
      featureList: [
        params.fromFormat && params.toFormat
          ? `Converts ${params.fromFormat} to ${params.toFormat} locally in browser`
          : '100% client-side browser conversion',
        'Zero server file uploads',
        'No account registration or watermarks',
      ],
      publisher: {
        '@type': 'Organization',
        name: 'FormatMitra',
        url: `${origin}/`,
      },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: params.categoryLabel, item: `${origin}/#tool-directory` },
        { '@type': 'ListItem', position: 3, name: params.name, item: params.url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: `How to use ${params.name} online for free`,
      description: params.description,
      totalTime: 'PT1M',
      tool: [{ '@type': 'HowToTool', name: 'FormatMitra Browser Engine' }],
      step: params.steps.map((text, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        name: `Step ${idx + 1}`,
        text,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: params.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    },
  ];
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function useSeoMeta(config: SeoConfig) {
  useEffect(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : SITE_ORIGIN_FALLBACK;
    const canonical = buildCanonicalUrl(config.path, origin);

    document.title = config.title;
    setMetaTag('name', 'description', config.description);
    setMetaTag('name', 'robots', config.noindex ? 'noindex, follow' : 'index, follow');
    setMetaTag('property', 'og:type', config.ogType ?? 'website');
    setMetaTag('property', 'og:title', config.title);
    setMetaTag('property', 'og:description', config.description);
    setMetaTag('property', 'og:url', canonical);
    setMetaTag('property', 'og:site_name', 'FormatMitra');
    setMetaTag('name', 'twitter:title', config.title);
    setMetaTag('name', 'twitter:description', config.description);

    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', canonical);

    const dynamicId = 'fm-route-jsonld';
    let script = document.getElementById(dynamicId) as HTMLScriptElement | null;
    if (config.jsonLd) {
      if (!script) {
        script = document.createElement('script');
        script.id = dynamicId;
        script.type = 'application/ld+json';
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify(config.jsonLd);
    } else if (script) {
      script.remove();
    }
  }, [config.title, config.description, config.path, config.ogType, config.noindex, config.jsonLd]);
}
