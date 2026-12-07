import type { APIRoute } from 'astro';
import { allTwentyFourArticles, rawTopics } from '../lib/catalog-store.ts';
import { formatUnitGb, formatYuan } from '../lib/format-utils.ts';
import { evaluatedCatalog } from '../lib/ranking-engine.ts';

export const GET: APIRoute = () => {
  const entries = [
    ...evaluatedCatalog.map((item) => ({
      type: 'provider',
      typeLabel: '机场评测',
      title: `${item.provider.name}（${item.lineLabel}）`,
      subtitle: `${item.tierName} · 起步 ${formatYuan(item.entryMonthlyPrice)} · 最低 ${formatUnitGb(item.bestMonthlyUnitCost)}`,
      keywords: [
        item.provider.name,
        item.provider.promo_code,
        item.provider.line_type_raw,
        ...item.provider.protocols,
        item.provider.plans_summary,
      ]
        .filter(Boolean)
        .join(' '),
      url: `/reviews/${item.provider.slug}/`,
    })),
    ...rawTopics.map((t) => ({
      type: 'topic',
      typeLabel: '选型专题',
      title: t.title,
      subtitle: t.summary,
      keywords: [t.title, t.summary, ...t.target_keywords].join(' '),
      url: `/recommend/${t.slug}/`,
    })),
    ...allTwentyFourArticles.map((art) => ({
      type: 'article',
      typeLabel: art.group,
      title: art.doc.title,
      subtitle: art.doc.summary,
      keywords: [art.doc.title, art.doc.summary, art.doc.category, ...art.doc.target_keywords].join(' '),
      url: art.route,
    })),
  ];

  return new Response(JSON.stringify(entries), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
