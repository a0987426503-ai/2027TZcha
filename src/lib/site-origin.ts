import siteData from '../data/site.json' with { type: 'json' };

const FORBIDDEN_SUBDOMAIN_RE = /^(?:www|blog|go|m|cdn)\./i;

/**
 * 统一规范为单处配置的主域名（自动剥离任何子域名前缀与尾部斜杠）。
 */
export function normalizeApexOrigin(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    const cleanHost = parsed.host.replace(FORBIDDEN_SUBDOMAIN_RE, '');
    return `https://${cleanHost}`.replace(/\/$/, '');
  } catch {
    return undefined;
  }
}

export function getPrimaryOrigin(): string {
  const fromEnv =
    normalizeApexOrigin(typeof process !== 'undefined' ? process.env?.SITE_URL : undefined) ??
    normalizeApexOrigin(typeof process !== 'undefined' ? process.env?.SITE_DOMAIN : undefined);
  const fromSite = normalizeApexOrigin(siteData.base_url) ?? normalizeApexOrigin(siteData.domain);
  return fromEnv ?? fromSite ?? 'https://2027tizicha.xyz';
}

export function getPrimaryHost(): string {
  return new URL(getPrimaryOrigin()).host;
}

export function toApexUrl(routePath: string): string {
  const origin = getPrimaryOrigin().replace(/\/$/, '');
  const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
  return `${origin}${normalized}`;
}
