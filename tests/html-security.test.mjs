import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractMetaFromHtml,
  sanitizeExternalText,
} from '../scripts/lib/projects-sync.mjs';
import { validateProjectsPayload } from '../shared/projects-schema.mjs';

function payloadWith(overrides = {}) {
  return {
    schemaVersion: 1,
    hub: { name: '윤윤', url: 'https://yunyun.page' },
    updatedAt: '2026-01-01T00:00:00.000Z',
    source: 'cloudflare-dns',
    projects: [
      {
        id: 'svc',
        name: { ko: '서비스', en: 'Service' },
        description: '설명',
        url: 'https://svc.yunyun.page',
        hostname: 'svc.yunyun.page',
        category: '웹',
        platforms: ['Web'],
        status: 'live',
        icon: 'https://svc.yunyun.page/favicon.ico',
        order: 1,
        ...overrides,
      },
    ],
  };
}

describe('HTML 위험 문자열 방어', () => {
  test('sanitizeExternalText는 <, >를 제거한다', () => {
    assert.equal(sanitizeExternalText('</script><script>alert(1)</script>'), '/scriptscriptalert(1)/script');
    assert.equal(sanitizeExternalText('  정상  제목  '), '정상 제목');
  });

  test('extractMetaFromHtml은 위험 태그를 제거한 메타데이터를 반환한다', () => {
    const meta = extractMetaFromHtml(
      `<html><head><title>서비스 </script><script>alert(1)</script></title>
      <meta name="description" content="소개 <b>굵게</b> &amp; 환영"></head></html>`,
      'https://svc.yunyun.page/'
    );
    assert.equal(meta.title.includes('<'), false);
    assert.equal(meta.title.includes('>'), false);
    assert.equal(meta.description.includes('<'), false);
    assert.equal(meta.description.includes('>'), false);
  });

  test('스키마는 name/description/category/tags/shortName의 <, >를 거부한다', () => {
    const nameErrors = validateProjectsPayload(payloadWith({ name: { ko: '서비스</script>', en: 'Service' } }));
    assert.ok(nameErrors.some((e) => e.includes('name') && e.includes('HTML')));

    const descErrors = validateProjectsPayload(payloadWith({ description: '<img src=x>' }));
    assert.ok(descErrors.some((e) => e.includes('description') && e.includes('HTML')));

    const catErrors = validateProjectsPayload(payloadWith({ category: '<b>웹</b>' }));
    assert.ok(catErrors.some((e) => e.includes('category') && e.includes('HTML')));

    const tagErrors = validateProjectsPayload(payloadWith({ tags: ['<em>ai</em>'] }));
    assert.ok(tagErrors.some((e) => e.includes('tags') && e.includes('HTML')));

    const shortErrors = validateProjectsPayload(payloadWith({ shortName: { ko: '<u>짧은이름</u>', en: 'S' } }));
    assert.ok(shortErrors.some((e) => e.includes('shortName') && e.includes('HTML')));
  });
});

describe('외부 URL 및 리다이렉트 안전 검증', () => {
  test('extractMetaFromHtml은 위험한 스킴과 외부/비동일 호스트 아이콘 URL을 거부한다', () => {
    const rejectedHrefs = [
      'http://svc.yunyun.page/favicon.ico',
      'data:image/svg+xml,<svg></svg>',
      'javascript:alert(1)',
      'https://evil.example/icon.png',
      '//evil.example/icon.png',
      'https://user:pass@svc.yunyun.page/icon.png',
    ];
    for (const href of rejectedHrefs) {
      const html = `<link rel="icon" href="${href}">`;
      const meta = extractMetaFromHtml(html, 'https://svc.yunyun.page/');
      assert.equal(meta.icon, undefined, `거부해야 할 아이콘 URL: ${href}`);
    }
  });

  test('baseUrl이 HTTPS가 아니면 상대 아이콘 해석을 거부한다', () => {
    const meta = extractMetaFromHtml('<link rel="icon" href="/favicon.svg">', 'http://svc.yunyun.page/');
    assert.equal(meta.icon, undefined);
  });

  test('data: 및 외부 아이콘은 건너뛰고 뒤의 동일 호스트 HTTPS 아이콘을 선택한다', () => {
    const html = `
      <link rel="icon" href="data:image/png;base64,AAAA">
      <link rel="icon" href="https://evil.example/favicon.ico">
      <link rel="icon" href="/valid-icon.svg">
    `;
    const meta = extractMetaFromHtml(html, 'https://svc.yunyun.page/');
    assert.equal(meta.icon, 'https://svc.yunyun.page/valid-icon.svg');
  });

});