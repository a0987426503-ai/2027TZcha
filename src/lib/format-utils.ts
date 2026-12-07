import type { DataResetPeriod, PlanPeriod, TechnicalArticle } from '../types/lookup.ts';

export function formatYuan(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return '官网实时';
  }
  return Number.isInteger(value) ? `${value} 元` : `${value.toFixed(2)} 元`;
}

export function formatUnitGb(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return '以官网为准';
  }
  return `¥${value.toFixed(2)}/GB`;
}

export function formatPlanPeriod(period: PlanPeriod): string {
  const labels: Record<PlanPeriod, string> = {
    month: '按月订阅',
    quarter: '季度订阅',
    half_year: '半年订阅',
    year: '年度订阅',
    one_time: '不限时流量包',
  };
  return labels[period];
}

export function formatDataReset(dp: DataResetPeriod): string {
  const labels: Record<DataResetPeriod, string> = {
    monthly_reset: '每月定期重置',
    annual_total: '整年共享总额',
    lifetime_quota: '永不过期用完即止',
  };
  return labels[dp];
}

const SHORT_TOPIC_NAMES: Record<string, string> = {
  budget: '20元内便宜月付',
  annual: '年付长持优选',
  iepl: 'IEPL/IPLC专线',
  'non-expiring': '不限时流量包',
  'high-traffic': '高配大流量池',
  veteran: '老牌稳定交付',
  trojan: 'VLESS/Trojan',
  backup: '主备双线容灾',
};

export function getShortTopicLabel(slug: string, fallbackTitle: string): string {
  return SHORT_TOPIC_NAMES[slug] ?? fallbackTitle.slice(0, 12);
}

const SHORT_ARTICLE_NAMES: Record<string, string> = {
  'selection-matrix-2027': '稳定选型决策模型',
  'dedicated-line-architecture-2027': 'IEPL/IPLC专线解析',
  'protocol-stack-2027': 'VLESS与Trojan协议',
  'budget-period-planning-2027': '月付年付精算规划',
  'ai-workspace-network-purity-2027': 'AI办公分流防风控',
  'streaming-4k-unlock-2027': '4K超清影音调优',
  'first-import-setup-2027': '新手三步订阅导入',
  'evening-peak-verify-2027': '晚高峰实测验线法',
  'dual-line-failover-2027': '主备双线容灾实战',
  'multi-device-sync-2027': '多端省电与防偷跑',
  'hiddify-cross-platform-2027': 'Hiddify跨端配置',
  'flclash-cross-platform-2027': 'FlClash分应用技巧',
  'clash-verge': 'Clash Verge Rev',
  shadowrocket: 'Shadowrocket 小火箭',
  'sing-box': 'sing-box 二进制配置',
  v2rayn: 'v2rayN 桌面双核',
  stash: 'Stash 苹果多端',
  'quantumult-x': 'Quantumult X 圈X',
  'subscription-sync-timeout': '订阅拉取超时排查',
  'protocol-mismatch-missing-nodes': '导入节点为空修复',
  'peak-hour-latency-dns-fix': '晚高峰降速DNS治理',
  'terminal-cli-bypass-tun': 'Git终端未走代理',
  'quota-exhausted-concurrency': '流量异常与并发冲突',
  'ai-captcha-frequent-risk': 'AI人机验证频发排查',
};

export function getShortArticleLabel(slug: string, fallbackTitle: string): string {
  return SHORT_ARTICLE_NAMES[slug] ?? fallbackTitle.slice(0, 14);
}

export function countHanziInText(text: string): number {
  const matches = text.match(/[\u4e00-\u9fff]/g);
  return matches ? matches.length : 0;
}

export function flattenPureBodyText(doc: TechnicalArticle): string {
  const chunks: string[] = [doc.core_takeaway];
  for (const sec of doc.sections) {
    chunks.push(...sec.paragraphs);
    if (sec.bullets) chunks.push(...sec.bullets);
    if (sec.table) {
      if (sec.table.caption) chunks.push(sec.table.caption);
      for (const row of sec.table.rows) chunks.push(...row);
    }
  }
  for (const f of doc.faq) {
    chunks.push(f.q, f.a);
  }
  return chunks.join('\n');
}

export function flattenFullArticleText(doc: TechnicalArticle): string {
  const head = [doc.title, doc.summary, ...doc.sections.map((s) => s.heading)];
  return [...head, flattenPureBodyText(doc)].join('\n');
}

export function countPureBodyHanzi(doc: TechnicalArticle): number {
  return countHanziInText(flattenPureBodyText(doc));
}

export function countAllHanzi(doc: TechnicalArticle): number {
  return countHanziInText(flattenFullArticleText(doc));
}
