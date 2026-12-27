import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import {
  buildProjectsPayload,
  decodeHtmlEntities,
  extractMetaFromHtml,
  fetchAllDnsRecords,
  fetchLiveSubdomainMeta,
  normalizeSiteTitle,
} from '../scripts/lib/projects-sync.mjs';

const baseRegistry = {
  excludeHostnames: ['www.yunyun.page'],
  excludePatterns: ['-media$', '^api$', '^cdn$'],
  manualProjects: [],
  overrides: {},
};

describe('decodeHtmlEntities / normalizeSiteTitle', () => {
  test('명명·숫자 엔티티를 디코딩한다', () => {
    assert.equal(decodeHtmlEntities('Tom &amp; Jerry &#39;25 &quot;x&quot;'), 'Tom & Jerry \'25 "x"');
    assert.equal(decodeHtmlEntities('&#x41;&#66;'), 'AB');
  });

  test('제목은 구분자 앞 부분만 유지한다', () => {
    assert.equal(normalizeSiteTitle('서비스 | YunYun'), '서비스');
    assert.equal(normalizeSiteTitle(''), undefined);
    assert.equal(normalizeSiteTitle(undefined), undefined);
  });
});

describe('extractMetaFromHtml', () => {
  test('title/description/icon을 추출하고 상대 icon을 절대 URL로 바꾼다', () => {
    const html = `<html><head>
      <title>내 서비스 | 브랜드</title>
      <meta content='설명 &amp; 소개' name="description">
      <link rel="shortcut icon" href="/favicon.svg">
    </head></html>`;
    const meta = extractMetaFromHtml(html, 'https://svc.yunyun.page/');
    assert.equal(meta.title, '내 서비스');
    assert.equal(meta.description, '설명 & 소개');
    assert.equal(meta.icon, 'https://svc.yunyun.page/favicon.svg');
  });

  test('작은따옴표 속성에 isn\'t 같은 설명이 잘리지 않는다', () => {
    const html = `<meta name="description" content="it's fine">`;
    assert.equal(extractMetaFromHtml(html, 'https://a.b/').description, "it's fine");
  });

  test('data: 및 http: 아이콘은 건너뛰고 뒤의 유효한 https 아이콘을 선택한다', () => {
    const dataHtml = `<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%3E%3C/svg%3E"><link rel="icon" href="/fallback-icon.png">`;
    assert.equal(
      extractMetaFromHtml(dataHtml, 'https://derm.yunyun.page/').icon,
      'https://derm.yunyun.page/fallback-icon.png'
    );

    const httpHtml = `<link rel="icon" href="http://derm.yunyun.page/insecure.png"><link rel="icon" href="https://derm.yunyun.page/secure.svg">`;
    assert.equal(
      extractMetaFromHtml(httpHtml, 'https://derm.yunyun.page/').icon,
      'https://derm.yunyun.page/secure.svg'
    );
  });

  test('외부 호스트·유사 도메인·인증정보가 포함된 아이콘은 거부하고 루트 도메인은 허용한다', () => {
    assert.equal(
      extractMetaFromHtml(
        `<link rel="icon" href="https://untrusted.example/canary-icon.png">`,
        'https://derm.yunyun.page/'
      ).icon,
      undefined
    );

    assert.equal(
      extractMetaFromHtml(
        `<link rel="icon" href="https://evil-yunyun.page/icon.png"><link rel="icon" href="https://user:pass@derm.yunyun.page/icon.png"><link rel="icon" href="https://yunyun.page/favicon.svg">`,
        'https://derm.yunyun.page/'
      ).icon,
      'https://yunyun.page/favicon.svg'
    );
  });
});

