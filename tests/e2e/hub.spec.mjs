// A5 E2E: 허브 핵심 사용자 흐름 검증 (Track A 회귀 방지망).
// 실행: npx playwright test  (wrangler dev 서버를 webServer로 자동 기동 — Worker 라우트 포함 실제 환경)
// 근거: wrangler.jsonc의 run_worker_first 라우트(/projects.json, /version.json, /health)는
// astro preview가 서빙하지 않으므로 E2E는 Worker 바인딩을 포함한 wrangler dev로 수행한다.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const PROJECT_COUNT = JSON.parse(
  readFileSync(new URL('../../src/data/projects.generated.json', import.meta.url), 'utf8')
).projects.length; // bundled fallback payload 기준 동적 카운트

// 핵심 흐름은 모바일 뷰포트로 고정한다. 데스크톱은 적응형 페이지네이션(pageSize 자동 계산)이
// 동작해 전체 목록이 한 화면에 보이지 않으며, 전체 목록 가시성 검증은 모바일(375px, pageSize=Infinity)이 기준이다.
// locale을 ko-KR로 고정해 인라인 언어 스니펫이 KO 모드로 시작하게 한다(런너 로케일 비의존).
test.describe('yunyun-page hub core flows', () => {
  test.use({ viewport: { width: 375, height: 812 }, locale: 'ko-KR' });

  test('초기 렌더: 전체 서비스 카드와 카테고리 칩을 표시한다', async ({ page }) => {
    await page.goto('/');
    const visibleCards = page.locator('.ed-row-item:not([hidden])');
    await expect(visibleCards).toHaveCount(PROJECT_COUNT);
    await expect(page.locator('.ed-chip').first()).toContainText('전체');
    await expect(page.locator('#ed-sync-count')).toContainText(`${PROJECT_COUNT}개 운영 중`);
  });

  test('A1: 검색 입력이 hidden 토글로 동작하고 빈 상태를 표시한다', async ({ page }) => {
    await page.goto('/');
    const cards = page.locator('.ed-row-item');
    const input = page.locator('#ed-search-input');

    await input.fill('피드로그');
    await expect(page.locator('.ed-row-item:not([hidden])')).toHaveCount(1);
    // A1 핵심: DOM 파괴가 아니라 hidden 토글 — 전체 카드 노드가 유지된다.
    await expect(cards).toHaveCount(PROJECT_COUNT);

    await input.fill('zzz-no-match');
    await expect(page.locator('#ed-empty-state')).toBeVisible();
    await expect(page.locator('.ed-row-item:not([hidden])')).toHaveCount(0);

    await page.locator('#ed-empty-reset').click();
    await expect(input).toHaveValue('');
    await expect(page.locator('.ed-row-item:not([hidden])')).toHaveCount(PROJECT_COUNT);
  });

  test('A1: 카테고리 칩이 목록을 좁히고 초기화 버튼으로 복원된다', async ({ page }) => {
    await page.goto('/');
    // 하드코딩된 카테고리명 대신 첫 번째 비-전체 칩을 동적으로 선택해 데이터 변경에 의존하지 않는다.
    const before = await page.locator('.ed-row-item:not([hidden])').count();
    const targetChip = page.locator('.ed-chip[data-category]:not([data-category=""])').first();
    await expect(targetChip).toBeVisible();
    await targetChip.click();
    const after = await page.locator('.ed-row-item:not([hidden])').count();
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThan(before);
    await expect(targetChip).toHaveAttribute('aria-pressed', 'true');

    await page.locator('[data-category=""]').click();
    await expect(page.locator('.ed-row-item:not([hidden])')).toHaveCount(PROJECT_COUNT);
  });

  test('A2: 검색·언어 상태가 URL에 직렬화되고 복원된다', async ({ page }) => {
    await page.goto('/');
    await page.locator('#ed-search-input').fill('피드');
    await page.locator('[data-action="set-lang"][data-lang="en"]').click();

    const url = new URL(page.url());
    expect(url.searchParams.get('q')).toBe('피드');
    expect(url.searchParams.get('lang')).toBe('en');

    // 공유 링크 시나리오: 쿼리를 담아 곧바로 진입하면 상태가 복원된다.
    await page.goto(`/?q=${encodeURIComponent('피드')}&lang=en`);
    await expect(page.locator('#ed-search-input')).toHaveValue('피드');
    await expect(page.locator('.ed-row-item:not([hidden]) .ed-row-name')).toHaveText(['FeedLog']);

    // 새로고침 후에도 유지된다(replaceState 직렬화).
    await page.reload();
    await expect(page.locator('#ed-search-input')).toHaveValue('피드');
    await expect(page.locator('.ed-row-item:not([hidden]) .ed-row-name')).toHaveText(['FeedLog']);
  });

  test('언어 전환이 카드명·제목·placeholder를 갱신한다', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-action="set-lang"][data-lang="en"]').click();
    await expect(page).toHaveTitle('YunYun · Service Hub');
    await expect(page.locator('.ed-row-item:not([hidden]) .ed-row-name').first()).toHaveText(
      'Dermatology Finder'
    );
    await expect(page.locator('#ed-search-input')).toHaveAttribute(
      'placeholder',
      'Search name, domain, tag...'
    );

    await page.locator('[data-action="set-lang"][data-lang="ko"]').click();
    await expect(page).toHaveTitle('윤윤 · 서비스 허브');
  });

  test('공개 엔드포인트 /projects.json · /version.json · /health가 응답한다', async ({ request }) => {
    const projects = await request.get('/projects.json');
    expect(projects.status()).toBe(200);
    const payload = await projects.json();
    expect(payload.schemaVersion).toBe(1);
    expect(payload.projects.length).toBeGreaterThan(0);

    const version = await request.get('/version.json');
    expect(version.status()).toBe(200);
    const versionBody = await version.json();
    expect(typeof versionBody.version).toBe('string');
    expect(versionBody.version.length).toBeGreaterThan(0);

    const health = await request.get('/health');
    expect(health.status()).toBe(200);
    const healthBody = await health.json();
    expect(healthBody.service).toBe('yunyun-page');
  });
});

