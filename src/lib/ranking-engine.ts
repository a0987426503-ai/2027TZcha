import type {
  ComparePair,
  EvaluatedProvider,
  PlanRecord,
  ProviderRecord,
  SpecialtyBoard,
  TierCode,
} from '../types/lookup.ts';
import {
  CHAMPION_ID,
  FIXED_7_TO_8,
  FIXED_TOP_1_TO_3,
  SHUFFLE_4_TO_6,
  getPlansByProviderId,
  rawProviders,
  siteConfig,
} from './catalog-store.ts';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deterministicShuffle<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  const next = createMulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function calcLineScore(item: ProviderRecord): number {
  if (item.line_category === 'dedicated') return 95;
  if (item.line_category === 'dedicated_bgp') return 91;
  return 86;
}

function calcProtocolScore(item: ProviderRecord): number {
  const hasVless = item.protocols.includes('VLESS');
  const hasTrojan = item.protocols.includes('Trojan');
  const hasHy2 = item.protocols.includes('Hysteria2');
  if (hasVless && (hasTrojan || hasHy2)) return 96;
  if (hasVless) return 93;
  if (hasTrojan) return 89;
  return 84;
}

function calcLongevityScore(item: ProviderRecord): number {
  if (typeof item.launched_year !== 'number' || !Number.isFinite(item.launched_year)) {
    return 86;
  }
  const years = Math.max(0, 2027 - item.launched_year);
  return Math.min(98, 80 + years * 4);
}

function calcTransparencyScore(item: ProviderRecord, plans: PlanRecord[]): number {
  let pts = 78;
  if (item.min_monthly_price > 0) pts += 9;
  if (plans.length >= 2) pts += 6;
  if (item.promo_code.trim().length > 0) pts += 5;
  return Math.min(98, pts);
}

function resolveLineLabel(item: ProviderRecord): string {
  if (item.line_category === 'dedicated') {
    return item.line_type_raw.includes('IPLC') ? 'IEPL / IPLC 专线' : 'IEPL 跨境专线';
  }
  if (item.line_category === 'dedicated_bgp') {
    return '专线 + BGP 多线';
  }
  return '官网实时弹性专线';
}

function calcEntryMonthly(item: ProviderRecord, plans: PlanRecord[]): number | null {
  const primary = plans.find((p) => p.is_primary_monthly);
  if (primary) return primary.price;
  if (item.min_monthly_price > 0) return item.min_monthly_price;
  return null;
}

function calcBestUnitCost(plans: PlanRecord[]): number | null {
  const monthly = plans.filter((p) => p.period === 'month' && p.data_gb > 0);
  if (monthly.length === 0) return null;
  const minUnit = monthly.reduce((acc, p) => {
    const unit = p.price / p.data_gb;
    return unit < acc ? unit : acc;
  }, Number.POSITIVE_INFINITY);
  return Number.isFinite(minUnit) ? round2(minUnit) : null;
}

function evaluateProvider(provider: ProviderRecord, effectiveRank: number): EvaluatedProvider {
  const plans = getPlansByProviderId(provider.id);
  const primaryMonthlyPlan = plans.find((p) => p.is_primary_monthly);
  const annualPlan = plans.find((p) => p.period === 'year');
  const oncePlan = plans.find((p) => p.period === 'one_time');
  const entryMonthlyPrice = calcEntryMonthly(provider, plans);
  const bestMonthlyUnitCost = calcBestUnitCost(plans);
  const annualMonthlyEquiv =
    annualPlan && annualPlan.data_period === 'monthly_reset'
      ? round2(annualPlan.price / 12)
      : null;

  const lineScore = calcLineScore(provider);
  const protocolScore = calcProtocolScore(provider);
  const longevityScore = calcLongevityScore(provider);
  const transparencyScore = calcTransparencyScore(provider, plans);

  const rawScore = round2(
    lineScore * 0.34 +
      protocolScore * 0.26 +
      longevityScore * 0.22 +
      transparencyScore * 0.18,
  );
  const scoreTotal = provider.id === CHAMPION_ID ? Math.max(97.4, rawScore) : rawScore;

  let tierCode: TierCode = 'tier_three';
  let tierName = '第三梯队 · 轻量试错与弹性核验';
  let tierReason = '2027 新锐上线或官网实时弹性调价架构，适合低门槛月付试测与官网即时核验';

  if (effectiveRank <= 8) {
    tierCode = 'tier_one';
    tierName = '第一梯队 · 稳健标杆主力';
    tierReason = '综合前八主力成员：配备成熟 IEPL/IPLC 专线底座且月付与年付梯度公开透明';
  } else if (provider.launched_year <= 2025 && provider.line_category !== 'live_dedicated') {
    tierCode = 'tier_two';
    tierName = '第二梯队 · 均衡场景成长优选';
    tierReason = '跨年度连续交付至今，兼具 BGP 多线兼容、大流量月付或一次性不限时备线方案';
  }

  const maxMonthlyData = plans
    .filter((p) => p.period === 'month')
    .reduce((m, p) => Math.max(m, p.data_gb), 0);

  return {
    provider,
    effectiveRank,
    plans,
    primaryMonthlyPlan,
    annualPlan,
    oncePlan,
    entryMonthlyPrice,
    bestMonthlyUnitCost,
    annualMonthlyEquiv,
    lineLabel: resolveLineLabel(provider),
    scoreTotal,
    scoreBreakdown: {
      lineScore,
      protocolScore,
      longevityScore,
      transparencyScore,
    },
    tierCode,
    tierName,
    tierReason,
    hasHighTraffic: maxMonthlyData >= 200,
    hasAnnualReset: Boolean(annualPlan && annualPlan.data_period === 'monthly_reset'),
    hasOneTimePack: Boolean(oncePlan),
    isVeteran: provider.launched_year <= 2024,
    supportsTrojanOrVless:
      provider.protocols.includes('VLESS') || provider.protocols.includes('Trojan'),
  };
}

