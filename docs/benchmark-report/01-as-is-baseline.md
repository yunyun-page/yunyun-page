# [Phase 1] 현재 프로젝트 정밀 진단 — yunyun.page As-Is Baseline

작성일: 2026-12-26 · 조사 범위: 커밋 기준 `master` 워킹 트리 전체(읽기 전용 스캔)
모든 항목은 실제 파일·모듈 경로와 코드 근거를 병기한다. 확인 불가 항목은 `미확인`으로 표기한다.

---

## 1. 제품 정의 및 실제 기능 인벤토리

### 1.1 제품의 본질 (한 줄 정의)
`*.yunyun.page` 서브도메인 12개 서브서비스의 **자동 발굴 + 수동 큐레이션 디렉토리 허브**.
Cloudflare DNS 레코드를 데이터 소스로 삼아 매시간 자동 동기화하고, 정적 Astro 사이트 + Cloudflare Worker(KV)로 서빙한다.

- 사업자 맥락: `src/config/site.ts` — 사업자등록번호 `612-15-18331`, 개업일 2026-11-03, "응용 소프트웨어 개발 및 공급업". 즉 개인 브랜드 링크 모음이 아니라 **한 사업자가 운영하는 서비스 포트폴리오의 공식 관문 페이지**다.

### 1.2 실제 동작 기능 인벤토리 (검증 완료)

| # | 기능 | 구현 위치 | 검증 근거 |
|---|------|-----------|-----------|
| F1 | 서비스 디렉토리 그리드 (데스크톱 2열 적응형 페이지네이션 / 모바일 단열 전체 리스트) | `src/pages/index.astro` L230–267, `src/scripts/editorial-hub.js` L110–135(`computeAdaptivePageSize`), L319–448(`renderServiceList`) | 섹션 높이에서 카드 높이를 실측해 `cols(2)×rows`로 pageSize 자동 산정, 오버플로우 시 2개씩 축소(L441–447) |
| F2 | 카테고리 칩 필터 (대분류 최대 6개) | `editorial-hub.js` L251–278, `src/scripts/neural-hub/adapter.js` L200–227(`collectPrimaryCategoryTokens`) | 칩은 카테고리 문자열의 첫 토큰(`'·'` 구분자) 기준, KO 표기 정본 중복 제거 |
| F3 | 검색 (이름·도메인·태그·설명 부분 일치) | `adapter.js` L185–198(`matchesQuery`), `editorial-hub.js` L600–607 | `/` 포커스 단축키(L612), `Escape` 클리어(L615) |
| F4 | 한/영 i18n 전환 (클라이언트 토글, localStorage 저장) | `editorial-hub.js` L30–95(`I18N`), L165–172(`saveLangPref`), `index.astro` L123–137(초기 언어 스니핏) | 라우팅 없는 단일 페이지 언어 스왑, `document.documentElement.lang` 변경 |
| F5 | 수동 동기화 버튼 + 자동 무음 동기화 | `editorial-hub.js` L469–541(`refreshServices`) | 로드 시 + 탭 복귀 60초 이후(`visibilitychange`) `/projects.json?_v=` 재조회, `updatedAt` 역행 방지(L488) |
| F6 | 데스크톱 휠/터치 스와이프 페이지네이션 | `editorial-hub.js` L280–284 상수, L659–768 | 휠 누적 40 임계값·380ms 쿨다운, 내부 스크롤 우선 존중(`canScrollListInternally`) |
| F7 | 키보드 ←/→ 페이지 이동 | `editorial-hub.js` L624–637 | 인터랙티브 요소 포커스 시 개입하지 않음 |
| F8 | 자동 업데이트 새로고침 (버전 폴링) | `src/components/UpdatePrompt.astro` L8–80 | 3분 간격 `/version.json` 폴링, `sessionStorage` 리로드 루프 가드, 갱신 토스트 |
| F9 | 상태 점 (active/standby/inactive/error 톤) | `src/scripts/service-status.js` L3–17, `index.astro` L255 | **DNS 존재 + 레지스트리 `status` 필드의 정적 라벨일 뿐 실시간 헬스체크 아님** (§1.3 참고) |
| F10 | 이메일 클립보드 복사 + 토스트 | `editorial-hub.js` L582–597, L139–148 | `navigator.clipboard` 부재 시 실패 토스트 폴백 |
| F11 | `/projects.json` 공개 API (CORS `*`, 5분 캐시 + SWR 1일) | `worker/index.ts` L12–20, L43–81 | KV 읽기 → 스키마 검증 실패/오류 시 번들 폴백(L54–75) |
| F12 | `/version.json` no-store 강제 서빙, `/health` KV 상태 JSON, `/404` 실제 404 상태코드 | `worker/index.ts` L84–155, wrangler.jsonc L13(`run_worker_first`) | `/health`는 `kv.state`(populated/empty/invalid) 반환 |
| F13 | 정책 페이지 `/privacy`, `/terms` + 404 페이지 | `src/pages/privacy.astro`, `terms.astro`, `404.astro` | 에디토리얼 문서 스타일(`editorial.css` L455–519) |
| F14 | 레거시 `/nav.js` no-op 스텁 (하위 사이트 404 방지) | `public/nav.js`, `public/_headers` L37–41 | 임베드 위젯 헤더 링크 전환에 따른 호환 유지 |
| F15 | DNS→페이로드 자동 동기화 (매시 17분 cron) | `.github/workflows/sync-projects.yml` L6, L33–47 | Actions가 KV에 `wrangler kv key put`, 변경 시에만 `[skip ci]` 커밋 |
| F16 | SEO/소셜 메타 + Organization/WebSite JSON-LD + sitemap | `src/layouts/BaseLayout.astro` L40–114, `astro.config.mjs` L61 | OG/Twitter 카드, canonical, noindex 제어 |
| F17 | AdSense 메타 + 스크립트 로드 | `site.ts` L28–33, `BaseLayout.astro` L103–112, `public/ads.txt` | **광고 슬롯 미설치 — README L72가 "실제 광고가 표시되지 않을 수 있다"고 명시** |

