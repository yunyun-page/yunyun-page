// 프로젝트 동기화 코어.
// scripts/sync-projects.mjs(CLI)가 사용하며 구현을 단일화한다.
import { isIP } from 'node:net';

import { isAllowedIconHostname } from '../../shared/projects-schema.mjs';

const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 65536;
const MAX_CONTENT_LENGTH_BYTES = 5 * 1024 * 1024;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const DEFAULT_ROOT_DOMAIN = 'yunyun.page';

export function decodeHtmlEntities(input) {
  return String(input)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeCodePoint(parseInt(dec, 10)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .trim();
}

// 외부 서브도메인의 title/description은 SSR JSON 스크립트(<script type=application/json>)에
// 포함되므로, HTML 마크업/스크립트 종결에 쓰이는 문자(<, >)를 제거한다.
export function sanitizeExternalText(input) {
  return String(input ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeCodePoint(code) {
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}

export function normalizeSiteTitle(rawTitle) {
  const trimmed = sanitizeExternalText(rawTitle);
  if (!trimmed) return undefined;
  const primary = trimmed.split(/\s*(?:\||—|–|\s-\s)\s*/)[0]?.trim();
  return primary || trimmed;
}

function trimText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * name 스키마 정규화({ko,en} 단일 원본):
 * - ko: ko.trim() || en.trim() || fallback
 * - en: en.trim() || ko.trim() || fallback
 * 단일 문자열(스크래핑 제목)은 양쪽에 동일하게 둔다.
 */
export function normalizeLocalizedName(value, fallback = '') {
  const fallbackText = trimText(fallback);
  if (typeof value === 'string') {
    const text = value.trim() || fallbackText;
    return { ko: text, en: text };
  }
  const koRaw = trimText(value?.ko);
  const enRaw = trimText(value?.en);
  const resolved = koRaw || enRaw || fallbackText;
  return { ko: koRaw || resolved, en: enRaw || resolved };
}

/**
 * shortName 스키마 정규화: ko/en 중 하나라도 있으면 반대쪽을 채우고,
 * 양쪽 모두 비어 있으면 undefined(생략)해 다운스트림 deriveShortName으로 도출하게 한다.
 */
export function normalizeLocalizedShortName(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') {
    const text = value.trim();
    return text ? { ko: text, en: text } : undefined;
  }
  if (typeof value !== 'object') return undefined;
  const koRaw = trimText(value.ko);
  const enRaw = trimText(value.en);
  if (!koRaw && !enRaw) return undefined;
  return { ko: koRaw || enRaw, en: enRaw || koRaw };
}

function getAttribute(tag, name) {
  const doubleQuoted = new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag);
  if (doubleQuoted) return doubleQuoted[1];
  const singleQuoted = new RegExp(`${name}\\s*=\\s*'([^']*)'`, 'i').exec(tag);
  return singleQuoted ? singleQuoted[1] : undefined;
}

function parseHostname(urlString) {
  if (typeof urlString !== 'string' || !urlString.trim()) return undefined;
  try {
    return new URL(urlString).hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

/**
 * 후보 아이콘 URL이 안전한 HTTPS URL이고 허용된 호스트(대상 서브도메인 또는 루트 도메인)에
 * 속하는지 검증한다. 인증 정보(username/password)가 포함된 URL은 거부한다.
 */
export function validateIconUrl(
  candidate,
  { baseUrl, expectedHostname, rootDomain = DEFAULT_ROOT_DOMAIN } = {}
) {
  if (typeof candidate !== 'string' || !candidate.trim()) return undefined;
  let parsed;
  try {
    parsed = baseUrl ? new URL(candidate, baseUrl) : new URL(candidate);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:') return undefined;
  if (parsed.username || parsed.password) return undefined;
  const resolvedExpectedHost = expectedHostname ?? parseHostname(baseUrl);
  if (!isAllowedIconHostname(parsed.hostname, resolvedExpectedHost, rootDomain)) {
    return undefined;
  }
  return parsed.href;
}

export function extractMetaFromHtml(html, baseUrl, options = {}) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? normalizeSiteTitle(decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ')))
    : undefined;

  let description;
  // content/href 속성값 안에 '>'가 있어도 태그가 잘리지 않도록 따옴표 내부를 하나의 토큰으로 매칭한다.
  const metaTags = html.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) ?? [];
  for (const tag of metaTags) {
    const name = getAttribute(tag, 'name');
    if (name && name.toLowerCase() === 'description') {
      const content = getAttribute(tag, 'content');
      if (content) description = sanitizeExternalText(decodeHtmlEntities(content.replace(/\s+/g, ' ')));
      break;
    }
  }

  let icon;
  const expectedHostname = parseHostname(baseUrl);
  const rootDomain = options.rootDomain ?? DEFAULT_ROOT_DOMAIN;
  const linkTags = html.match(/<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) ?? [];
  for (const tag of linkTags) {
    const rel = getAttribute(tag, 'rel');
    if (!rel || !/icon/i.test(rel)) continue;
    const href = getAttribute(tag, 'href');
    if (!href) continue;
    const validated = validateIconUrl(href, {
      baseUrl,
      expectedHostname,
      rootDomain,
    });
    if (!validated) continue;
    icon = validated;
    break;
  }

  return { title, description, icon };
}

function isIpLiteral(hostname) {
  const normalized = hostname.startsWith('[') && hostname.endsWith(']')
    ? hostname.slice(1, -1)
    : hostname;
  return isIP(normalized) !== 0;
}

function isAllowedSubdomainUrl(parsedUrl, expectedHostname) {
  return (
    parsedUrl.protocol === 'https:' &&
    parsedUrl.hostname.toLowerCase() === expectedHostname &&
    parsedUrl.port === '' &&
    parsedUrl.username === '' &&
    parsedUrl.password === '' &&
    !isIpLiteral(parsedUrl.hostname)
  );
}

async function cancelResponseBody(res) {
  try {
    await res?.body?.cancel?.();
  } catch {
    // 이미 닫혔거나 오류 상태인 스트림의 취소 실패는 무시한다.
  }
}

async function readBodyWithByteLimit(body, maxBytes) {
  if (!body || typeof body.getReader !== 'function') return null;
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let html = '';
  let bytesRead = 0;
  try {
    while (bytesRead < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      const remaining = maxBytes - bytesRead;
      const chunk = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      bytesRead += chunk.byteLength;
      html += decoder.decode(chunk, { stream: true });
      if (bytesRead >= maxBytes) break;
    }
    html += decoder.decode();
    return html;
  } finally {
    try {
      await reader.cancel();
    } catch {
      // 이미 종료된 리더의 cancel 오류는 무시한다.
    }
    try {
      reader.releaseLock();
    } catch {
      // 락 해제 오류는 무시한다.
    }
  }
}

export async function fetchLiveSubdomainMeta(hostname, fetchImpl = fetch, options = {}) {
  let initialUrl;
  try {
    initialUrl = new URL(`https://${hostname}/`);
  } catch {
    return {};
  }
  const expectedHostname = initialUrl.hostname.toLowerCase();
  if (
    !expectedHostname ||
    initialUrl.pathname !== '/' ||
    initialUrl.search !== '' ||
    initialUrl.hash !== '' ||
    !isAllowedSubdomainUrl(initialUrl, expectedHostname)
  ) {
    return {};
  }

  let currentUrl = initialUrl.href;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'YunYun-Hub-Sync/1.0 (+https://yunyun.page)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });

      if (REDIRECT_STATUSES.has(res.status)) {
        await cancelResponseBody(res);
        if (hop === MAX_REDIRECTS) return {};
        const location = res.headers?.get?.('location');
        if (!location) return {};
        let nextUrl;
        try {
          nextUrl = new URL(location, currentUrl);
        } catch {
          return {};
        }
        if (!isAllowedSubdomainUrl(nextUrl, expectedHostname)) {
          return {};
        }
        currentUrl = nextUrl.href;
        continue;
      }

      if (!res.ok) {
        await cancelResponseBody(res);
        return {};
      }
      const contentType = res.headers?.get?.('content-type') || '';
      if (!contentType.includes('text/html')) {
        await cancelResponseBody(res);
        return {};
      }
      const contentLengthHeader = res.headers?.get?.('content-length');
      if (contentLengthHeader !== null && contentLengthHeader !== undefined && contentLengthHeader !== '') {
        const contentLength = Number(contentLengthHeader);
        if (Number.isFinite(contentLength) && contentLength > MAX_CONTENT_LENGTH_BYTES) {
          await cancelResponseBody(res);
          return {};
        }
      }

      const html = await readBodyWithByteLimit(res.body, MAX_HTML_BYTES);
      if (html === null) return {};
      return extractMetaFromHtml(html, currentUrl, options);
    }
    return {};
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cloudflare DNS 레코드 목록과 레지스트리 설정을 병합하여 중앙 projects.json 페이로드를 생성합니다.
 * options.metaFetcher를 주입하면 테스트에서 네트워크 없이 liveMeta를 시뮬레이션할 수 있습니다.
 */
const LIVE_META_CONCURRENCY = 8;

async function mapWithConcurrency(items, limit, mapper) {
  const results = new Array(items.length);
  let cursor = 0;
  const workerCount = Math.min(limit, items.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await mapper(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function resolveUpdatedAt(options, projects, rootDomain) {
  const prev = options.previousPayload;
  if (
    prev &&
    prev.schemaVersion === 1 &&
    prev.hub?.url === `https://${rootDomain}` &&
    typeof prev.updatedAt === 'string' &&
    !Number.isNaN(Date.parse(prev.updatedAt)) &&
    JSON.stringify(prev.projects) === JSON.stringify(projects)
  ) {
    return prev.updatedAt;
  }
  return (options.now ? options.now() : new Date()).toISOString();
}

export async function buildProjectsPayload(options) {
  const rootDomain = (options.rootDomain ?? 'yunyun.page').toLowerCase();
  const excludeHostnames = new Set(
    (options.registry.excludeHostnames ?? []).map((h) => h.toLowerCase())
  );
  const excludeRegexes = (options.registry.excludePatterns ?? []).map((p) => new RegExp(p, 'i'));
  const overrides = options.registry.overrides ?? {};
  const fetchMeta =
    options.metaFetcher ??
    (options.fetchLiveMeta ? (h) => fetchLiveSubdomainMeta(h, fetch, { rootDomain }) : null);

  const discoveredSubdomains = new Map();
  const allowedTypes = new Set(['A', 'AAAA', 'CNAME']);

  for (const record of options.dnsRecords) {
    const type = (record.type ?? '').toUpperCase();
    if (!allowedTypes.has(type)) continue;

    const hostname = (record.name ?? '').trim().toLowerCase().replace(/\.$/, '');
    const content = (record.content ?? '').trim().toLowerCase();

    if (!hostname || hostname === rootDomain) continue;
    if (!hostname.endsWith(`.${rootDomain}`)) continue;
    if (content.endsWith('.r2.dev') || content.includes('.r2.cloudflarestorage.com')) continue;
    if (excludeHostnames.has(hostname)) continue;

    const label = hostname.slice(0, -(rootDomain.length + 1));
    if (!label || label.includes('.')) continue;
    if (excludeRegexes.some((rx) => rx.test(label))) continue;

    if (!discoveredSubdomains.has(label)) {
      discoveredSubdomains.set(label, hostname);
    }
  }

  const projects = [];
  const seenIds = new Set();

  // 발견된 서브도메인 메타를 동시성 상한(LIVE_META_CONCURRENCY) 내에서 병렬 조회한다.
  const discoveredEntries = [...discoveredSubdomains.entries()];
  const liveMetas = await mapWithConcurrency(
    discoveredEntries,
    LIVE_META_CONCURRENCY,
    async ([, hostname]) => (await fetchMeta?.(hostname)) ?? {}
  );

  discoveredEntries.forEach(([id, hostname], index) => {
    const override = overrides[id];
    const liveMeta = liveMetas[index] ?? {};
    const safeLiveIcon = validateIconUrl(liveMeta.icon, {
      expectedHostname: hostname,
      rootDomain,
    });
    if (override) {
      const shortName = normalizeLocalizedShortName(override.shortName);
      projects.push({
        id,
        name: normalizeLocalizedName(override.name, id),
        description: override.description ?? `${hostname} 웹 서비스`,
        url: override.url ?? `https://${hostname}`,
        hostname,
        category: override.category ?? '웹 서비스',
        platforms: override.platforms && override.platforms.length > 0 ? override.platforms : ['Web'],
        status: override.status ?? 'live',
        icon: safeLiveIcon || override.icon || `https://${hostname}/favicon.ico`,
        order: typeof override.order === 'number' ? override.order : 50,
        ...(override.categoryEn ? { categoryEn: override.categoryEn } : {}),
        ...(override.descriptionEn ? { descriptionEn: override.descriptionEn } : {}),
        ...(Array.isArray(override.tags) ? { tags: override.tags } : {}),
        ...(shortName ? { shortName } : {}),
      });
      seenIds.add(id);
      return;
    }

    projects.push({
      id,
      name: normalizeLocalizedName(sanitizeExternalText(liveMeta.title), id),
      description:
        sanitizeExternalText(liveMeta.description) || `${hostname}에서 운영 중인 윤윤 웹 서비스`,
      url: `https://${hostname}`,
      hostname,
      category: '웹 서비스',
      platforms: ['Web'],
      status: 'live',
      icon: safeLiveIcon || `https://${hostname}/favicon.ico`,
      order: 99,
    });
    seenIds.add(id);
  });

  for (const manual of options.registry.manualProjects ?? []) {
    if (!manual?.id || seenIds.has(manual.id)) continue;
    const shortName = normalizeLocalizedShortName(manual.shortName);
    const { name: _manualName, shortName: _manualShortName, ...manualRest } = manual;
    projects.push({
      ...manualRest,
      name: normalizeLocalizedName(manual.name, manual.id),
      ...(shortName ? { shortName } : {}),
      hostname:
        manual.hostname ??
        (() => {
          try {
            return new URL(manual.url).hostname;
          } catch {
            return undefined;
          }
        })(),
    });
    seenIds.add(manual.id);
  }

  const sortNameOf = (p) => (typeof p.name === 'string' ? p.name : p.name?.ko || p.name?.en || p.id || '');
  projects.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return sortNameOf(a).localeCompare(sortNameOf(b), 'ko-KR');
  });

  return {
    schemaVersion: 1,
    hub: {
      name: '윤윤',
      url: `https://${rootDomain}`,
    },
    updatedAt: resolveUpdatedAt(options, projects, rootDomain),
    source: options.source ?? 'cloudflare-dns',
    projects,
  };
}

/**
 * Cloudflare DNS API를 페이지네이션으로 순회해 전체 레코드를 수집한다.
 * 기존 per_page=100 단일 조회로는 레코드가 100개를 넘으면 누락이 발생했다.
 */
export async function fetchAllDnsRecords({
  token,
  zoneId,
  fetchImpl = fetch,
  perPage = 100,
  maxPages = 20,
}) {
  const records = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await fetchImpl(
      `https://api.cloudflare.com/client/v4/zones/${zoneId}/dns_records?per_page=${perPage}&page=${page}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );
    if (!res.ok) {
      throw new Error(`Cloudflare DNS API returned HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!data.success || !Array.isArray(data.result)) {
      throw new Error(`Cloudflare DNS API error: ${JSON.stringify(data.errors ?? [])}`);
    }
    records.push(...data.result);
    const totalPages = data.result_info?.total_pages;
    if (typeof totalPages === 'number' ? page >= totalPages : data.result.length < perPage) {
      break;
    }
  }
  return records;
}