describe('buildProjectsPayload', () => {
  const dns = [
    { type: 'A', name: 'svc.yunyun.page', content: '1.2.3.4' },
    { type: 'CNAME', name: 'cdn.yunyun.page', content: 'x' },
    { type: 'A', name: 'www.yunyun.page', content: '1.2.3.4' },
    { type: 'A', name: 'feedlog-media.yunyun.page', content: '1.2.3.4' },
    { type: 'A', name: 'bucket.yunyun.page', content: 'bucket.r2.dev' },
    { type: 'TXT', name: 'txtsvc.yunyun.page', content: 'v=spf1' },
    { type: 'AAAA', name: 'deep.sub.yunyun.page', content: '::1' },
    { type: 'A', name: 'yunyun.page', content: '1.2.3.4' },
    { type: 'A', name: 'svc.yunyun.page', content: '5.6.7.8' },
  ];

  test('제외 규칙·R2·다단계·TXT를 걸러 중복을 제거한다', async () => {
    const payload = await buildProjectsPayload({ dnsRecords: dns, registry: baseRegistry });
    assert.deepEqual(payload.projects.map((p) => p.id), ['svc']);
    assert.equal(payload.projects[0].hostname, 'svc.yunyun.page');
  });

  test('override가 liveMeta보다 우선하고 필드 기본값이 채워진다', async () => {
    const registry = {
      ...baseRegistry,
      overrides: { svc: { name: { ko: '공식 이름', en: 'Official Name' }, order: 1 } },
    };
    const payload = await buildProjectsPayload({
      dnsRecords: dns,
      registry,
      fetchLiveMeta: true,
      metaFetcher: async () => ({ title: '라이브 제목' }),
    });
    assert.deepEqual(payload.projects[0].name, { ko: '공식 이름', en: 'Official Name' });
    assert.equal(payload.projects[0].status, 'live');
    assert.deepEqual(payload.projects[0].platforms, ['Web']);
  });

  test('override의 tags/shortName이 페이로드에 전달되고, 없으면 생략된다', async () => {
    const registry = {
      ...baseRegistry,
      overrides: {
        svc: {
          name: { ko: '공식 이름', en: 'Official Name' },
          order: 1,
          tags: ['의료', '지도'],
          shortName: { ko: '공식 이름', en: 'Official' },
        },
      },
    };
    const payload = await buildProjectsPayload({
      dnsRecords: dns,
      registry,
    });
    assert.deepEqual(payload.projects[0].tags, ['의료', '지도']);
    assert.deepEqual(payload.projects[0].shortName, { ko: '공식 이름', en: 'Official' });

    const plain = await buildProjectsPayload({ dnsRecords: dns, registry: baseRegistry });
    assert.equal('tags' in plain.projects[0], false);
    assert.equal('shortName' in plain.projects[0], false);
  });

  test('override가 있어도 liveMeta.icon이 있으면 최신 파비콘을 우선 사용한다', async () => {
    const registry = {
      ...baseRegistry,
      overrides: {
        svc: {
          name: { ko: '공식 이름', en: 'Official Name' },
          icon: 'https://svc.yunyun.page/old-icon.png',
          order: 1,
        },
      },
    };
    const withLiveIcon = await buildProjectsPayload({
      dnsRecords: [{ type: 'A', name: 'svc.yunyun.page', content: '1.1.1.1' }],
      registry,
      metaFetcher: async () => ({ icon: 'https://svc.yunyun.page/new-favicon.svg' }),
    });
    assert.equal(withLiveIcon.projects[0].icon, 'https://svc.yunyun.page/new-favicon.svg');

    const fallbackIcon = await buildProjectsPayload({
      dnsRecords: [{ type: 'A', name: 'svc.yunyun.page', content: '1.1.1.1' }],
      registry,
      metaFetcher: async () => ({}),
    });
    assert.equal(fallbackIcon.projects[0].icon, 'https://svc.yunyun.page/old-icon.png');
  });

  test('신뢰할 수 없는 liveMeta.icon(외부 호스트·data:·http:·인증정보)은 override.icon 및 기본 favicon을 덮어쓰지 않는다', async () => {
    const registry = {
      ...baseRegistry,
      overrides: {
        svc: {
          name: { ko: '공식 이름', en: 'Official Name' },
          icon: 'https://svc.yunyun.page/curated.png',
          order: 1,
        },
      },
    };
    const badIcons = [
      'https://untrusted.example/canary-icon.png',
      'data:image/svg+xml,<svg/>',
      'http://svc.yunyun.page/favicon.ico',
      'https://user:pass@svc.yunyun.page/favicon.ico',
    ];

    for (const badIcon of badIcons) {
      const withOverride = await buildProjectsPayload({
        dnsRecords: [{ type: 'A', name: 'svc.yunyun.page', content: '1.1.1.1' }],
        registry,
        metaFetcher: async () => ({ icon: badIcon }),
      });
      assert.equal(withOverride.projects[0].icon, 'https://svc.yunyun.page/curated.png');

      const withoutOverride = await buildProjectsPayload({
        dnsRecords: [{ type: 'A', name: 'svc.yunyun.page', content: '1.1.1.1' }],
        registry: baseRegistry,
        metaFetcher: async () => ({ icon: badIcon }),
      });
      assert.equal(withoutOverride.projects[0].icon, 'https://svc.yunyun.page/favicon.ico');
    }
  });

  test('override가 없으면 주입된 metaFetcher 결과를 사용한다', async () => {
    const payload = await buildProjectsPayload({
      dnsRecords: [{ type: 'A', name: 'svc.yunyun.page', content: '1.1.1.1' }],
      registry: baseRegistry,
      metaFetcher: async () => ({ title: '라이브 제목', description: '설명', icon: 'https://i/x.png' }),
    });
    assert.deepEqual(payload.projects[0].name, { ko: '라이브 제목', en: '라이브 제목' });
    assert.equal(payload.projects[0].order, 99);
  });

  test('override 이름의 ko가 비어 있으면 en으로 폴백한다', async () => {
    const registry = {
      ...baseRegistry,
      overrides: {
        svc: {
          name: { ko: '', en: 'Official' },
          shortName: { ko: '', en: 'Off' },
          order: 1,
        },
      },
    };
    const payload = await buildProjectsPayload({ dnsRecords: dns, registry });
    assert.deepEqual(payload.projects[0].name, { ko: 'Official', en: 'Official' });
    assert.deepEqual(payload.projects[0].shortName, { ko: 'Off', en: 'Off' });
  });

  test('manualProjects는 중복 id를 건너뛰고 hostname을 유도한다', async () => {
    const registry = {
      ...baseRegistry,
      manualProjects: [
        { id: 'svc', name: '중복', description: 'd', url: 'https://dup.example', category: 'c', platforms: ['Web'], status: 'live', icon: 'https://i/x.png', order: 9 },
        { id: 'ext', name: '외부', description: 'd', url: 'https://ext.example/path', category: 'c', platforms: ['Web'], status: 'beta', icon: 'https://i/x.png', order: 5 },
      ],
    };
    const payload = await buildProjectsPayload({
      dnsRecords: [{ type: 'A', name: 'svc.yunyun.page', content: '1.1.1.1' }],
      registry,
    });
    assert.deepEqual(payload.projects.map((p) => p.id), ['ext', 'svc']);
    assert.equal(payload.projects.find((p) => p.id === 'ext').hostname, 'ext.example');
  });

  test('excludePatterns에 잘못된 정규식이 있으면 예외를 던진다', async () => {
    await assert.rejects(
      buildProjectsPayload({ dnsRecords: [], registry: { ...baseRegistry, excludePatterns: ['('] } }),
      /Invalid regular expression/
    );
  });
});