// A5 성능 예산 게이트 — 번들·리소스 크기 상한을 CI에서 강제한다.
// 근거: docs/benchmark-report/03e-ux-performance-vs-yunyun.md §7 (Lighthouse 예산 개념의 정적 자산 버전)
test.describe('performance budget', () => {
  test.use({ locale: 'ko-KR' });

  // 1차 자산 기준(바이트). 초과 시 실패 — 서드파티(AdSense·서비스 아이콘 원본)는 제외.
  const BUDGETS = {
    firstPartyJsBytes: 30 * 1024, // src/scripts/*.js 합번들
    firstPartyCssBytes: 60 * 1024, // Tailwind 4 + editorial.css 빌드 산출
    requestCount: 30, // 동일 오리진 1차 요청만 계수
  };

  test('1차 JS/CSS 번들과 요청 수가 예산 이내다', async ({ page }) => {
    let firstPartyJs = 0;
    let firstPartyCss = 0;
    let requests = 0;
    const origin = 'http://127.0.0.1:8787';

    page.on('response', async (response) => {
      const url = new URL(response.url());
      // 서드파티(AdSense·아이콘 원본 서브도메인)와 데이터 API는 크기 가변 — 예산 대상 제외.
      if (url.origin !== origin) return;
      if (pathStartsWithDataApi(url.pathname)) return;
      requests += 1;
      const body = await response.body().catch(() => null);
      const size = body ? body.length : 0;
      if (url.pathname.startsWith('/_astro/') && url.pathname.endsWith('.js')) firstPartyJs += size;
      if (url.pathname.startsWith('/_astro/') && url.pathname.endsWith('.css')) firstPartyCss += size;
    });

    await page.goto('/', { waitUntil: 'load' });
    // 무음 동기화 fetch가 끝날 시간을 확보한 뒤 판정.
    await page.waitForTimeout(800);

    expect(
      firstPartyJs,
      `first-party JS ${firstPartyJs}B exceeds budget ${BUDGETS.firstPartyJsBytes}B`
    ).toBeLessThanOrEqual(BUDGETS.firstPartyJsBytes);
    expect(
      firstPartyCss,
      `first-party CSS ${firstPartyCss}B exceeds budget ${BUDGETS.firstPartyCssBytes}B`
    ).toBeLessThanOrEqual(BUDGETS.firstPartyCssBytes);
    expect(
      requests,
      `first-party request count ${requests} exceeds budget ${BUDGETS.requestCount}`
    ).toBeLessThanOrEqual(BUDGETS.requestCount);
  });

  test('검색 입력 핸들러 실행 시간이 즉각 범위(100ms) 이내이고 필터가 반영된다', async ({ page }) => {
    await page.goto('/');
    const input = page.locator('#ed-search-input');
    await input.click();
    // Playwright IPC·polling 지연이 섞이지 않도록 브라우저 컨텍스트에서 이벤트 디스패치 시간만 측정한다.
    const dispatchMs = await input.evaluate((el) => {
      el.value = '피드로그';
      const start = performance.now();
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return performance.now() - start;
    });
    expect(dispatchMs).toBeLessThan(100);
    // '피드로그'는 정확히 1개 서비스에 매칭된다(반영 타이밍은 expect polling으로 대기).
    await expect(page.locator('.ed-row-item:not([hidden])')).toHaveCount(1, { timeout: 2_000 });
  });
});

/** 데이터 API(가변 크기)는 예산 계수에서 제외한다. */
function pathStartsWithDataApi(pathname) {
  return pathname === '/projects.json' || pathname === '/version.json' || pathname === '/health';
}
