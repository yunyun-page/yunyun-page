import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const services = [
  {
    id: 'derm',
    name: { ko: '진짜 피부과 찾기', en: 'Dermatology Finder' },
    category: { ko: '생활 · 의료', en: 'Health · Local' },
    description: { ko: '피부과 의원 위치·지도 검색', en: 'Map search for dermatology clinics' },
    tags: ['의료', '지도'],
    platforms: ['Web', 'PWA'],
    status: 'live',
  },
  {
    id: 'feedlog',
    name: { ko: '피드로그', en: 'FeedLog' },
    category: { ko: '아카이브 · 콘텐츠', en: 'Archive · Content' },
    description: { ko: '기술 노트 아카이브', en: 'Public knowledge archive' },
    tags: ['콘텐츠', '아카이브'],
    platforms: ['Web', 'RSS'],
    status: 'live',
  },
  {
    id: 'sunday',
    name: { ko: '일요일 요정', en: 'Sunday Fairy' },
    category: { ko: '게임 · 알림', en: 'Gaming · Alerts' },
    description: { ko: '썬데이 메이플 이벤트 알림', en: 'Weekly Sunday Maple alerts' },
    tags: ['게임', '메이플'],
    platforms: ['Web', 'PWA'],
    status: 'live',
  },
  {
    id: 'ai',
    name: { ko: '지능 업데이트', en: 'AI Patch Tracker' },
    category: { ko: 'AI · 트래커', en: 'AI · Tracker' },
    description: { ko: 'AI 공식 업데이트 트래커', en: 'AI release tracker' },
    tags: ['ai', '패치노트'],
    platforms: ['Web'],
    status: 'live',
  },
];

const biz = {
  companyName: '윤윤',
  englishName: 'YunYun',
  registrationNumber: '612-15-18331',
  email: 'contact@yunyun.page',
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedLabel: '2026. 01. 01. 09:00',
  year: 2026,
};

const payload = {
  schemaVersion: 1,
  hub: { name: '윤윤', url: 'https://yunyun.page' },
  updatedAt: '2026-01-01T00:00:00.000Z',
  source: 'cloudflare-dns',
  projects: services.map((svc, index) => ({
    id: svc.id,
    name: svc.name,
    description: svc.description.ko,
    url: `https://${svc.id}.yunyun.page`,
    hostname: `${svc.id}.yunyun.page`,
    category: svc.category.ko,
    categoryEn: svc.category.en,
    descriptionEn: svc.description.en,
    platforms: svc.platforms,
    status: svc.status,
    icon: `https://${svc.id}.yunyun.page/favicon.svg`,
    tags: svc.tags,
    order: index + 1,
  })),
};

const fixture = `<!doctype html><html lang="ko"><head>
  <meta name="color-scheme" content="dark" />
  <meta name="theme-color" content="#08090C" />
  </head><body class="editorial-hub">
  <a href="#main-content">본문 바로가기</a>
  <header class="ed-header">
    <span id="ed-brand-title">윤윤</span>
    <button id="ed-sync-btn" data-action="refresh-services" data-syncing="false"><span id="ed-sync-count"></span><span id="ed-sync-time"></span></button>
    <div id="ed-lang-group"><button data-action="set-lang" data-lang="ko" aria-pressed="true">한글</button><button data-action="set-lang" data-lang="en" aria-pressed="false">EN</button></div>
  </header>
  <main id="main-content" tabindex="-1">
    <section class="ed-directory-section">
      <h1 id="ed-hero-title"></h1>
      <p id="ed-hero-desc"></p>
      <div class="ed-controls">
        <div id="ed-category-chips" role="group"></div>
        <input id="ed-search-input" type="search" />
      </div>
      <ul id="ed-service-list"></ul>
      <div id="ed-empty-state" hidden><p id="ed-empty-msg"></p><button id="ed-empty-reset" data-action="reset-filters">필터 초기화</button></div>
      <nav id="ed-pagination" aria-label="페이지 탐색" hidden></nav>
    </section>
  </main>
  <footer><div id="ed-footer-biz"></div><span id="ed-footer-copy"></span></footer>
  <div id="ed-toast" role="status" aria-live="polite" data-open="false"></div>
  <script id="services-data" type="application/json">${JSON.stringify(services).replace(/</g, '\\u003c')}</script>
  <script id="biz-data" type="application/json">${JSON.stringify(biz)}</script>
  </body></html>`;