### 1.3 미완성·임시·장식적 처리 영역

1. **상태 점(F9)은 실측이 아니다.** `scripts/lib/projects-sync.mjs` L394(`status: override.status ?? 'live'`)와 `shared/projects-schema.mjs` L4(`ALLOWED_STATUSES = live/beta/coming_soon`)를 보면 상태는 **레지스트리 수동 입력값 또는 상수 'live'**다. DNS 레코드가 존재하면 무조건 목록에 들어오므로, 다운된 서비스도 "온라인" 점으로 표시된다. `service-status.js`의 `error/offline` 톤은 현재 데이터 파이프라인상 **도달 불가능한 코드**다.
2. **AdSense는 메타만 켜짐.** `BaseLayout.astro` L103–112에서 `adsbygoogle.js`를 로드하지만 광고 슬롯(`<ins class="adsbygoogle">`)은 코드베이스 어디에도 없음(README L72 자각).
3. **무override 서브도메인의 저품질 폴백 메타.** `projects-sync.mjs` L386–398: 오버라이드 없는 서브도메인은 `category: '웹 서비스'`, `order: 99`, `name`은 스크래핑 `<title>`. 실제 `projects.generated.json` L335–351의 `totw`가 사례(카테고리 "웹 서비스", order 99, 태그 없음).
4. **`/health`는 KV 상태만 확인.** `worker/index.ts` L117–155 — 서브서비스 자체의 가용성은 전혀 측정하지 않는다.
5. **`sites.webmanifest`/PWA는 허브 자체에만 존재.** 서비스 탐색 앱으로서의 오프라인 동작(서비스 워커 캐시) 없음 — `public/` 하위에 sw 파일 없음(파일 목록 확인).
6. **미사용 레거시 네이밍.** `neural-hub/adapter.js`라는 디렉토리명과 `nodeColor`, `iconClass`, `ensureNeuralFields` 등 "뉴럴 허브" 시절 잔재 필드가 살아 있고(`adapter.js` L137–171), 현재 UI는 `nodeColor`/`iconClass`를 소비하지 않는다(`index.astro` L81은 상수 `DEFAULT_NODE_COLOR`만 사용). 캔버스 뷰가 제거된 흔적.

### 1.4 빠져 있는 핵심 사용자 흐름 (Gap)

