import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { validateProjectsData } from '../scripts/lib/validate-projects.mjs';
import { validateProjectsPayload } from '../shared/projects-schema.mjs';

function validData() {
  const project = {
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
  };
  const generated = {
    schemaVersion: 1,
    hub: { name: '윤윤', url: 'https://yunyun.page' },
    updatedAt: '2026-01-01T00:00:00.000Z',
    source: 'cloudflare-dns',
    projects: [project],
  };
  return {
    registry: { excludeHostnames: [], excludePatterns: [], manualProjects: [], overrides: { svc: { name: { ko: '서비스', en: 'Service' } } } },
    generated,
  };
}

describe('validateProjectsData', () => {
  test('정상 데이터는 오류가 없다', () => {
    assert.deepEqual(validateProjectsData(validData()), []);
  });

  test('중복 id·잘못된 status·hostname 불일치를 검출한다', () => {
    const data = validData();
    data.generated.projects.push({ ...data.generated.projects[0], status: 'unknown', hostname: 'other.example' });
    const errors = validateProjectsData(data);
    assert.ok(errors.some((e) => e.includes('중복')));
    assert.ok(errors.some((e) => e.includes('status')));
    assert.ok(errors.some((e) => e.includes('hostname')));
  });

  test('잘못된 패턴을 검출한다', () => {
    const data = validData();
    data.registry.excludePatterns = ['('];
    const errors = validateProjectsData(data);
    assert.ok(errors.some((e) => e.includes('excludePatterns')));
  });

  test('requireLive는 registry 폴백 소스를 거부한다', () => {
    const data = validData();
    data.generated.source = 'registry-fallback';
    assert.ok(validateProjectsData({ ...data, requireLive: true }).some((e) => e.includes('cloudflare-dns')));
    assert.deepEqual(validateProjectsData(data), []);
  });

  test('ko가 비어 있어도 en이 있으면 이름·짧은이름이 유효하다', () => {
    const data = validData();
    const pair = { ko: '', en: 'Service' };
    data.generated.projects[0].name = pair;
    data.registry.overrides.svc.name = { ...pair };
    data.generated.projects[0].shortName = { en: 'Svc' };
    assert.deepEqual(validateProjectsData(data), []);
  });

  test('name ko/en이 모두 비면 오류를 검출한다', () => {
    const data = validData();
    data.generated.projects[0].name = { ko: ' ', en: '' };
    assert.ok(validateProjectsData(data).some((e) => e.includes('.name')));
  });

  test('override id가 키와 다르면 오류', () => {
    const data = validData();
    data.registry.overrides = { svc: { id: 'other' } };
    assert.ok(validateProjectsData(data).some((e) => e.includes('키와 다릅니다')));
  });
});

describe('validateProjectsPayload', () => {
  const validPayload = () => JSON.parse(JSON.stringify(validData().generated));

  test('정상 페이로드는 오류가 없다', () => {
    assert.deepEqual(validateProjectsPayload(validPayload()), []);
  });

  test('name 한쪽이 누락되면 오류를 검출한다', () => {
    const missingEn = validPayload();
    delete missingEn.projects[0].name.en;
    assert.ok(validateProjectsPayload(missingEn).some((e) => e.includes('.name')));

    const missingKo = validPayload();
    delete missingKo.projects[0].name.ko;
    assert.ok(validateProjectsPayload(missingKo).some((e) => e.includes('.name')));
  });

  test('name이 모두 빈 문자열이면 오류를 검출한다', () => {
    const payload = validPayload();
    payload.projects[0].name = { ko: ' ', en: '' };
    assert.ok(validateProjectsPayload(payload).some((e) => e.includes('.name')));
  });

  test('필수 필드 누락·잘못된 값을 검출한다', () => {
    const payload = validPayload();
    delete payload.projects[0].description;
    delete payload.projects[0].icon;
    payload.projects[0].status = 'unknown';
    const errors = validateProjectsPayload(payload);
    assert.ok(errors.some((e) => e.includes('.description')));
    assert.ok(errors.some((e) => e.includes('.icon')));
    assert.ok(errors.some((e) => e.includes('.status')));
  });

  test('빈 projects 배열은 allowEmpty가 false면 오류, true면 통과한다', () => {
    const payload = validPayload();
    payload.projects = [];
    assert.ok(validateProjectsPayload(payload).length > 0);
    assert.ok(validateProjectsPayload(payload, { allowEmpty: false }).length > 0);
    assert.deepEqual(validateProjectsPayload(payload, { allowEmpty: true }), []);
  });

  test('schemaVersion·updatedAt·hub.url 오류를 검출한다', () => {
    const payload = validPayload();
    payload.schemaVersion = 2;
    payload.updatedAt = 'not-a-date';
    payload.hub = {};
    const errors = validateProjectsPayload(payload);
    assert.ok(errors.some((e) => e.includes('schemaVersion')));
    assert.ok(errors.some((e) => e.includes('updatedAt')));
    assert.ok(errors.some((e) => e.includes('hub.url')));
  });

  test('icon은 https이며 허용된 호스트(프로젝트 호스트 또는 허브 루트 도메인)만 통과한다', () => {
    const crossOrigin = validPayload();
    crossOrigin.projects[0].icon = 'https://untrusted.example/canary-icon.png';
    assert.ok(validateProjectsPayload(crossOrigin).some((e) => e.includes('.icon')));

    const dataIcon = validPayload();
    dataIcon.projects[0].icon = 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E';
    assert.ok(validateProjectsPayload(dataIcon).some((e) => e.includes('.icon')));

    const httpIcon = validPayload();
    httpIcon.projects[0].icon = 'http://svc.yunyun.page/favicon.ico';
    assert.ok(validateProjectsPayload(httpIcon).some((e) => e.includes('.icon')));

    const credIcon = validPayload();
    credIcon.projects[0].icon = 'https://user:pass@svc.yunyun.page/favicon.ico';
    assert.ok(validateProjectsPayload(credIcon).some((e) => e.includes('.icon')));

    const rootDomainIcon = validPayload();
    rootDomainIcon.projects[0].icon = 'https://yunyun.page/favicon.svg';
    assert.deepEqual(validateProjectsPayload(rootDomainIcon), []);

    const hubSubdomainIcon = validPayload();
    hubSubdomainIcon.projects[0].icon = 'https://assets.yunyun.page/svc.png';
    assert.deepEqual(validateProjectsPayload(hubSubdomainIcon), []);

    const manualExternal = validPayload();
    manualExternal.projects[0].url = 'https://ext.example/app';
    manualExternal.projects[0].hostname = 'ext.example';
    manualExternal.projects[0].icon = 'https://ext.example/favicon.ico';
    assert.deepEqual(validateProjectsPayload(manualExternal), []);

    const manualExternalCrossOrigin = validPayload();
    manualExternalCrossOrigin.projects[0].url = 'https://ext.example/app';
    manualExternalCrossOrigin.projects[0].hostname = 'ext.example';
    manualExternalCrossOrigin.projects[0].icon = 'https://other.example/favicon.ico';
    assert.ok(validateProjectsPayload(manualExternalCrossOrigin).some((e) => e.includes('.icon')));
  });
});

