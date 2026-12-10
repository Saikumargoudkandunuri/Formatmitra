import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {TOOLS} from './src/data/tools';
import {GUIDES} from './src/data/guides';

const SITE_ORIGIN = 'https://formatmitra.dpdns.org';

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildStaticPageHtml(
  template: string,
  meta: {
    title: string;
    description: string;
    canonical: string;
    ogType?: 'website' | 'article';
    jsonLd: Record<string, unknown> | Record<string, unknown>[];
    noscriptHtml: string;
  }
): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeUrl = escapeHtmlAttr(meta.canonical);
  const ogType = meta.ogType ?? 'website';

  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  html = html.replace(
    /<meta\s+name="description"[\s\S]*?\/>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<link\s+rel="canonical"[\s\S]*?\/>/i,
    `<link rel="canonical" href="${safeUrl}" />`
  );
  html = html.replace(
    /<meta\s+property="og:type"[\s\S]*?\/>/i,
    `<meta property="og:type" content="${ogType}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"[\s\S]*?\/>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"[\s\S]*?\/>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+property="og:url"[\s\S]*?\/>/i,
    `<meta property="og:url" content="${safeUrl}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:title"[\s\S]*?\/>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );

  const ldScript = `<script type="application/ld+json" id="fm-route-jsonld">${JSON.stringify(
    meta.jsonLd
  )}</script>`;
  html = html.replace('</head>', `    ${ldScript}\n  </head>`);
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"></div>\n    <noscript>${meta.noscriptHtml}</noscript>`
  );
  return html;
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          id: '/',
          name: 'FormatMitra',
          short_name: 'FormatMitra',
          description:
            '81 free browser-local PDF, exam photo, OCR, document builder, bulk converter, image, and media tools with zero uploads.',
          theme_color: '#09090B',
          background_color: '#FAFAFA',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 12,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/(cdn\.jsdelivr\.net|tessdata\.projectnaptha\.com)\/.*(tesseract|traineddata).*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'formatmitra-ocr-models-cache',
                expiration: {
                  maxEntries: 12,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Generates dedicated static HTML pages for Cloudflare Pages SEO/GEO/AEO
      // along with fresh sitemap.xml and llms.txt across all tools + guides.
      {
        name: 'cloudflare-static-seo-routes',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const publicDir = path.resolve(__dirname, 'public');
          const indexPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(indexPath)) return;

          const template = fs.readFileSync(indexPath, 'utf-8');
          const today = new Date().toISOString().slice(0, 10);

          const writeRouteHtml = (routePath: string, html: string) => {
            const clean = routePath.replace(/^\/+|\/+$/g, '');
            const targetDir = path.join(distDir, clean);
            fs.mkdirSync(targetDir, {recursive: true});
            fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf-8');
          };

          // 1. Pre-render static SEO/AEO/GEO HTML for every single tool page
          for (const tool of TOOLS) {
            const url = `${SITE_ORIGIN}/${tool.slug}`;
            const jsonLd = [
              {
                '@context': 'https://schema.org',
                '@type': 'WebApplication',
                name: `${tool.name} – FormatMitra`,
                url,
                applicationCategory: 'UtilitiesApplication',
                operatingSystem: 'All',
                isAccessibleForFree: true,
                description: tool.seoDescription,
                featureList: [
                  `Converts ${tool.fromFormat} to ${tool.toFormat} locally in browser`,
                  'Zero server file uploads',
                  'Free forever with no registration',
                ],
                offers: {'@type': 'Offer', price: '0', priceCurrency: 'INR'},
              },
              {
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                  {'@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/`},
                  {
                    '@type': 'ListItem',
                    position: 2,
                    name: tool.categoryLabel,
                    item: `${SITE_ORIGIN}/#tool-directory`,
                  },
                  {'@type': 'ListItem', position: 3, name: tool.name, item: url},
                ],
              },
              {
                '@context': 'https://schema.org',
                '@type': 'HowTo',
                name: `How to use ${tool.name} online for free`,
                description: tool.seoDescription,
                step: tool.steps.map((text, idx) => ({
                  '@type': 'HowToStep',
                  position: idx + 1,
                  text,
                })),
              },
              {
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: tool.faqs.map((f) => ({
                  '@type': 'Question',
                  name: f.question,
                  acceptedAnswer: {'@type': 'Answer', text: f.answer},
                })),
              },
            ];

            const noscriptHtml = `<main><h1>${escapeHtmlAttr(tool.h1)}</h1><p>${escapeHtmlAttr(
              tool.seoDescription
            )}</p><p>Converts ${escapeHtmlAttr(tool.fromFormat)} to ${escapeHtmlAttr(
              tool.toFormat
            )} 100% locally in your browser with zero uploads.</p><ol>${tool.steps
              .map((s) => `<li>${escapeHtmlAttr(s)}</li>`)
              .join('')}</ol></main>`;

            writeRouteHtml(
              tool.slug,
              buildStaticPageHtml(template, {
                title: tool.seoTitle,
                description: tool.seoDescription,
                canonical: url,
                jsonLd,
                noscriptHtml,
              })
            );
          }

          // 2. Pre-render Guides index & individual Guide detail pages
          writeRouteHtml(
            'guides',
            buildStaticPageHtml(template, {
              title: 'File Conversion & Indian Exam Upload Guides | FormatMitra',
              description:
                'Original step-by-step guides for SSC/UPSC 100 KB PDF compression, 20 KB exam photos, duplex scanning, and private local PDF workflows.',
              canonical: `${SITE_ORIGIN}/guides`,
              jsonLd: {
                '@context': 'https://schema.org',
                '@type': 'CollectionPage',
                name: 'FormatMitra Conversion Guides',
                url: `${SITE_ORIGIN}/guides`,
              },
              noscriptHtml: `<main><h1>File Conversion & Exam Upload Guides</h1><ul>${GUIDES.map(
                (g) => `<li><a href="/guides/${g.slug}">${escapeHtmlAttr(g.title)}</a></li>`
              ).join('')}</ul></main>`,
            })
          );

          for (const guide of GUIDES) {
            const url = `${SITE_ORIGIN}/guides/${guide.slug}`;
            writeRouteHtml(
              `guides/${guide.slug}`,
              buildStaticPageHtml(template, {
                title: guide.seoTitle,
                description: guide.seoDescription,
                canonical: url,
                ogType: 'article',
                jsonLd: {
                  '@context': 'https://schema.org',
                  '@type': 'Article',
                  headline: guide.title,
                  description: guide.seoDescription,
                  url,
                  datePublished: guide.publishedDate,
                  author: {'@type': 'Organization', name: 'FormatMitra'},
                },
                noscriptHtml: `<article><h1>${escapeHtmlAttr(guide.title)}</h1><p>${escapeHtmlAttr(
                  guide.excerpt
                )}</p></article>`,
              })
            );
          }

          // 3. Pre-render Trust & Legal pages
          const trustPages = [
            {
              slug: 'about',
              title: 'About FormatMitra – Browser-Local Privacy Architecture',
              description:
                `Learn how FormatMitra provides ${TOOLS.length} free PDF, OCR, exam photo, document builder, bulk converter, image, and media tools with zero server uploads and full document privacy.`,
            },
            {
              slug: 'contact',
              title: 'Contact FormatMitra – Support, Tool Requests & Partnerships',
              description:
                'Contact the FormatMitra team to request new file converters, report browser issues, or ask privacy questions.',
            },
            {
              slug: 'privacy-policy',
              title: 'Privacy Policy – Zero File Upload Guarantee | FormatMitra',
              description:
                `Read FormatMitra privacy policy. All ${TOOLS.length} file conversions execute locally inside your browser with zero file uploads to remote servers.`,
            },
            {
              slug: 'terms',
              title: 'Terms of Service | FormatMitra',
              description:
                'Terms of service for using FormatMitra free browser-local PDF, document, image, data, audio, and video tools.',
            },
          ];

          for (const tp of trustPages) {
            const url = `${SITE_ORIGIN}/${tp.slug}`;
            writeRouteHtml(
              tp.slug,
              buildStaticPageHtml(template, {
                title: tp.title,
                description: tp.description,
                canonical: url,
                jsonLd: {
                  '@context': 'https://schema.org',
                  '@type': 'WebPage',
                  name: tp.title,
                  url,
                  description: tp.description,
                },
                noscriptHtml: `<main><h1>${escapeHtmlAttr(tp.title)}</h1><p>${escapeHtmlAttr(
                  tp.description
                )}</p></main>`,
              })
            );
          }

          // 4. Generate complete sitemap.xml for all routes
          const sitemapEntries: {loc: string; priority: string; changefreq: string}[] = [
            {loc: `${SITE_ORIGIN}/`, priority: '1.0', changefreq: 'weekly'},
            ...TOOLS.map((t) => ({
              loc: `${SITE_ORIGIN}/${t.slug}`,
              priority: t.featured ? '0.9' : '0.8',
              changefreq: 'monthly',
            })),
            {loc: `${SITE_ORIGIN}/guides`, priority: '0.8', changefreq: 'weekly'},
            ...GUIDES.map((g) => ({
              loc: `${SITE_ORIGIN}/guides/${g.slug}`,
              priority: '0.7',
              changefreq: 'monthly',
            })),
            ...trustPages.map((tp) => ({
              loc: `${SITE_ORIGIN}/${tp.slug}`,
              priority: '0.5',
              changefreq: 'yearly',
            })),
          ];

          const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries
  .map(
    (e) =>
      `  <url>\n    <loc>${e.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`
  )
  .join('\n')}
