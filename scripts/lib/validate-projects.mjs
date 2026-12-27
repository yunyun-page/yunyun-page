// 레지스트리 대조 등 CLI 전용 검증. 페이로드 스키마 검증은 shared/projects-schema.mjs에 위임한다.

import {
  ALLOWED_PROJECT_STATUSES,
  isLocalizedPair,
  validateProjectFields,
  validateProjectsPayload,
} from '../../shared/projects-schema.mjs';
import { normalizeLocalizedName } from './projects-sync.mjs';

function parseUrl(v) {
  try {
    return new URL(v);
  } catch {
    return null;
  }
}

export function validateProjectsData({ registry, generated, requireLive = false }) {
  const errors = [];

  if (!registry || typeof registry !== 'object') {
    errors.push('registry: 객체가 아닙니다.');
    return errors;
  }
  for (const pattern of registry.excludePatterns ?? []) {
    try {
      new RegExp(pattern, 'i');
    } catch {
      errors.push(`registry.excludePatterns의 정규식이 올바르지 않습니다: ${pattern}`);
    }
  }

  const hubRootDomain = parseUrl(generated?.hub?.url)?.hostname?.toLowerCase() || 'yunyun.page';
  const seenSourceIds = new Set();
  for (const [key, override] of Object.entries(registry.overrides ?? {})) {
    if (override && typeof override === 'object') {
      if (override.id !== undefined && override.id !== key) {
        errors.push(`registry.overrides.${key}.id(${override.id})가 키와 다릅니다.`);
      }
      if (override.status !== undefined && !ALLOWED_PROJECT_STATUSES.has(override.status)) {
        errors.push(`registry.overrides.${key}.status가 허용값이 아닙니다: ${String(override.status)}`);
      }
      if (override.name !== undefined && !isLocalizedPair(override.name)) {
        errors.push(`registry.overrides.${key}.name이 {ko,en} 중 하나 이상 비어 있지 않은 문자열 쌍이 아닙니다.`);
      }
      if (override.shortName !== undefined && !isLocalizedPair(override.shortName)) {
        errors.push(`registry.overrides.${key}.shortName이 {ko,en} 중 하나 이상 비어 있지 않은 문자열 쌍이 아닙니다.`);
      }
      const url = override.url ? parseUrl(override.url) : null;
      if (url && override.hostname === undefined && url.hostname !== hubRootDomain && !url.hostname.endsWith(`.${hubRootDomain}`)) {
        errors.push(`registry.overrides.${key}.url 호스트가 ${hubRootDomain} 하위가 아닙니다: ${url.hostname}`);
      }
    }
    seenSourceIds.add(key);
  }

  for (const manual of registry.manualProjects ?? []) {
    const normalized = manual && typeof manual === 'object'
      ? {
          ...manual,
          name: normalizeLocalizedName(manual.name, manual.id || ''),
          hostname: manual.hostname || parseUrl(manual.url)?.hostname,
        }
      : manual;
    validateProjectFields(normalized, `registry.manualProjects(${manual?.id ?? '?'})`, errors, hubRootDomain);
    if (manual?.id && seenSourceIds.has(manual.id)) {
      errors.push(`registry.manualProjects(${manual.id}): overrides와 id가 중복되어 동기화 시 누락됩니다.`);
    }
    if (manual?.id) seenSourceIds.add(manual.id);
  }

  if (!generated || typeof generated !== 'object') {
    errors.push('generated: 객체가 아닙니다.');
  } else {
    for (const error of validateProjectsPayload(generated, { allowEmpty: !requireLive })) {
      errors.push(error.replace(/^payload/, 'generated'));
    }
    if (requireLive && generated.source !== 'cloudflare-dns') {
      errors.push(`generated.source가 cloudflare-dns가 아닙니다: ${String(generated.source)}`);
    }
  }

  return errors;
}