describe('공용 스키마 단일화 드리프트 방지', () => {
  const baseManual = () => JSON.parse(JSON.stringify(validData().generated.projects[0]));

  test('manualProjects의 필드 오류가 공용 페이로드 검증과 동일하게 검출된다', () => {
    const mutations = [
      (p) => { p.name = { ko: '<b>서비스</b>', en: 'Service' }; },
      (p) => { p.shortName = { ko: '서비스', en: '<i>S</i>' }; },
      (p) => { p.tags = ['태그', '<script>']; },
      (p) => { p.status = 'offline'; },
      (p) => { p.url = 'http://svc.yunyun.page'; },
      (p) => { p.icon = 'https://user:pw@svc.yunyun.page/fav.png'; },
      (p) => { p.icon = 'https://evil.example/fav.png'; },
      (p) => { p.platforms = []; },
      (p) => { p.order = '1'; },
      (p) => { p.hostname = 'other.yunyun.page'; },
    ];

    for (const mutate of mutations) {
      const manual = baseManual();
      mutate(manual);

      const cliErrors = validateProjectsData({
        registry: { excludePatterns: [], overrides: {}, manualProjects: [manual] },
        generated: validData().generated,
      }).filter((e) => e.startsWith('registry.manualProjects'));

      const schemaErrors = validateProjectsPayload({
        ...validData().generated,
        projects: [manual],
      }).map((e) => e.replace(/^payload\.projects/, 'registry.manualProjects'));

      assert.ok(cliErrors.length > 0, 'CLI 검증이 오류를 검출해야 한다');
      assert.deepEqual(cliErrors, schemaErrors, 'CLI와 공용 스키마의 항목 오류가 일치해야 한다');
    }
  });

  test('manualProjects는 동기화 정규화 규칙대로 name 부분 누락·url만 있는 경우를 허용한다', () => {
    const manual = { ...baseManual(), id: 'manual-svc' };
    delete manual.name.en;
    delete manual.hostname;
    manual.icon = 'https://svc.yunyun.page/favicon.ico';
    const data = validData();
    data.registry.manualProjects = [manual];
    assert.deepEqual(validateProjectsData(data), []);

    const broken = validData();
    broken.registry.manualProjects = [{ ...baseManual(), id: 'manual-broken', name: { ko: '<script>', en: '' } }];
    assert.ok(validateProjectsData(broken).some((e) => e.includes('registry.manualProjects') && e.includes('.name')));
  });

  test('override url 호스트 검증이 yunyun.page 대신 hub.url의 루트 도메인을 사용한다', () => {
    const data = validData();
    data.generated.hub.url = 'https://example.org';
    data.registry.overrides.svc = { url: 'https://svc.example.org/app' };
    assert.deepEqual(validateProjectsData(data), []);

    data.registry.overrides.svc = { url: 'https://svc.yunyun.page/app' };
    assert.ok(validateProjectsData(data).some((e) => e.includes('example.org 하위가 아닙니다')));

    const defaultData = validData();
    defaultData.registry.overrides.svc = { url: 'https://other.yunyun.page/app' };
    assert.deepEqual(validateProjectsData(defaultData), []);
  });
});