</urlset>
`;
          fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf-8');
          if (fs.existsSync(publicDir)) {
            fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf-8');
          }

          // 5. Generate GEO llms.txt index for AI search engines (ChatGPT, Perplexity, Gemini, Claude)
          const llmsLines: string[] = [
            '# FormatMitra (formatmitra.dpdns.org)',
            '',
            `> FormatMitra offers ${TOOLS.length} free, no-login, 100% browser-local PDF, document, image, spreadsheet, data, Indian exam upload, audio, and video conversion tools. Every file is processed inside the user's browser with zero server uploads.`,
            '',
            '## Core Guarantees',
            '- **100% Free Forever**: No subscriptions, watermarks, daily limits, or login walls.',
            '- **Zero Server Uploads**: Built on PDF-lib, PDF.js, SheetJS, Mammoth, JSZip, HTML5 Canvas, and Web Audio API.',
            '- **Indian Exam Portal Presets**: Exact KB limits for SSC, UPSC, IBPS, GATE, and PAN portals (20 KB, 50 KB, 100 KB, 200 KB).',
            '',
            `## All ${TOOLS.length} Dedicated Tool URLs`,
            ...TOOLS.map(
              (t) =>
                `- [${t.name} (${t.fromFormat} -> ${t.toFormat})](${SITE_ORIGIN}/${t.slug}): ${t.shortDesc}`
            ),
            '',
            '## Practical Guides',
            ...GUIDES.map((g) => `- [${g.title}](${SITE_ORIGIN}/guides/${g.slug}): ${g.excerpt}`),
            '',
            '## Trust & Legal',
            `- [About FormatMitra](${SITE_ORIGIN}/about)`,
            `- [Privacy Policy](${SITE_ORIGIN}/privacy-policy)`,
            `- [Terms of Service](${SITE_ORIGIN}/terms)`,
            `- [Contact](${SITE_ORIGIN}/contact)`,
            '',
          ];
          const llmsTxt = llmsLines.join('\n');
          fs.writeFileSync(path.join(distDir, 'llms.txt'), llmsTxt, 'utf-8');
          if (fs.existsSync(publicDir)) {
            fs.writeFileSync(path.join(publicDir, 'llms.txt'), llmsTxt, 'utf-8');
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
