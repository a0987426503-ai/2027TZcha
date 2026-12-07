import {
  allTwentyFourArticles,
  rawProviders,
  rawTopics,
  siteConfig,
} from './catalog-store.ts';
import { getComparePairs } from './ranking-engine.ts';
import { getPrimaryOrigin } from './site-origin.ts';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function getAllSitemapRoutes(): { path: string; priority: string; changefreq: string }[] {
  const staticPages = [
    { path: '/', priority: '1.0', changefreq: 'daily' },
    { path: '/ranking/', priority: '0.95', changefreq: 'daily' },
    { path: '/providers/', priority: '0.92', changefreq: 'daily' },
    { path: '/tier-list/', priority: '0.90', changefreq: 'weekly' },
    { path: '/database/', priority: '0.88', changefreq: 'weekly' },
    { path: '/compare/', priority: '0.88', changefreq: 'weekly' },
    { path: '/recommend/', priority: '0.90', changefreq: 'weekly' },
    { path: '/guides/', priority: '0.86', changefreq: 'weekly' },
    { path: '/clients/', priority: '0.84', changefreq: 'weekly' },
    { path: '/issues/', priority: '0.84', changefreq: 'weekly' },
    { path: '/methodology/', priority: '0.75', changefreq: 'monthly' },
    { path: '/about/', priority: '0.70', changefreq: 'monthly' },
    { path: '/changelog/', priority: '0.70', changefreq: 'monthly' },
    { path: '/disclaimer/', priority: '0.65', changefreq: 'monthly' },
    { path: '/search/', priority: '0.65', changefreq: 'weekly' },
  ];

  const reviewPages = rawProviders.map((p) => ({
    path: `/reviews/${p.slug}/`,
    priority: '0.88',
    changefreq: 'weekly',
  }));

  const topicPages = rawTopics.map((t) => ({
    path: `/recommend/${t.slug}/`,
    priority: '0.86',
    changefreq: 'weekly',
  }));

  const comparePages = getComparePairs().map((pair) => ({
    path: `/compare/${pair.pairSlug}/`,
    priority: '0.82',
    changefreq: 'weekly',
  }));

  const articlePages = allTwentyFourArticles.map((art) => ({
    path: art.route,
    priority: '0.82',
    changefreq: 'monthly',
  }));

  return [...staticPages, ...reviewPages, ...topicPages, ...comparePages, ...articlePages];
}

export function buildSitemapXml(): string {
  const origin = getPrimaryOrigin().replace(/\/$/, '');
  const routes = getAllSitemapRoutes();
  const entries = routes
    .map(
      (r) => `  <url>
    <loc>${escapeXml(`${origin}${r.path}`)}</loc>
    <lastmod>${siteConfig.data_updated_at}</lastmod>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

export function buildRobotsTxt(): string {
  const origin = getPrimaryOrigin().replace(/\/$/, '');
  return `User-agent: *
Allow: /

Sitemap: ${origin}/sitemap.xml
`;
}

export function buildFeedXml(): string {
  const origin = getPrimaryOrigin().replace(/\/$/, '');
  const updatedIso = `${siteConfig.data_updated_at}T00:00:00Z`;
  const items = allTwentyFourArticles
    .slice(0, 24)
    .map(
      (art) => `    <item>
      <title>${escapeXml(art.doc.title)}</title>
      <link>${escapeXml(`${origin}${art.route}`)}</link>
      <guid isPermaLink="true">${escapeXml(`${origin}${art.route}`)}</guid>
      <pubDate>${new Date(updatedIso).toUTCString()}</pubDate>
      <description>${escapeXml(art.doc.summary)}</description>
      <category>${escapeXml(art.group)}</category>
    </item>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(siteConfig.site_name)}</title>
    <link>${escapeXml(`${origin}/`)}</link>
    <description>${escapeXml(siteConfig.site_tagline)}</description>
    <language>${escapeXml(siteConfig.language)}</language>
    <lastBuildDate>${new Date(updatedIso).toUTCString()}</lastBuildDate>
    <atom:link href="${escapeXml(`${origin}/feed.xml`)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
}