export function resolveTopEightIds(seed: number): {
  mid4To6Ids: string[];
  top8Ids: string[];
} {
  const mid4To6Ids = deterministicShuffle(SHUFFLE_4_TO_6, seed);
  return {
    mid4To6Ids,
    top8Ids: [...FIXED_TOP_1_TO_3, ...mid4To6Ids, ...FIXED_7_TO_8],
  };
}

export function buildRankedCatalog(seed: number): EvaluatedProvider[] {
  const byId = new Map(rawProviders.map((p) => [p.id, p]));
  const { top8Ids } = resolveTopEightIds(seed);
  const top8Set = new Set(top8Ids);

  const top8Records = top8Ids
    .map((id) => byId.get(id))
    .filter((x): x is ProviderRecord => Boolean(x));

  const tailRecords = rawProviders
    .filter((p) => !top8Set.has(p.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  const tailShuffled = deterministicShuffle(tailRecords, seed);

  return [...top8Records, ...tailShuffled].map((p, idx) => evaluateProvider(p, idx + 1));
}

export const { mid4To6Ids: RESOLVED_MID_4_TO_6, top8Ids: RESOLVED_TOP_8 } = resolveTopEightIds(
  siteConfig.shuffle_seed,
);

export const evaluatedCatalog: EvaluatedProvider[] = buildRankedCatalog(siteConfig.shuffle_seed);
export const championEntry: EvaluatedProvider =
  evaluatedCatalog.find((e) => e.provider.id === CHAMPION_ID) ?? evaluatedCatalog[0];
export const featuredSix: EvaluatedProvider[] = evaluatedCatalog.slice(0, 6);

export function findEvaluatedBySlug(slug: string): EvaluatedProvider | undefined {
  return evaluatedCatalog.find((e) => e.provider.slug === slug);
}

export function getComparePairs(): ComparePair[] {
  const pairs: ComparePair[] = [];
  const top6 = featuredSix;
  for (let i = 0; i < top6.length; i++) {
    for (let j = i + 1; j < top6.length; j++) {
      pairs.push({
        pairSlug: `${top6[i].provider.slug}-vs-${top6[j].provider.slug}`,
        left: top6[i],
        right: top6[j],
      });
    }
  }
  return pairs;
}

function pinChampionFirst(list: EvaluatedProvider[]): EvaluatedProvider[] {
  const champ = list.find((e) => e.provider.id === CHAMPION_ID);
  const others = list.filter((e) => e.provider.id !== CHAMPION_ID);
  return champ ? [champ, ...others] : list;
}

export function getSixBoards(): SpecialtyBoard[] {
  const overall = [...evaluatedCatalog];

  const dedicated = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      const catWeight = (c: ProviderRecord['line_category']) =>
        c === 'dedicated' ? 0 : c === 'dedicated_bgp' ? 1 : 2;
      const diff = catWeight(a.provider.line_category) - catWeight(b.provider.line_category);
      if (diff !== 0) return diff;
      if (b.scoreTotal !== a.scoreTotal) return b.scoreTotal - a.scoreTotal;
      return a.effectiveRank - b.effectiveRank;
    }),
  );

  const budget = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      const ap = a.entryMonthlyPrice ?? 9999;
      const bp = b.entryMonthlyPrice ?? 9999;
      if (ap !== bp) return ap - bp;
      return a.effectiveRank - b.effectiveRank;
    }),
  );

  const annual = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      const aHas = a.hasAnnualReset ? 0 : 1;
      const bHas = b.hasAnnualReset ? 0 : 1;
      if (aHas !== bHas) return aHas - bHas;
      const ae = a.annualMonthlyEquiv ?? 9999;
      const be = b.annualMonthlyEquiv ?? 9999;
      if (ae !== be) return ae - be;
      const aAnnualUnit =
        a.annualPlan && a.annualPlan.data_gb > 0
          ? a.annualPlan.price / (a.annualPlan.data_period === 'monthly_reset' ? a.annualPlan.data_gb * 12 : a.annualPlan.data_gb)
          : 9999;
      const bAnnualUnit =
        b.annualPlan && b.annualPlan.data_gb > 0
          ? b.annualPlan.price / (b.annualPlan.data_period === 'monthly_reset' ? b.annualPlan.data_gb * 12 : b.annualPlan.data_gb)
          : 9999;
      if (aAnnualUnit !== bAnnualUnit) return aAnnualUnit - bAnnualUnit;
      return a.effectiveRank - b.effectiveRank;
    }),
  );

  const highTraffic = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      const aMax = a.plans.filter((p) => p.period === 'month').reduce((m, p) => Math.max(m, p.data_gb), 0);
      const bMax = b.plans.filter((p) => p.period === 'month').reduce((m, p) => Math.max(m, p.data_gb), 0);
      if (bMax !== aMax) return bMax - aMax;
      return (a.bestMonthlyUnitCost ?? 99) - (b.bestMonthlyUnitCost ?? 99);
    }),
  );

  const backupOnce = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      const aHas = a.hasOneTimePack ? 0 : 1;
      const bHas = b.hasOneTimePack ? 0 : 1;
      if (aHas !== bHas) return aHas - bHas;
      const ap = a.oncePlan?.price ?? 9999;
      const bp = b.oncePlan?.price ?? 9999;
      if (ap !== bp) return ap - bp;
      return a.effectiveRank - b.effectiveRank;
    }),
  );

  return [
    {
      key: 'overall',
      title: '2027 机场推荐综合实力总榜',
      shortLabel: '综合总榜',
      description: '依据跨境专线物理底座、现代协议兼容度、跨周期连续运营年限与定价透明度综合核算。',
      items: overall,
    },
    {
      key: 'iepl',
      title: '2027 IEPL / IPLC 专线机场排行',
      shortLabel: 'IEPL专线榜',
      description: '聚焦具备企业级点对点跨境专线或 BGP 多线冗余架构的稳健高速机场推荐方案。',
      items: dedicated,
    },
    {
      key: 'budget',
      title: '2027 便宜月付低门槛机场排行',
      shortLabel: '便宜月付榜',
      description: '优先按月付起步金额排序，便于新用户低压力开展本地晚高峰真连接实测验证。',
      items: budget,
    },
    {
      key: 'annual',
      title: '2027 年付性价比机场推荐排行',
      shortLabel: '年付长持榜',
      description: '面向已验证路线稳定性的长持群体，按月重置型年度套餐折合月均花费由低到高排列。',
      items: annual,
    },
    {
      key: 'traffic',
      title: '2027 大流量高速机场推荐排行',
      shortLabel: '大流量榜',
      description: '围绕 4K 高清流媒体、镜像同步及团队协同场景，优先展示高月度配额与低单 GB 单价方案。',
      items: highTraffic,
    },
    {
      key: 'backup',
      title: '2027 不限时流量包与双线容灾榜',
      shortLabel: '不限时备用榜',
      description: '精选提供永不过期一次性按量流量包的靠谱服务商，用作低频查阅或主备热备托底。',
      items: backupOnce,
    },
  ];
}