let dom;
let importCounter = 0;
const globalKeys = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'HTMLElement',
  'Node',
  'Element',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'fetch',
];
const savedGlobals = new Map();

function installDom(innerWidth) {
  dom = new JSDOM(fixture, {
    url: 'https://yunyun.page/',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: innerWidth });
  window.matchMedia = () => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() { return false; },
  });
  for (const key of globalKeys) {
    if (!savedGlobals.has(key)) savedGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }
  const setGlobal = (key, value) => {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  };
  setGlobal('window', window);
  setGlobal('document', window.document);
  setGlobal('navigator', window.navigator);
  setGlobal('localStorage', window.localStorage);
  setGlobal('sessionStorage', window.sessionStorage);
  setGlobal('HTMLElement', window.HTMLElement);
  setGlobal('Node', window.Node);
  setGlobal('Element', window.Element);
  setGlobal('requestAnimationFrame', window.requestAnimationFrame.bind(window));
  setGlobal('cancelAnimationFrame', window.cancelAnimationFrame.bind(window));
  setGlobal('fetch', async () => new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }));
}

async function loadHub() {
  importCounter += 1;
  await import(`../src/scripts/editorial-hub.js?test=${importCounter}`);
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function click(selector) {
  const el = document.querySelector(selector);
  assert.ok(el, `missing element: ${selector}`);
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function names() {
  // A1(hidden 토글) 이후 필터/페이지에서 제외된 카드도 DOM에 남으므로 가시 항목만 평가한다.
  return [...document.querySelectorAll('.ed-row-item')]
    .filter((el) => !el.hidden)
    .map((el) => el.querySelector('.ed-row-name')?.textContent);
}

function visibleItemCount() {
  return [...document.querySelectorAll('.ed-row-item')].filter((el) => !el.hidden).length;
}

beforeEach(() => {
  installDom(375);
});

afterEach(() => {
  dom?.window.close();
  for (const key of globalKeys) {
    const descriptor = savedGlobals.get(key);
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

describe('editorial-hub core interactions', () => {
  test('초기 렌더: 전체 서비스와 카테고리 칩을 표시한다', async () => {
    await loadHub();
    assert.equal(names().length, 4);
    assert.equal(document.getElementById('ed-sync-count').textContent, '4개 운영 중');
    const chips = [...document.querySelectorAll('.ed-chip')].map((el) => el.textContent.trim());
    assert.ok(chips[0].startsWith('전체'));
    assert.ok(chips.some((text) => text.startsWith('생활')));
    assert.ok(chips.some((text) => text.startsWith('AI')));
  });

  test('검색 필터와 빈 상태 및 초기화가 동작한다', async (t) => {
    await loadHub();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const input = document.getElementById('ed-search-input');

    input.value = '메이플';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.equal(new URLSearchParams(window.location.search).get('q'), '메이플');
    t.mock.timers.tick(150);
    assert.deepEqual(names(), ['일요일 요정']);

    input.value = 'zzz-no-match';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    t.mock.timers.tick(150);
    assert.equal(visibleItemCount(), 0);
    assert.equal(document.getElementById('ed-empty-state').hidden, false);
    assert.equal(document.getElementById('ed-pagination').hidden, true);

    click('#ed-empty-reset');
    assert.equal(input.value, '');
    assert.equal(visibleItemCount(), 4);
    assert.equal(document.getElementById('ed-empty-state').hidden, true);
  });

  test('카테고리 칩 필터가 서비스 목록을 좁힌다', async () => {
    await loadHub();
    click('[data-category="생활"]');
    assert.deepEqual(names(), ['진짜 피부과 찾기']);
    assert.equal(document.querySelector('[data-category="생활"]').getAttribute('aria-pressed'), 'true');
    click('[data-category=""]');
    assert.equal(visibleItemCount(), 4);
  });

  test('KO/EN 전환이 제목·카드명·placeholder를 갱신한다', async () => {
    await loadHub();
    click('[data-action="set-lang"][data-lang="en"]');
    assert.equal(document.documentElement.lang, 'en');
    assert.equal(document.title, 'YunYun · Service Hub');
    assert.equal(document.getElementById('ed-hero-title').textContent, 'Services by YunYun');
    assert.deepEqual(names(), ['Dermatology Finder', 'FeedLog', 'Sunday Fairy', 'AI Patch Tracker']);
    assert.equal(document.getElementById('ed-search-input').placeholder, 'Search name, domain, tag...');

    click('[data-action="set-lang"][data-lang="ko"]');
    assert.equal(document.title, '윤윤 · 서비스 허브');
    assert.deepEqual(names(), ['진짜 피부과 찾기', '피드로그', '일요일 요정', '지능 업데이트']);
  });

  test('페이지네이션이 이전/다음 버튼과 함께 동작한다', async () => {
    installDom(1200);
    await loadHub();
    const section = document.querySelector('.ed-directory-section');
    Object.defineProperty(section, 'clientHeight', { configurable: true, value: 200 });
    window.dispatchEvent(new window.Event('resize'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.equal(visibleItemCount(), 2);
    assert.equal(document.querySelector('.ed-page-info').textContent, '1 / 2');
    assert.equal(document.querySelector('[data-action="prev-page"]').disabled, true);
    assert.equal(document.querySelector('[data-action="next-page"]').disabled, false);

    click('[data-action="next-page"]');
    assert.equal(document.querySelector('.ed-page-info').textContent, '2 / 2');
    assert.equal(document.querySelector('[data-action="prev-page"]').disabled, false);
    assert.equal(document.querySelector('[data-action="next-page"]').disabled, true);
    assert.equal(visibleItemCount(), 2);

    click('[data-action="prev-page"]');
    assert.equal(document.querySelector('.ed-page-info').textContent, '1 / 2');
  });

  test('데스크톱 휠 스크롤로 페이지를 넘기고 쿨다운 중 연속 전환을 막는다', async (t) => {
    installDom(1200);
    await loadHub();
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    const section = document.querySelector('.ed-directory-section');
    Object.defineProperty(section, 'clientHeight', { configurable: true, value: 200 });
    window.dispatchEvent(new window.Event('resize'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    const list = document.getElementById('ed-service-list');
    assert.equal(document.querySelector('.ed-page-info').textContent, '1 / 2');

    const downEvent = new window.WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    list.dispatchEvent(downEvent);
    assert.equal(downEvent.defaultPrevented, true);
    assert.equal(document.querySelector('.ed-page-info').textContent, '2 / 2');

    // 쿨다운 중 반대 방향 휠은 무시
    const immediateUpEvent = new window.WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
    list.dispatchEvent(immediateUpEvent);
    assert.equal(document.querySelector('.ed-page-info').textContent, '2 / 2');

    // 쿨다운 경과 후 위로 스크롤하면 이전 페이지로 복귀
    t.mock.timers.tick(400);
    const upEvent = new window.WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
    list.dispatchEvent(upEvent);
    assert.equal(upEvent.defaultPrevented, true);
    assert.equal(document.querySelector('.ed-page-info').textContent, '1 / 2');
  });

  test('가로 휠도 페이지를 넘기며 미세 스크롤과 확대 제스처는 무시한다', async (t) => {
    installDom(1200);
    await loadHub();
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    const section = document.querySelector('.ed-directory-section');
    Object.defineProperty(section, 'clientHeight', { configurable: true, value: 200 });
    window.dispatchEvent(new window.Event('resize'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    const list = document.getElementById('ed-service-list');
    assert.equal(document.querySelector('.ed-page-info').textContent, '1 / 2');

    // 미세 스크롤은 전환하지 않음
    const jitterEvent = new window.WheelEvent('wheel', { deltaY: 10, bubbles: true, cancelable: true });
    list.dispatchEvent(jitterEvent);
    assert.equal(document.querySelector('.ed-page-info').textContent, '1 / 2');

    // 확대 제스처(ctrlKey)는 가로채지 않음
    const zoomEvent = new window.WheelEvent('wheel', {
      deltaY: 120,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    list.dispatchEvent(zoomEvent);
    assert.equal(zoomEvent.defaultPrevented, false);
    assert.equal(document.querySelector('.ed-page-info').textContent, '1 / 2');

    // 가로 휠 전환 (WHEEL_RESET_MS 140ms 경과)
    t.mock.timers.tick(160);
    const rightEvent = new window.WheelEvent('wheel', { deltaX: 100, bubbles: true, cancelable: true });
    list.dispatchEvent(rightEvent);
    assert.equal(rightEvent.defaultPrevented, true);
    assert.equal(document.querySelector('.ed-page-info').textContent, '2 / 2');

    t.mock.timers.tick(400);
    const leftEvent = new window.WheelEvent('wheel', { deltaX: -100, bubbles: true, cancelable: true });
    list.dispatchEvent(leftEvent);
    assert.equal(leftEvent.defaultPrevented, true);
    assert.equal(document.querySelector('.ed-page-info').textContent, '1 / 2');
  });

  test('모바일 뷰포트에서는 휠 이벤트를 가로채지 않는다', async () => {
    await loadHub();
    const list = document.getElementById('ed-service-list');
    const wheelEvent = new window.WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    list.dispatchEvent(wheelEvent);
    assert.equal(wheelEvent.defaultPrevented, false);
    assert.equal(names().length, 4);
  });

  test('A2: 검색·카테고리·언어 상태가 URL 쿼리로 직렬화되고 초기 로드에서 복원된다', async () => {
    // 1) 상태 변경 → URL 반영
    await loadHub();
    const input = document.getElementById('ed-search-input');
    input.value = '피드';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    click('[data-action="set-lang"][data-lang="en"]');
    let params = new URLSearchParams(dom.window.location.search);
    assert.equal(params.get('q'), '피드');
    assert.equal(params.get('lang'), 'en');
    assert.equal(params.get('cat'), null);

    click('[data-category="게임"]');
    params = new URLSearchParams(dom.window.location.search);
    assert.equal(params.get('cat'), '게임');

    // 2) URL 초기 상태 복원(공유 링크 시나리오) — 검색어 단독 상태로 복원한다.
    // (q=피드 & cat=게임 교차 필터는 매칭 0개 — 두 조건은 AND라 동시 만족 항목이 없음)
    const encodedQuery = encodeURIComponent('피드');
    dom.window.close();
    installDom(375);
    dom.window.history.replaceState(null, '', `/?q=${encodedQuery}&lang=en`);
    // 초기 스니펫이 실행된 뒤의 documentElement.lang을 URL 상태로 덮어쓰는지 확인.
    assert.equal(document.getElementById('ed-search-input').value, '');
    await loadHub();
    assert.equal(document.documentElement.lang, 'en');
    assert.equal(document.getElementById('ed-search-input').value, '피드');
    assert.deepEqual(names(), ['FeedLog']);

    // 3) 카테고리 상태 복원(공유 링크 시나리오 2) — 검색어 없이 cat만.
    const encodedCategory = encodeURIComponent('게임');
    dom.window.close();
    installDom(375);
    dom.window.history.replaceState(null, '', `/?cat=${encodedCategory}`);
    await loadHub();
    assert.equal(
      document.querySelector('[data-category="게임"]').getAttribute('aria-pressed'),
      'true'
    );
    assert.deepEqual(names(), ['일요일 요정']);
  });

  test('A2: popstate(뒤로가기)로 필터 상태를 복원한다', async (t) => {
    await loadHub();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const input = document.getElementById('ed-search-input');
    input.value = '피드';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    t.mock.timers.tick(150);
    assert.deepEqual(names(), ['피드로그']);

    // 사용자가 필터를 지운 상태로 가정(빈 q)
    input.value = '';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    t.mock.timers.tick(150);
    assert.equal(names().length, 4);

    // 뒤로가기: 이전 URL(q=피드)로 복원
    dom.window.history.replaceState(null, '', '/?q=%ED%94%BC%EB%93%9C');
    dom.window.dispatchEvent(new dom.window.Event('popstate'));
    assert.equal(document.getElementById('ed-search-input').value, '피드');
    assert.deepEqual(names(), ['피드로그']);
  });
});