- **개별 서비스 상세 보기**: 카드 클릭은 `target="_blank"` 외부 이동뿐. 허브 내에서 해당 서비스의 소개·스크린샷·업데이트 소식을 볼 화면이 없다.
- **필터/검색 상태 공유**: URL 파라미터·해시로 카테고리/검색/언어 상태를 인코딩하지 않는다(`editorial-hub.js`에 pushState 코드 부재). 새로고침하면 상태 소실.
- **즐겨찾기/핀**: localStorage 저장 언어 외 사용자별 선호(자주 쓰는 서비스 고정) 기능 없음.
- **RSS/JSON Feed/뉴스레터**: 서비스가 늘어났음을 알리는 구독 채널 없음.
- **서비스 신규 등장 알림**: 매시간 동기화되지만 "새 서비스 추가됨" 배지·변경 로그(changelog) UI가 없다.
- **접근성 있던 언어별 라우트**: `/en/` 정적 라우트가 없어 SEO상 영문 인덱싱이 약함(클라이언트 토글만).
- **오프라인/PWA 캐싱**: `site.webmanifest`는 있으나 Service Worker 없음.

---

## 2. 아키텍처 및 기술 스택

### 2.1 스택 요약
- **사이트**: Astro 7 `output: 'static'` + Tailwind CSS 4 (Vite 플러그인) + TypeScript (`astro.config.mjs`, `package.json` L22–26)
- **엣지**: Cloudflare Workers — Static Assets(`ASSETS`) + KV(`PROJECTS_KV`), `run_worker_first: ["/projects.json","/version.json","/health","/404","/404/"]` (`wrangler.jsonc` L9–14)
- **자동화**: GitHub Actions 2개 워크플로(deploy/sync), Cloudflare DNS API, `cf` CLI 1.0 RC 병행
- **테스트**: `node:test` 6파일(외부 러너 없음), jsdom 31은 hub UI 테스트만 사용

### 2.2 데이터 파이프라인 (핵심 설계)

```
Cloudflare DNS (A/AAAA/CNAME, *.yunyun.page)
  └─ sync-projects.yml cron '17 * * * *'
       └─ scripts/sync-projects.mjs
            ├─ 토큰 있으면 fetchAllDnsRecords(페이지네이션, per_page=100, maxPages=20)
            │  └─ 없으면 `cf dns records list` CLI 폴백 (L24–38)
            ├─ 실패 시 registry.overrides 키로 AAAA 100:: 가짜 레코드 폴백 (L40–46)
       └─ scripts/lib/projects-sync.mjs
            ├─ 레코드 필터: 루트/와일드카드/r2.dev/api·cdn·assets·mail·_ 접두 제외
            ├─ 각 서브도메인 HTML 메타 스크래핑 (fetchLiveSubdomainMeta)
            │   · 5s 타임아웃, 리다이렉트 ≤3회(동일 호스트만), HTML ≤64KB, Content-Length ≤5MB
            │   · title → `|`, `—`, `–`, ` - ` 구분자 앞 세그먼트 (normalizeSiteTitle L43–48)
            │   · meta description + 첫 icon link 태그
            ├─ validateIconUrl: HTTPS 전용, 계정정보 거부, 자기호스트 또는 루트도메인 소속만 허용 (L109–127)
            ├─ registry.overrides 병합(12개 전부 수동 큐레이션됨) + manualProjects
            └─ { schemaVersion, hub, updatedAt, source, projects[] } 생성 → projects.generated.json
       └─ validate:data --live 검증 후 wrangler kv key put → KV 'projects.json'
            └─ 변경 시에만 커밋 "chore(sync): refresh projects payload [skip ci]"
```

- **읽기 경로**: `worker/index.ts` `serveProjectsJson` — KV get → `validateProjectsPayload` 통과 실패 시 번들 폴백 → CORS `*`, `Cache-Control: public, max-age=300, stale-while-revalidate=86400`.
- **단일 출처 원칙**: 스키마 검증은 `shared/projects-schema.mjs` 하나(Worker/빌드/CLI 공용 import). 쓰기(동기화)는 Actions 전담, Worker는 읽기만 — 역할 분리가 주석(`worker/index.ts` L4–5)과 AGENTS.md로 명문화.
- **정렬 규칙**: `order` 오름차순 → `ko-KR` localeCompare (`projects-sync.mjs` L424–427). 스키마도 order 단조성 검증(`projects-schema.mjs` L155–158).