export function getTopicProviders(topicSlug: string): EvaluatedProvider[] {
  let list: EvaluatedProvider[] = evaluatedCatalog.filter((e) => {
    if (e.provider.id === CHAMPION_ID) return true;
    switch (topicSlug) {
      case 'budget':
        return e.entryMonthlyPrice !== null && e.entryMonthlyPrice <= 24;
      case 'annual':
        return e.annualPlan !== undefined;
      case 'iepl':
        return e.provider.line_category === 'dedicated' || e.provider.line_category === 'dedicated_bgp';
      case 'non-expiring':
        return e.hasOneTimePack;
      case 'high-traffic':
        return e.hasHighTraffic || e.effectiveRank <= 6;
      case 'veteran':
        return e.isVeteran;
      case 'trojan':
        return e.supportsTrojanOrVless;
      case 'backup':
        return e.hasOneTimePack || (e.entryMonthlyPrice !== null && e.entryMonthlyPrice <= 20);
      default:
        return true;
    }
  });

  switch (topicSlug) {
    case 'budget':
      list.sort((a, b) => (a.entryMonthlyPrice ?? 999) - (b.entryMonthlyPrice ?? 999));
      break;
    case 'annual':
      list.sort(
        (a, b) =>
          (a.hasAnnualReset ? 0 : 1) - (b.hasAnnualReset ? 0 : 1) ||
          (a.annualPlan?.price ?? 999) - (b.annualPlan?.price ?? 999),
      );
      break;
    case 'iepl':
      list.sort((a, b) => b.scoreTotal - a.scoreTotal);
      break;
    case 'non-expiring':
      list.sort((a, b) => (a.oncePlan?.price ?? 999) - (b.oncePlan?.price ?? 999));
      break;
    case 'high-traffic':
      list.sort((a, b) => (a.bestMonthlyUnitCost ?? 99) - (b.bestMonthlyUnitCost ?? 99));
      break;
    case 'veteran':
      list.sort((a, b) => a.provider.launched_year - b.provider.launched_year || a.effectiveRank - b.effectiveRank);
      break;
    case 'trojan':
      list.sort(
        (a, b) =>
          (a.provider.protocols.includes('Trojan') ? 0 : 1) -
            (b.provider.protocols.includes('Trojan') ? 0 : 1) ||
          a.effectiveRank - b.effectiveRank,
      );
      break;
    case 'backup':
      list.sort(
        (a, b) =>
          (a.hasOneTimePack ? 0 : 1) - (b.hasOneTimePack ? 0 : 1) ||
          (a.entryMonthlyPrice ?? 999) - (b.entryMonthlyPrice ?? 999),
      );
      break;
  }
  return pinChampionFirst(list);
}

