import brandsJson from '../data/brands.json' with { type: 'json' };
import clientsJson from '../data/clients.json' with { type: 'json' };
import issuesJson from '../data/issues.json' with { type: 'json' };
import plansJson from '../data/plans.json' with { type: 'json' };
import postsJson from '../data/posts.json' with { type: 'json' };
import siteJson from '../data/site.json' with { type: 'json' };
import topicsJson from '../data/topics.json' with { type: 'json' };
import tutorialsJson from '../data/tutorials.json' with { type: 'json' };
import type {
  PlanRecord,
  ProviderRecord,
  ScenarioTopic,
  TechnicalArticle,
} from '../types/lookup.ts';

export const siteConfig = siteJson;
export const rawProviders: ProviderRecord[] = brandsJson as ProviderRecord[];
export const rawPlans: PlanRecord[] = plansJson as PlanRecord[];
export const rawTopics: ScenarioTopic[] = topicsJson as ScenarioTopic[];

export const deepGuides: TechnicalArticle[] = postsJson as TechnicalArticle[];
export const practiceTutorials: TechnicalArticle[] = tutorialsJson as TechnicalArticle[];
export const clientManuals: TechnicalArticle[] = clientsJson as TechnicalArticle[];
export const issueManuals: TechnicalArticle[] = issuesJson as TechnicalArticle[];

export const CHAMPION_ID = 'huanqiuti';
export const FIXED_TOP_1_TO_3 = ['huanqiuti', 'dalaoyun', 'yunjixiexian'] as const;
export const SHUFFLE_4_TO_6 = ['shenxingjiasu', 'liulianyuan', 'shandianshu'] as const;
export const FIXED_7_TO_8 = ['jilian', 'guangsuyun'] as const;

const planBuckets = new Map<string, PlanRecord[]>();
for (const plan of rawPlans) {
  const arr = planBuckets.get(plan.brand_id) ?? [];
  arr.push(plan);
  planBuckets.set(plan.brand_id, arr);
}

export function getPlansByProviderId(providerId: string): PlanRecord[] {
  return planBuckets.get(providerId) ?? [];
}

export function findTopicBySlug(slug: string): ScenarioTopic | undefined {
  return rawTopics.find((t) => t.slug === slug);
}

export type GuideEntry =
  | { kind: 'deep'; slug: string; doc: TechnicalArticle }
  | { kind: 'tutorial'; slug: string; doc: TechnicalArticle };

export const combinedGuides: GuideEntry[] = [
  ...deepGuides.map((doc) => ({ kind: 'deep' as const, slug: doc.slug, doc })),
  ...practiceTutorials.map((doc) => ({ kind: 'tutorial' as const, slug: doc.slug, doc })),
];

export function findGuideBySlug(slug: string): GuideEntry | undefined {
  return combinedGuides.find((g) => g.slug === slug);
}

export function findClientBySlug(slug: string): TechnicalArticle | undefined {
  return clientManuals.find((c) => c.slug === slug);
}

export function findIssueBySlug(slug: string): TechnicalArticle | undefined {
  return issueManuals.find((i) => i.slug === slug);
}

export const allTwentyFourArticles: { route: string; group: string; doc: TechnicalArticle }[] = [
  ...deepGuides.map((doc) => ({
    route: `/guides/${doc.slug}/`,
    group: '选型策略',
    doc,
  })),
  ...practiceTutorials.map((doc) => ({
    route: `/guides/${doc.slug}/`,
    group: '实战指南',
    doc,
  })),
  ...clientManuals.map((doc) => ({
    route: `/clients/${doc.slug}/`,
    group: '客户端教程',
    doc,
  })),
  ...issueManuals.map((doc) => ({
    route: `/issues/${doc.slug}/`,
    group: '排障手册',
    doc,
  })),
];