### 2.3 데이터 모델 평가

현재 페이로드 스키마(`shared/projects-schema.mjs` L71–162):
```ts
{ id, name: {ko,en}, description: string(ko), descriptionEn?: string,
  category: string(ko), categoryEn?: string, hostname, url, platforms[], status, icon, order, tags?, shortName? }
```

**구조적 한계:**
1. **로컬라이즈 필드의 비대칭 표현.** `name`/`shortName`만 `{ko,en}` 객체고 `description`/`category`는 `ko` 문자열 + 별도 `descriptionEn`/`categoryEn` 플랫 필드다. 결과적으로 소비측(`index.astro` L60–63, `editorial-hub.js` L496–506)이 `p.categoryEn ?? prev?.category?.en ?? p.category` 같은 3단 폴백 체인을 중복 구현한다. 이 폴백 로직이 프론트매터와 클라이언트 리프레시 경로 **두 곳**에 흩어져 있다.
2. **카테고리가 자유 텍스트 문자열.** `"생활 · 의료"` 형식을 `'·'`로 토크나이징하는 파서(`deriveCategoryTokens`)에 의존 — 타입 안전성 없음, 오타 하나면 칩 분류 깨짐. 카테고리 택소노미(슬러그·계층)가 없다.
3. **`tags`와 `categoryTokens`의 이중 표현.** 태그 폴백이 카테고리 토큰을 소문자화해 재사용하는데(`adapter.js` L83–98), 이는 검색 품질을 위해 카테고리를 흉내낸 것 — 실제 자유 태그 시스템이 아님.
4. **스키마 버전 고정 v1.** `schemaVersion !== 1` 거부(`projects-schema.mjs` L79) — 마이그레이션 경로가 설계에 없음.
5. **레지스트리(수동)와 generated(자동)의 이중 진실.** `projects.registry.json`이 오버라이드 원본이지만, 빌드 번들 폴백은 `projects.generated.json`을 쓴다 — 두 JSON이 거의 동일 내용으로 커밋에 함께 올라온다(실제 두 파일 비교: 동일 12개 서비스, icon 쿼리 스트링만 다름 e.g. `pulse.svg?v=7` vs `?v=9`).

### 2.4 모듈 결합도·구조 평가

- **좋은 분리**: `adapter.js`는 순수 함수만(테스트 대상 명시 L2), `service-status.js`는 SSR/클라이언트 공용, `shared/projects-schema.mjs`는 런타임 중립(Node API 미사용).
- **결합 지점 1**: `editorial-hub.js`(795줄)가 라우팅·i18n·렌더링·데이터 페치·페이지네이션·입력 핸들링을 전부 담당하는 단일 모듈. 상태는 모듈 레벨 `const state`(L101–108) + 전역 이벤트 리스너 — 테스트는 jsdom으로 DOM을 흉내내야만 가능.
- **결합 지점 2**: 렌더링이 문자열 템플릿 + `innerHTML` 일괄 교체(`renderServiceList` L351–385, `renderCategoryChips` L277). 이벤트는 위임(document level)이라 재바인딩은 피하지만, 매 입력 키마다 전체 리스트 `innerHTML` 재생성은 낭비(§4 참고).
- **결합 지점 3**: `index.astro` 프론트매터가 `projects.generated.json`을 직접 import하며, HubService 매핑 코드(L49–85)가 `as unknown as` 캐스팅으로 `name/icon/categoryEn/descriptionEn/tags` 비표준 필드를 방어 — 스키마와 뷰 모델 사이 어댑터가 타입 수준에서 약하다.
- **데드 코드**: `public/nav.js` no-op은 의도적 호환이지만, `Header.astro`의 모바일 메뉴 토글은 현재 허브 페이지(chrome=false)에서 사용되지 않는 미사용 컴포넌트 코드(NAV_ITEMS가 홈 1개뿐).