describe('fetchAllDnsRecords', () => {
  test('total_pages를 따라 페이지네이션한다', async () => {
    const pages = {
      1: { success: true, result: [{ name: 'a' }], result_info: { total_pages: 2 } },
      2: { success: true, result: [{ name: 'b' }], result_info: { total_pages: 2 } },
    };
    const seen = [];
    const fetchImpl = async (url) => {
      const page = Number(new URL(url).searchParams.get('page'));
      seen.push(page);
      return { ok: true, json: async () => pages[page] };
    };
    const records = await fetchAllDnsRecords({ token: 't', zoneId: 'z', fetchImpl });
    assert.deepEqual(records.map((r) => r.name), ['a', 'b']);
    assert.deepEqual(seen, [1, 2]);
  });

  test('result_info가 없으면 짧은 페이지에서 멈춘다', async () => {
    const fetchImpl = async () => ({ ok: true, json: async () => ({ success: true, result: [{ name: 'a' }] }) });
    const records = await fetchAllDnsRecords({ token: 't', zoneId: 'z', fetchImpl });
    assert.equal(records.length, 1);
  });

  test('API 실패 시 예외를 던진다', async () => {
    const fetchImpl = async () => ({ ok: false, status: 403, json: async () => ({}) });
    await assert.rejects(
      fetchAllDnsRecords({ token: 't', zoneId: 'z', fetchImpl }),
      /HTTP 403/
    );
  });
});