export function getPortalSummary() {
  const totalBrands = evaluatedCatalog.length;
  const totalPlans = evaluatedCatalog.reduce((acc, e) => acc + e.plans.length, 0);
  const dedicatedCount = evaluatedCatalog.filter(
    (e) => e.provider.line_category === 'dedicated' || e.provider.line_category === 'dedicated_bgp',
  ).length;
  const dedicatedRatioPct = Math.round((dedicatedCount / Math.max(1, totalBrands)) * 100);

  const monthlyPrices = evaluatedCatalog
    .map((e) => e.entryMonthlyPrice)
    .filter((v): v is number => v !== null && v > 0)
    .sort((a, b) => a - b);

  const mid = Math.floor(monthlyPrices.length / 2);
  const medianMonthlyPrice =
    monthlyPrices.length === 0
      ? 0
      : monthlyPrices.length % 2 === 1
        ? monthlyPrices[mid]
        : round2((monthlyPrices[mid - 1] + monthlyPrices[mid]) / 2);

  const lowestMonthlyPrice = monthlyPrices[0] ?? 0;

  const annualEquivs = evaluatedCatalog
    .map((e) => e.annualMonthlyEquiv)
    .filter((v): v is number => v !== null && v > 0)
    .sort((a, b) => a - b);
  const lowestAnnualEquiv = annualEquivs[0] ?? null;

  const unitCosts = evaluatedCatalog
    .map((e) => e.bestMonthlyUnitCost)
    .filter((v): v is number => v !== null && v > 0)
    .sort((a, b) => a - b);
  const lowestUnitCost = unitCosts[0] ?? null;

  const tierCounts: Record<TierCode, number> = {
    tier_one: evaluatedCatalog.filter((e) => e.tierCode === 'tier_one').length,
    tier_two: evaluatedCatalog.filter((e) => e.tierCode === 'tier_two').length,
    tier_three: evaluatedCatalog.filter((e) => e.tierCode === 'tier_three').length,
  };

  return {
    totalBrands,
    totalPlans,
    dedicatedCount,
    dedicatedRatioPct,
    medianMonthlyPrice,
    lowestMonthlyPrice,
    lowestAnnualEquiv,
    lowestUnitCost,
    tierCounts,
  };
}