### 2.5 빌드·검증 파이프라인
- `astro.config.mjs`: 커스텀 인테그레이션 2개 — (1) 빌드마다 `version.json` 기록, (2) 빌드 산출 HTML의 인라인 `<script>`를 sha256 해시화해 `public/_headers`의 `__INLINE_SCRIPT_HASHES__` 치환(CSP 강화).
- `npm run verify` = astro check + worker tsc + node:test + validate:data + build + validate:build. deploy.yml이 동일 순서 + `npm audit --audit-level=high` 실행 후 wrangler deploy.

---

## 3. UX/UI 현황

### 3.1 정보 구조(IA)
- **1페이지 IA**: 헤더(브랜드+동기화 버튼+언어) → 히어로(제목+부제) → 컨트롤(카테고리 칩+검색) → 서비스 리스트 → 페이지네이션 → 푸터(사업자+정책). 깊이 1의 평면 구조로, 12개 서비스 규모에서는 적합.
- **데스크톱 "노스크롤 고정" 설계**: `body.editorial-hub { height: 100dvh; overflow: hidden }` (`editorial.css` L283–288) — 리스트만 내부 스크롤, 페이지네이션으로 장 넘김. 콘텐츠 밀도를 화면에 고정시키는 "대시보드/런처" 패턴.
- **모바일**: 자연 스크롤 단일 리스트 + 44px 터치 타깃 보장(`editorial.css` L882–901).

### 3.2 상태 피드백
| 상태 | 현재 처리 | 위치 |
|------|-----------|------|
| 로딩 | 초기 데이터는 SSR 인라인 JSON(로딩 없음). 수동 동기화 중 점 pulse 애니메이션 + `aria-busy` + 토스트 | `editorial-hub.js` L473–480 |
| 에러 | 동기화 실패 토스트 "목록을 불러오지 못했습니다" (재시도 버튼 없음, 사용자가 다시 클릭해야 함) | L530–531 |
| 빈 상태 | 검색 결과 없음 메시지 + "필터 초기화" 버튼 | `index.astro` L269–274 |
| 낙관적 업데이트 | 없음 — 동기화는 fetch 성공 후 일괄 반영(자연스러움) | — |
| 페이지 전환 | 180ms 방향성 슬라이드 애니메이션(`ed-page-in-next/prev`), `prefers-reduced-motion` 존중 | `editorial.css` L431–453 |
| 아이콘 로드 실패 | `img[data-fallback-icon]` error → 기본 SVG로 교체(once 리스너) | `editorial-hub.js` L426–438 |