function makeHtmlResponse(html, { status = 200, headers = {} } = {}) {
  const bytes = new TextEncoder().encode(html);
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'text/html; charset=utf-8', ...headers }),
    body,
  };
}

function makeRedirectResponse(location, status = 302) {
  let cancelled = false;
  const body = new ReadableStream({
    cancel() {
      cancelled = true;
    },
  });
  return {
    res: {
      ok: false,
      status,
      headers: new Headers(location ? { location } : {}),
      body,
    },
    wasCancelled: () => cancelled,
  };
}

describe('fetchLiveSubdomainMeta', () => {
  test('동일 호스트 https 경로 리다이렉트를 최대 3홉까지 허용하고 최종 URL 기준으로 아이콘을 해석한다', async () => {
    const seen = [];
    const fetchImpl = async (url, init) => {
      assert.equal(init.redirect, 'manual');
      seen.push(url);
      if (url === 'https://sub.yunyun.page/') {
        return makeRedirectResponse('/v1/', 301).res;
      }
      if (url === 'https://sub.yunyun.page/v1/') {
        return makeRedirectResponse('ko/', 302).res;
      }
      if (url === 'https://sub.yunyun.page/v1/ko/') {
        return makeRedirectResponse('https://sub.yunyun.page/v1/ko/home', 307).res;
      }
      if (url === 'https://sub.yunyun.page/v1/ko/home') {
        return makeHtmlResponse(
          '<title>서브 서비스 | YunYun</title><meta name="description" content="안전한 리다이렉트"><link rel="icon" href="icon.svg">'
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const meta = await fetchLiveSubdomainMeta('sub.yunyun.page', fetchImpl);
    assert.deepEqual(seen, [
      'https://sub.yunyun.page/',
      'https://sub.yunyun.page/v1/',
      'https://sub.yunyun.page/v1/ko/',
      'https://sub.yunyun.page/v1/ko/home',
    ]);
    assert.equal(meta.title, '서브 서비스');
    assert.equal(meta.description, '안전한 리다이렉트');
    assert.equal(meta.icon, 'https://sub.yunyun.page/v1/ko/icon.svg');
  });

  test('리다이렉트가 3홉을 초과하면 거부한다', async () => {
    let calls = 0;
    const fetchImpl = async (url) => {
      calls++;
      return makeRedirectResponse(`/hop-${calls}`, 302).res;
    };

    const meta = await fetchLiveSubdomainMeta('sub.yunyun.page', fetchImpl);
    assert.deepEqual(meta, {});
    assert.equal(calls, 4);
  });

  test('http 프로토콜 다운그레이드, 루프백/IP 리터럴, 타 호스트·프로토콜 상대·비표준 포트 리다이렉트를 모두 거부한다', async () => {
    const forbiddenLocations = [
      'http://sub.yunyun.page/',
      'http://127.0.0.1/',
      'https://127.0.0.1/',
      'https://[::1]/',
      'https://evil.example/',
      '//evil.example/path',
      'https://sub.yunyun.page:8443/ko/',
      'https://user:pass@sub.yunyun.page/ko/',
      'https://other.yunyun.page/',
      'http://169.254.169.254/latest/meta-data/',
    ];

    for (const location of forbiddenLocations) {
      let calls = 0;
      const redirect = makeRedirectResponse(location, 302);
      const fetchImpl = async () => {
        calls++;
        return redirect.res;
      };
      const meta = await fetchLiveSubdomainMeta('sub.yunyun.page', fetchImpl);
      assert.deepEqual(meta, {}, `Location ${location} must be rejected`);
      assert.equal(calls, 1, `Location ${location} must not be followed`);
      assert.equal(redirect.wasCancelled(), true, `Redirect body for ${location} should be cancelled`);
    }

    const noLocation = await fetchLiveSubdomainMeta(
      'sub.yunyun.page',
      async () => ({ status: 301, ok: false, headers: new Headers() })
    );
    assert.deepEqual(noLocation, {});
  });

  test('fetchLiveSubdomainMeta는 잘못된 hostname이면 fetch를 호출하지 않고 {}를 반환한다', async () => {
    for (const hostname of ['127.0.0.1', 'evil.com/path', 'svc.yunyun.page:8443', 'user@svc.yunyun.page']) {
      let calls = 0;
      const meta = await fetchLiveSubdomainMeta(hostname, async () => {
        calls += 1;
        throw new Error('호출되면 안 됨');
      });
      assert.deepEqual(meta, {});
      assert.equal(calls, 0);
    }
  });

  test('대용량 스트리밍 HTML 응답을 65536바이트에서 중단하고 리더를 취소한다', async () => {
    const prefix = '<title>스트림 테스트</title><meta name="description" content="초반 메타">';
    const suffix = '<title>절대 읽히면 안됨</title>';
    const chunkSize = 8192;
    const totalChunks = 64; // 512 KiB
    let chunksPulled = 0;
    let streamCancelled = false;

    const encoder = new TextEncoder();
    const prefixBytes = encoder.encode(prefix);
    const fillerChunk = new Uint8Array(chunkSize).fill(0x20); // spaces
    const suffixBytes = encoder.encode(suffix);

    const body = new ReadableStream({
      pull(controller) {
        if (chunksPulled === 0) {
          chunksPulled++;
          controller.enqueue(prefixBytes);
          return;
        }
        if (chunksPulled <= totalChunks) {
          chunksPulled++;
          controller.enqueue(fillerChunk);
          return;
        }
        controller.enqueue(suffixBytes);
        controller.close();
      },
      cancel() {
        streamCancelled = true;
      },
    });

    const fetchImpl = async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      body,
    });

    const meta = await fetchLiveSubdomainMeta('sub.yunyun.page', fetchImpl);
    assert.equal(meta.title, '스트림 테스트');
    assert.equal(meta.description, '초반 메타');
    assert.equal(streamCancelled, true);
    assert.ok(chunksPulled <= 10, `Expected <= 10 chunks pulled, got ${chunksPulled}`);
  });

  test('Content-Length가 안전 상한을 초과하거나 res.body가 없으면 안전하게 빈 객체를 반환한다', async () => {
    let cancelled = false;
    const hugeBody = new ReadableStream({
      cancel() {
        cancelled = true;
      },
    });
    const hugeMeta = await fetchLiveSubdomainMeta('sub.yunyun.page', async () => ({
      ok: true,
      status: 200,
      headers: new Headers({
        'content-type': 'text/html',
        'content-length': String(10 * 1024 * 1024),
      }),
      body: hugeBody,
    }));
    assert.deepEqual(hugeMeta, {});
    assert.equal(cancelled, true);

    const noBodyMeta = await fetchLiveSubdomainMeta('sub.yunyun.page', async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html' }),
      body: null,
    }));
    assert.deepEqual(noBodyMeta, {});
  });

  test('로컬 HTTP 서버 검증: 127.0.0.1 302 리다이렉트 차단 및 2 MiB 스트림 조기 중단', async () => {
    let internalHits = 0;
    const internalServer = createServer((req, res) => {
      internalHits++;
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<title>INTERNAL_CANARY_TITLE</title><meta name="description" content="INTERNAL_CANARY_DESC">');
    });

    await new Promise((resolve) => internalServer.listen(0, '127.0.0.1', resolve));
    const internalPort = internalServer.address().port;

    const redirectorServer = createServer((req, res) => {
      res.writeHead(302, { location: `http://127.0.0.1:${internalPort}/secret` });
      res.end();
    });

    await new Promise((resolve) => redirectorServer.listen(0, '127.0.0.1', resolve));
    const redirectorPort = redirectorServer.address().port;

    let largeBytesSent = 0;
    let largeStreamClosedEarly = false;
    let resolveLargeClosed;
    const largeClosed = new Promise((resolve) => {
      resolveLargeClosed = resolve;
    });
    const largeServer = createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      const head = Buffer.from('<title>대용량 페이지</title><meta name="description" content="정상 메타">');
      res.write(head);
      largeBytesSent += head.byteLength;

      const chunk = Buffer.alloc(16384, 0x61); // 16 KiB 'a'
      const totalTarget = 2 * 1024 * 1024;
      let stopped = false;

      const writeNext = () => {
        if (stopped || res.destroyed || res.writableEnded) return;
        if (largeBytesSent >= totalTarget) {
          res.end('</html>');
          return;
        }
        const ok = res.write(chunk);
        largeBytesSent += chunk.byteLength;
        if (ok) {
          setImmediate(writeNext);
        } else {
          res.once('drain', writeNext);
        }
      };

      req.on('close', () => {
        stopped = true;
      });
      res.on('close', () => {
        stopped = true;
        largeStreamClosedEarly = largeBytesSent < totalTarget;
        resolveLargeClosed();
      });
      setImmediate(writeNext);
    });

    await new Promise((resolve) => largeServer.listen(0, '127.0.0.1', resolve));
    const largePort = largeServer.address().port;

    try {
      const ssrfFetchImpl = (input, init) =>
        String(input) === 'https://sub.yunyun.page/'
          ? fetch(`http://127.0.0.1:${redirectorPort}/`, init)
          : fetch(input, init);
      const ssrfMeta = await fetchLiveSubdomainMeta('sub.yunyun.page', ssrfFetchImpl);
      assert.equal(internalHits, 0);
      assert.equal(ssrfMeta.title, undefined);

      const largeFetchImpl = (input, init) =>
        String(input) === 'https://sub.yunyun.page/'
          ? fetch(`http://127.0.0.1:${largePort}/`, init)
          : fetch(input, init);
      const largeMeta = await fetchLiveSubdomainMeta('sub.yunyun.page', largeFetchImpl);
      await largeClosed;
      assert.equal(largeMeta.title, '대용량 페이지');
      assert.equal(largeMeta.description, '정상 메타');
      // 루프백 커널 버퍼가 수신 중단 전까지 흡수할 수 있으므로, 2 MiB 전송 완료 없이 조기 종료되고
      // 서버 기록량이 512 KiB 미만인지 확인한다(64 KiB 정확 상한은 위 스트림 리더 단위 테스트가 검증).
      assert.equal(largeStreamClosedEarly, true);
      assert.ok(largeBytesSent < 512 * 1024, `Expected largeBytesSent < 524288, got ${largeBytesSent}`);
    } finally {
      await Promise.all([
        new Promise((resolve) => internalServer.close(resolve)),
        new Promise((resolve) => redirectorServer.close(resolve)),
        new Promise((resolve) => largeServer.close(resolve)),
      ]);
    }
  });
});