### 3.3 디자인 시스템
- **토큰**: Night Halftone 다크 전용 — `global.css` L16–51에 캔버스/표면/액센트(블루 #1F3FFF, 시안 #47C6FF)/텍스트 4단계/상태 4색을 CSS 변수 + `color-mix` 파생으로 정의. 접근성을 의식한 주석("비텍스트 대비 3:1 미만이므로 보더 보강") 있음.
- **컴포넌트 클래스**: `global.css` L93–321에 ui-panel/card/inset, glass-dock, rect-btn, badge, btn-primary, nav-link 등. **단, 허브 본체(`index.astro`)는 `editorial.css`의 ed-* 클래스로 별도 구현되어 이 컴포넌트 레이어의 상당수(nav-link, service-open-btn, badge 등)는 `Header/Footer.astro`가 chrome=false로 인해 실질 미사용 코드가 됨.**
- **다크/라이트**: 다크 단일. `@custom-variant dark` 정의는 있으나 라이트 테마 토큰 세트 없음.
- **타이포그래피**: Pretendard Variable(jsDelivr CDN dynamic subset) + JetBrains Mono(Google Fonts). 본문 `word-break: keep-all` 한국어 행간 처리.

### 3.4 마찰 지점 (구체적)
1. **휠 스와이프 페이지 전환이 스크롤을 가로챈다.** `editorial-hub.js` L659–710 — 데스크톱에서 휠을 `preventDefault()`하고 페이지 전환에 소비. 리스트 내부 스크롤 가능분을 소진하면 페이지가 넘어가는 구조지만, `WHEEL_THRESHOLD=40`·쿨다운 380ms인데 트랙패드 관성 스크롤 사용자에게 "의도와 다른 장 전환" 격하 사례가 나오기 쉬운 설계. (리스트가 내부 스크롤을 갖는 한 이중 네비게이션 구조 자체가 마찰)
2. **검색 디바운스 없음.** `input` 이벤트마다 즉시 전체 리스트 `innerHTML` 재렌더 + 아이콘 `<img>` 재생성(브라우저 이미지 캐시로 완화되지만 네트워크 재요청은 `loading=lazy`라도 발생 가능).
3. **상태 점의 신뢰성 문제** (§1.3): 모든 점이 사실상 초록 'live' — 사용자는 점을 학습 후 무시하게 됨(불신 신호).
4. **페이지네이션 정보 밀도**: 데스크톱 기본 2×N 적응형인데 `pageSize` 산정이 `computeAdaptivePageSize` → 렌더 후 오버플로우 감지 축소(−2) 재귀(L441–447)라 첫 페인트 후 레이아웃 점프 가능성.
5. **언어 전환 시 문서 흐름**: 클라이언트 토글이라 URL이 바뀌지 않아 영문 사용자가 링크를 공유하면 항상 기본(ko) 상태로 열림.
6. **`/` 검색 단축키**는 있으나 카테고리/서비스로 점프하는 커맨드 팔레트나 방향키 리스트 탐색(카드 간 포커스 이동)은 없음 — 리스트가 `<a>`라 탭 이동은 되지만 명시적 키보드 네비게이션 설계는 아님.

---

## 4. 성능·안정성 병목 후보

### 4.1 프론트엔드 성능
- **좋은 점(측정 근거)**: 프레임워크 런타임 0(바닐라 JS 단일 파일 `editorial-hub.js` 795줄), 데이터는 SSR 인라인 JSON(추가 네트워크 왕복 없음), `_astro/*` 1년 immutable 캐시(`public/_headers` L9–10), Pretendard dynamic-subset(사용 글리프만 로드), CSP로 서드파티 스크립트 통제.
- **병목 후보 1 — Google Fonts 동기 스타일시트**: `index.astro` L140–143이 `fonts.googleapis.com` CSS를 render-blocking 방식으로 로드(preconnect는 있음). JetBrains Mono는 실제로는 `.ed-footer-mono`, `.ed-search-kbd`, `.ed-brand-domain` 등 소량 사용 — 시스템 폰트 스택으로 대체 가능한지 검토 여지. (`font-display=swap` 파라미터 있음)
- **병목 후보 2 — 재렌더 전략**: §3.4-2. 규모가 수십~수백 서비스로 늘어나면 문자열 렌더 + 전체 교체가 체감 지연으로 직결. 현재 12개에서는 무의미하지만 스케일링 가정 필요.
- **병목 후보 3 — 아이콘 원본 직로드**: `icon`이 각 서브도메인의 favicon.svg/png를 직접 가리킴(`projects.generated.json` 전체). 허브가 아닌 각 서비스의 가용성/캐시 헤더에 품질이 종속되고, `?_v=` 캐시버스팅(`editorial-hub.js` L456–465)이 수동 동기화마다 전 아이콘 재다운로드를 유발.
- **병목 후보 4 — 무음 동기화의 폴링 빈도**: 로드 시 + 탭 복귀(60s 이상 경과 시) + UpdatePrompt 3분 주기 `/version.json` 폴링. 탭을 하루 켜두면 480회/일 `/version.json` 요청(각각 Worker invocation). 다만 응답이 극소 JSON이라 비용 무시 가능 수준.

### 4.2 네트워크·엣지
- `/projects.json`: KV read 1회/요청 + 스키마 검증(JSON 파싱 2회: 검증 + 응답 직렬화는 문자열 그대로 사용 — 검증에서 `JSON.parse(body)` 후 폐기하고 `body` 문자열을 다시 응답, 이중 파싱은 아님. 다만 검증 실패 시에만 폴백). `max-age=300 + SWR 86400`이라 대부분의 요청은 엣지 캐시 적중.
- 동기화 파이프라인의 직렬 병목: `buildProjectsPayload`의 메타 스크래핑은 전체 서브도메인 **병렬 Promise.all**(`projects-sync.mjs` L353–355) — 12개 기준 문제없음. 다만 서브도메인 수가 수십~수백이면 외부 5s 타임아웃 + 무동시성 제한(동시 N개 상한 없음)으로 Actions 10분 타임아웃 위험(`sync-projects.yml` L19).

### 4.3 에러 복구·장애 시나리오
| 시나리오 | 현재 동작 | 평가 |
|---|---|---|
| KV 비어있음/손상 | 번들 폴백 + `/health`에서 `kv.state` 노출 | 설계 우수 |
| DNS API 실패(동기화 시) | registry 오버라이드로 가짜 레코드 구성, `source: 'registry-fallback'` | 데이터 유지됨, 다만 신규 서브도메인 누락은 조용히 발생(Actions 로그에서만 경고) |
| 서브도메인 HTML 다운 | 스크래핑 실패 시 {} → id 기반 이름, 기본 favicon.ico | 메타 품질 저하, 수동 오버라이드 필요 |
| 클라이언트 fetch 실패 | 토스트 1회, 재시도 없음 | 수동 재시도 버튼 클릭으로만 회복 |
| 무한 새로고침 루프 | `sessionStorage` 버전 가드(`UpdatePrompt.astro` L59–64) | 가드 있음 |
| 배포 롤백 | README 절차 문서화(wrangler rollback) | 런북 존재 |

### 4.4 테스트 공백
- 있음: 스키마/동기화/HTML 보안/Worker 라우트/hub 상호작용(jsdom)/검증 CLI — 총 6파일 16 describe 블록.
- 없음: (1) **E2E**(Playwright 등) — 실제 페이지 로드·필터·페이지네이션 회귀 검증 부재, (2) `computeAdaptivePageSize`/휠·터치 핸들러의 뷰포트 시뮬레이션, (3) Lighthouse/Core Web Vitals 회귀 게이트(CI에 성능 예산 없음), (4) 동기화의 동시성 제한(rate-limit) 테스트.

---

## 5. 보안·운영 현황 (요약)
- **CSP**: `_headers` — 인라인 스크립트 해시 자동 주입, AdSense 도메인 화이트리스트, `frame-ancestors 'none'`, `object-src 'none'`.
- **외부 입력 방어**: 스크래핑 텍스트의 `<`,`>` 제거(`sanitizeExternalText`), 아이콘 호스트 allowlist(`isAllowedIconHostname`), 스키마의 HTML 위험문자 검증, 회귀 테스트(`tests/html-security.test.mjs`).
- **시크릿**: 모두 GitHub Secrets/`wrangler` 환경 변수로 분리, `.env.example`만 커밋.
- **관측성**: Worker `observability.logs` head_sampling_rate 1(`wrangler.jsonc` L21–24). 다만 프론트엔드 에러 수집(예: Cloudflare Web Analytics, Sentry류)은 부재 — `미확인`(외부 대시보드 설정 여부는 코드로 판별 불가).

---

## 6. Phase 1 종합 — 벤치마킹 관점의 핵심 발견(요약)

1. **자동 발굴 파이프라인(DNS→KV→CORS API)과 보안 설계는 도메인 특화 강점.** 범용 링크 허브(Linktree류)에는 존재하지 않는 구조적 차별점.
2. **상태(health) 차원이 완전히 비어 있다.** 점 표시 장식화 — 상태 모니터링 벤치마크(Uptime Kuma류)가 필요한 최우선 격차.
3. **허브 UX는 12개 규모에는 과(過)적합하지만 스케일 시 약점 노출**: innerHTML 재렌더, 검색 디바운스 부재, 동시성 제한 없는 스크래핑, 페이지네이션/내부스크롤 이중 축.
4. **데이터 모델의 로컬라이즈 비대칭·자유 텍스트 카테고리**가 소비측 폴백 체인 중복과 칩 분류 취약성의 근원.
5. **구독/발견 채널 부재**(changelog, RSS, 신규 서비스 알림) — "살아있는 허브"로의 확장 여지.
6. **E2E/성능 회귀 게이트 부재** — 빌드 검증은 강력하나 사용자 체감 품질 회귀는 CI가 잡지 못함.

다음 문서: `02-discovery-and-selection.md` — 이 기준점의 문제·도메인을 토대로 4개 카테고리에서 벤치마크 대상을 발굴·선정한다.