describe('buildProjectsPayload 성능·커밋 노이즈 제어', () => {
  test('live 메타 조회 동시성이 상한(8)을 넘지 않는다', async () => {
    const dnsRecords = Array.from({ length: 25 }, (_, i) => ({
      type: 'AAAA',
      name: `svc${i}.yunyun.page`,
      content: '100::',
    }));
    let active = 0;
    let maxActive = 0;
    await buildProjectsPayload({
      dnsRecords,
      registry: { excludeHostnames: [], excludePatterns: [], overrides: {}, manualProjects: [] },
      rootDomain: 'yunyun.page',
      metaFetcher: async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 10));
        active -= 1;
        return {};
      },
    });
    assert.ok(maxActive <= 8, `최대 동시 요청이 8을 초과함: ${maxActive}`);
    assert.ok(maxActive > 1, '병렬 조회는 수행되어야 함');
  });

  test('프로젝트 목록이 그대로면 previousPayload의 updatedAt을 유지해 불필요한 diff를 만들지 않는다', async () => {
    const dnsRecords = [{ type: 'AAAA', name: 'svc.yunyun.page', content: '100::' }];
    const baseOpts = {
      dnsRecords,
      registry: { excludeHostnames: [], excludePatterns: [], overrides: {}, manualProjects: [] },
      rootDomain: 'yunyun.page',
      metaFetcher: async () => ({ title: 'Svc' }),
    };
    const first = await buildProjectsPayload({ ...baseOpts, now: () => new Date('2026-01-01T00:00:00.000Z') });
    const second = await buildProjectsPayload({
      ...baseOpts,
      previousPayload: first,
      now: () => new Date('2026-01-01T01:00:00.000Z'),
    });
    assert.equal(second.updatedAt, '2026-01-01T00:00:00.000Z');
    assert.equal(JSON.stringify(second), JSON.stringify(first));

    const changed = await buildProjectsPayload({
      ...baseOpts,
      metaFetcher: async () => ({ title: 'Svc Renamed' }),
      previousPayload: second,
      now: () => new Date('2026-01-01T01:00:00.000Z'),
    });
    assert.equal(changed.updatedAt, '2026-01-01T01:00:00.000Z');
  });
});
