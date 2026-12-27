# AI 코딩 에이전트 감사 보고서 — yunyun-page

- 작성일: 2026-12-27
- 대상: `c:\Users\qqeew\Projects\yunyun-page` (`master` @ `69049c5`, `origin/master`와 동기화, 워킹트리 clean)
- 범위: 첨부 `agent-audit-prompts.md` §4 권장 실행 순서에 따른 9개 감사
- 방식: **읽기 전용 감사**. 코드/설정/테스트/워크플로 수정·삭제·커밋·푸시·PR/이슈 상태 변경 없음. (이 보고서 파일만 생성)
- 측정 환경: Windows 11, Node v24.13.0, 2026-12-27. CI 수치는 GitHub Actions 실행 이력(gh CLI) 기준.

## 0. 종합 요약

| 영역 | 핵심 발견 | 우선순위 |
|---|---|---|
| 저장소 위생 (#2) | 열린 PR 0건, 열린 이슈 0건. `origin/stitch/*` 3개·`backup/master-pre-rebase` 정리 후보만 존재 | 낮음 |
| Slop (#1) | 프로덕션 미사용 Header/Footer + `global.css` 커스텀 컴포넌트 블록(229줄), 검증 로직 이중 구현, SSR/클라이언트 정규화 중복 | 중간 |
| 테스트 (#3) | 삭제 안전 0건. E2E `PROJECT_COUNT=12` 하드코딩(자동 동기화로 깨질 위험), 보안 회귀 테스트 중복, jsdom 400ms sleep | 높음(E2E) |
| CI (#6) | 73초 중 `npm ci` 12초 + Playwright 설치 19초 + E2E 9초가 크리티컬 패스. 안전하게 약 1.8~2.5배 단축 가능 | 높음 |
| 런타임 10x (#5) | Worker 요청당 전체 페이로드 재검증(O(N)), 에디토리얼 입력마다 전체 재렌더(O(N)), 시간당 무조건 메타 크롤 | 중간(현재 12개 규모에선 영향 작음) |
| 비용/대기 (#4) | CI 대기, render-blocking Pretendard CSS, `updatedAt` 때문에 매 동기화마다 커밋(최근 41커밋 중 28건) | 중간 |
| 에이전트 운영 (#7~#9) | 실제 반복 실패는 CI `npm audit` 게이트 1종(9회 실패). 도구 호출 실패율 낮음, 병렬 호출은 잘 활용. 도구 정의 20,460 토큰/요청과 대용량 출력이 최대 연산 낭비 | 중간 |

### 0.1 공통 우선순위 (Impact / Effort / Risk)

| 순위 | 항목 | Impact | Effort | Risk | 출처 |
|---|---|---|---|---|---|
| 1 | E2E `PROJECT_COUNT` 하드코딩 제거 | 높음 | 낮음 | 낮음 | #3 |
| 2 | CI Playwright 캐시 + 잡 병렬화 | 높음 | 중간 | 낮음 | #6 |
| 3 | Worker 페이로드 검증 결과 캐시 | 중간(스케일 시 높음) | 낮음 | 낮음 | #5 |
| 4 | `scripts/lib/validate-projects.mjs` 중복 검증 제거 | 중간 | 중간 | 중간 | #1 |
| 5 | 에디토리얼 입력 렌더 범위 분리 + 디바운스 | 중간(스케일 시 높음) | 중간 | 중간 | #5 |
| 6 | 죽은 코드/미사용 CSS 정리 | 중간 | 낮음 | 낮음 | #1 |
| 7 | 동기화 커밋 노이즈(`updatedAt`) 개선 | 중간 | 중간 | 낮음 | #4 |
| 8 | 보안 회귀 테스트 중복 병합(커버리지 보존) | 낮음 | 낮음 | 낮음 | #3 |
| 9 | 도구 출력 상한/필터 + 장기 명령 백그라운드화 | 중간 | 낮음 | 낮음 | #8, #9 |
| 10 | Pretendard 외부 CSS 제거/자체 호스팅 | 낮음 | 중간 | 낮음 | #4 |

---

# Part A. 코드베이스 및 저장소 위생

## A-2. 열린 PR/이슈 트리아지

확인 명령: `gh pr list --state open`, `gh issue list --state open` (2026-12-27 실행)

- 열린 PR: **0건**
- 열린 이슈: **0건**

요청된 출력 형식 기준:

1. 즉시 병합/처리 권장 Top: 해당 없음
2. 충돌·중복 그룹 매핑: 해당 없음
3. 종료/재작업 후보: 해당 없음
4. 작성자 확인 질문: 해당 없음

부가 저장소 위생(PR/이슈 아님, 별도 승인 후 정리 권장):
- 원격 `origin/stitch/fix-subdomain-meta-redirects-stream-cap-...`, `origin/stitch/validate-icon-url-scheme-host-...`는 각각 MERGED PR #1, #2의 헤드 브랜치로 남아 있음.
- `origin/stitch/pr-assets`: 열린 PR과 연결되지 않은 자산용 브랜치.
- 로컬 `backup/master-pre-rebase`: 고유 커밋 2개(구버전 커밋) 보유, `origin/master` 대비 34개 파일 차이(뒤처진 백업). 삭제 전 사용자 확인 필요.

---

## A-1. 전체 코드베이스 Slop 감사

### 1) 영역별 Slop 요약

| 카테고리 | 발견 건수 | 추정 삭제 가능 라인 수 | 리스크 |
|---|---:|---:|---|
| Dead code (미사용 컴포넌트·CSS·API·필드) | 6 | 약 410줄 [추정] | 낮음~중간 |
| 중복 및 파편화 | 4 | 약 150줄 [추정] | 낮음~중간 |
| AI 특유의 장황함/보일러플레이트·오래된 주석 | 2 | 약 5줄 | 낮음 |
| 일관성 붕괴 | 3 | 약 5줄 | 낮음 |
| 과잉 추상화 / 방어적 노이즈 | 0 (별도 집계, #7·#12에 포함) | - | - |

> 단순 스타일/포매팅 취향은 제외. 외부 계약(공개 API·스키마·CSP·보안 가드)에 영향을 주는 항목은 해당 항목에 경고 표시.

### 2) 우선순위 Top 15 상세

| # | 파일:라인 | 유형 | 근거 | 정리 방안 | Impact/Effort/Risk |
|---|---|---|---|---|---|
| 1 | `src/layouts/BaseLayout.astro:131,139`, `src/components/Header.astro:1-97`, `src/components/Footer.astro:1-42`, `src/config/site.ts:35-37` | Dead code | `Header`/`Footer`는 `chrome` prop이 true일 때만 렌더되는데 4개 페이지 전부 `chrome={false}` (`index.astro:118`, `404.astro:15`, `privacy.astro:13`, `terms.astro:13`). `NAV_ITEMS`는 `Header`에서만 사용. Header의 모바일 메뉴 스크립트(81-97)도 미실행 | `chrome` 경로를 쓸 계획이 없으면 `Header.astro`/`Footer.astro`/`NAV_ITEMS`/`chrome` prop 제거. 쓸 계획이면 한 페이지라도 `chrome=true`로 연결 | 중/낮음/중간(의도 확인) |
| 2 | `src/styles/global.css:95-323` | Dead code | `@layer components`의 커스텀 클래스 19개가 프로덕션 페이지에서 하나도 참조되지 않음(Header/Footer/`chrome=true` 분기에서만 사용). 빌드 산출 `dist/_astro/editorial.*.css`에도 포함됨(`glass-dock`, `nav-link`, `rect-btn` 등 확인). 미사용 변수 `--accent-deep`(41), `--coral-*`(47-49), `--success`(50) | #1 정리와 함께 해당 블록·변수 삭제. 소스 229줄(5,545B) [추정 절감 ~5KB CSS] | 중/낮음/낮음 |
| 3 | `scripts/lib/validate-projects.mjs:5-83,116` vs `shared/projects-schema.mjs:4-162` | 중복/일관성 | 필드 검증 헬퍼 4개와 `validateProjectFields`가 공용 스키마 검증을 재구현(~75줄). 이미 규칙 드리프트: CLI의 `isLocalizedPair`(15-22, 38)는 name 한쪽 누락을 허용하지만 스키마 `isValidLocalizedName`(16-23, 101)은 둘 다 문자열 요구. `ALLOWED_STATUSES` 이중 정의. 116행은 `yunyun.page` 하드코딩(`ROOT_DOMAIN` 무시) | 공용 스키마에서 필드 검증 함수를 export하거나, manualProjects를 정규화 후 `validateProjectsPayload`로 검증. 116행은 `hubRootDomain` 사용 | 중/중간/중간 |
| 4 | `src/pages/index.astro:49-85` vs `src/scripts/editorial-hub.js:516-538` | 중복 | SSR 서비스 모델 정규화와 클라이언트 `refreshServices` 정규화가 별도 구현. 이미 미세 차이 존재(SSR은 `tags: deriveTags(...)`, `iconSvg: DEFAULT_ICON_SVG` 고정; 클라이언트는 `p.tags ?? prev?.tags`, `iconSvg: prev?.iconSvg \|\| ''`) | `adapter.js`에 `buildHubService(project, prev)` 단일 함수를 두고 양쪽이 공유 | 중/중간/중간 |
| 5 | `scripts/lib/projects-sync.mjs:50-52,60-70` vs `src/scripts/neural-hub/adapter.js:100-102,110-120` | 중복 | `trimText`·언어 쌍 폴백(`normalizeLocalizedName` / `resolveLocalizedPair`)이 동일 로직으로 이중 구현 | 순수 헬퍼 모듈(예: `shared/localized.mjs`)로 통합하거나 한쪽을 import | 낮음/낮음/낮음 |
| 6 | `src/pages/index.astro:97-100` vs `src/scripts/editorial-hub.js:220-224` | 중복/취약 | SSR이 만든 한국어 포맷 문자열(`updatedLabel`)을 클라이언트가 같은 정규식으로 다시 파싱해 `MM.DD HH:mm` 생성 | ISO `updatedAt`을 넘기고 공용 포맷터 1곳에서 두 라벨 생성 | 낮음/낮음/낮음 |
| 7 | `src/scripts/list-renderer.js:151-159,161` | Dead code / 불필요 공개 API | `visibleCardHeight`는 정의·반환되지만 호출자 없음(에디토리얼은 184-190에서 직접 계산). 반환 객체의 `nodes`도 외부 미사용 | 미사용 메서드/노출 제거 | 낮음/낮음/낮음 |
| 8 | `src/scripts/neural-hub/adapter.js:4,165,167,230-242`; `src/pages/index.astro:32,81` | Dead code | 레거시 뉴럴 허브 시절 필드 `nodeColor`/`iconClass`/`DEFAULT_NODE_COLOR`는 렌더링에 미사용. `collectCategoryTokens`는 테스트에서만 import. `categoryTokenKey`, `categoryTokenKeys`, `matchesQuery`, `PRIMARY_CATEGORY_LIMIT`는 export하지만 외부 참조 없음(내부용) | 레거시 필드/미사용 export 제거, `tests/neural-hub.test.mjs:61,124-131` 동반 정리. `neural-hub` 디렉터리 명칭은 선택적 개선 | 낮음/낮음/낮음 |
| 9 | `src/config/site.ts:8,12,21,23,24` | Dead code | `SITE.englishName`, `SITE.tagline`, `BUSINESS.openingDate`, `businessCategory`, `businessItem`은 어디서도 참조되지 않음(`openingDateIso`만 BaseLayout:49에서 사용) | 미사용 필드 제거 또는 사용처 연결 | 낮음/낮음/낮음 |
| 10 | `astro.config.mjs:48` | 불필요 보일러플레이트 | 상단 2행에서 이미 `readFile`을 import했는데 `buildLlmsTxt` 내부에서 `node:fs/promises`를 다시 동적 import | 중복 import 제거 | 낮음/낮음/낮음 |
| 11 | `src/scripts/editorial-hub.js:836`; `src/styles/global.css:3` | 오래된 주석 | 836행이 존재하지 않는 `applyStateFromUrl`을 언급. global.css 3행 "intelligence-update 방식"은 과거 프로젝트명 잔재 | 주석 정정 | 낮음/낮음/낮음 |
| 12 | `src/scripts/service-status.js:7-15` | 방어적/도달 불가 분기 | 스키마 허용 status는 `live/beta/coming_soon`뿐(`shared/projects-schema.mjs:4`)인데 `degraded/maintenance/standby/offline/error/down/inactive` 분기 존재. error/inactive 톤은 검증된 데이터로 도달 불가 | 상태 실측(B1) 계획이 없으면 제거, 있으면 주석으로 의도 명시 | 낮음/낮음/낮음(의도 확인) |
| 13 | `worker/index.ts:48-51` vs `86,107,119` | 일관성 | `/projects.json` 405는 인라인 JSON 응답, `/version.json`·`/404` 405는 빈 본문, `/health` 405는 JSON | 공통 405 헬퍼/응답 형식 통일 | 낮음/낮음/낮음 |
| 14 | `README.md:45`, `AGENTS.md:21,41` | 문서 드리프트 | `verify` 설명이 `test:e2e` 누락(package.json:19에는 포함), AGENTS의 "단위 테스트 6개 파일"은 현재 6개 단위 + 1개 E2E 스펙 | 문서 갱신 | 낮음/낮음/낮음 |
| 15 | `tests/worker.test.mjs:4`, `package.json:33-42` | 일관성/의존성 위생 | 테스트가 `esbuild`를 직접 import하지만 `package.json`에 선언되지 않음(`npm ls esbuild --depth=0` 결과 empty; wrangler/vite 전이 의존). 전이 의존 변경 시 테스트 중단 위험 | `esbuild`를 devDependencies에 명시(또는 worker 번들 방식을 공식 API로 대체) | 낮음/낮음/낮음 |

참고(삭제 대상 아님): `public/nav.js:1`은 `README.md:9`에 레거시 하위 사이트용 no-op 스텁으로 유지가 명시되어 있으므로 의도된 호환 코드. `tests/e2e`와 `docs/benchmark-report/`도 유효 자산.

### 3) Quick Wins vs 단계적 리팩터링

**Quick Wins (승인 즉시 안전 적용 가능)**
- #7, #8, #9, #10, #11, #13, #14, #15
- #3의 하드코딩 도메인(116행)만 선수정

**단계적 리팩터링 (설계·테스트 갱신 수반)**
- #1 + #2 (chrome/Header/Footer 제거 여부 결정 후 CSS 정리)
- #3 전체(검증 단일화 — 테스트 보강 필요)
- #4 (SSR/클라이언트 서비스 모델 통합 — E2E/단위 테스트 회귀 확인)
- #5, #6, #12

---

## A-3. 쓸모없는 테스트 감사

### 1) 테스트 스위트 현황

| 항목 | 값 |
|---|---|
| 단위 테스트 | 76개 (6파일: editorial-hub 10, html-security 9, neural-hub 11, projects-sync 24, validate-projects 14, worker 8) |
| E2E 테스트 | 8개 (1파일, `tests/e2e/hub.spec.mjs`) |
| `npm test` 실측 | `duration_ms 2852.7`, wall 3.8s (editorial-hub 파일 단독 3.3s로 대부분 차지) |
| `npm run test:e2e` 실측 | 테스트 13.2s, wall 14.5s (wrangler dev 포함) |
| skip/todo/only | 0건 |
| 제거/통합 후보 | 삭제 안전 0건 / 통합 권장 3건 / 재작성 5건 / 보존 필수 다수 |
| 예상 실행 시간 절감 | 단위 스위트 2.85s → 약 1.0s (editorial-hub sleep 제거 시, 약 1.8s 절감) [추정] |

보안 회귀 이력: `bbd0f90`(#1 리다이렉트/스트림 상한), `b5f0125`(아이콘 URL 스킴/호스트), `dd35496`(회귀 테스트 이관) — 아래 보안 테스트는 **삭제 금지**.

### 2) 분류별 후보 목록

#### 즉시 삭제 안전 (0건)
- 없음. 항상 참인 무의미 단언 테스트, 장기 skip/xfail 테스트는 발견되지 않음.

#### 통합 권장 (3건)
| 파일:라인 | 테스트명 | 판정 근거 | 제거/통합 시 리스크 |
|---|---|---|---|
| `tests/html-security.test.mjs:102-164` | `fetchLiveSubdomainMeta는 redirect: manual로 위험한 리다이렉트를 차단한다`, `...리다이렉트 한도 초과 및 Location 없음...` | `tests/projects-sync.test.mjs:355-391,367-391`과 중복(악성 리다이렉트·3홉 한도·호스트 검증). 단 `other.yunyun.page`, `Location` 없음, 잘못된 hostname 목록은 html-security에만 있음 | **보존 필요** — 고유 케이스를 projects-sync로 병합해 합집합 유지. 중복 케이스만 제거. 보안 커버리지 약화 금지 |
| `tests/html-security.test.mjs:71-100` | 아이콘 URL 거부/건너뛰기 테스트 | `tests/projects-sync.test.mjs:51-81,169-202`와 상당 부분 겹침(외부 호스트·data:·http·인증정보 거부) | 동일. 고유 URL(`javascript:`, `//evil.example`, `http://svc...`)은 병합 후 유지 |
| `tests/neural-hub.test.mjs:124-131` | `collectCategoryTokens와 visibleServices 필터가 동작한다` | `collectCategoryTokens`는 프로덕션 미사용(테스트 전용 export). `visibleServices` 부분만 남기면 됨 | 낮음 — #8에서 export 제거 시 테스트도 제거. export를 유지할 계획이면 유지 |

추가 경미 중복: `tests/validate-projects.test.mjs:69-73`과 `99-103`은 같은 "name 모두 빈 문자열" 규칙을 서로 다른 진입점(`validateProjectsData`/`validateProjectsPayload`)에서 검증. 하나로 통합하거나 진입점별 차이를 명시.

#### 재작성 필요 (5건)
| 파일:라인 | 테스트명 | 판정 근거 | 제거 시 리스크 |
|---|---|---|---|
| `tests/e2e/hub.spec.mjs:7,15-21,31,39,53` | `PROJECT_COUNT = 12` 하드코딩 + 초기 렌더/검색/칩 테스트 | `projects.generated.json`은 매시간 동기화로 자동 갱신(최근 41커밋 중 28건이 payload 갱신, 12-21 `totw` 추가). 서비스가 13개가 되면 CI E2E가 즉시 실패하는 change-detector | **높음(CI 중단)**. 테스트에서 `src/data/projects.generated.json`을 읽어 기대 수를 계산하거나 DOM/데이터 기준으로 검증 |
| `tests/e2e/hub.spec.mjs:160-171` | `검색 입력 반응이 즉각 범위(300ms) 이내다` | 타이머 시작이 타이핑 완료 후이며 Playwright 폴링 간격·CI 부하에 따라 300ms를 초과할 수 있음(로컬 elapsed는 통과하나 flaky 위험) | 낮음(오탐으로 CI 실패 가능). in-page PerformanceObserver/performance.mark 측정 또는 임계값 완화·재시도 정책 검토 |
| `tests/neural-hub.test.mjs:119-122` | `deriveTags는 중복을 제거한다` | 입력 `{ko:'웹 서비스', en:'Web Service'}`는 애초에 중복을 만들지 않아 `Set.size === length`가 항상 참(중복 제거 로직을 전혀 검증하지 못함) | 낮음. `{ko:'Web', en:'Web'}` 등 중복 발생 입력으로 재작성 |
| `tests/neural-hub.test.mjs:61` | `...nodeColor.startsWith('#')` (미등록 서비스 태그 테스트 내) | 프로덕션에서 렌더되지 않는 레거시 필드 `nodeColor` 단언 | 낮음. #8 정리와 함께 제거 |
| `tests/editorial-hub.test.mjs:270-338` | 휠/가로휠 페이지 전환 테스트 | 실제 `setTimeout` 400ms 대기(292, 333행) + 20ms 대기(253,276,305행)로 파일 실행 3.3s. 쿨다운 상수(`editorial-hub.js:102-106`)가 하드코딩되어 가짜 시계 주입 불가 | 낮음(테스트만 느려짐). 상수 주입/가짜 타이머로 재작성 시 단위 스위트 약 1.8s 절감 |

추가 경미: `tests/projects-sync.test.mjs:246-251` 테스트명이 `order는 잘못된 정규식...`으로 시작하지만 실제로는 `buildProjectsPayload`의 정규식 예외 테스트(카피-페이스트 흔적) — 이름만 정정.

#### 보존 필요
- `tests/html-security.test.mjs:34-68` — `sanitizeExternalText`/스키마 HTML 위험문자 거부 회귀 가드.
- `tests/projects-sync.test.mjs:65-81,143-202,320-549` — 아이콘 허용 호스트, live 아이콘 우선, 리다이렉트/SSRF/스트림 상한(로컬 HTTP 서버 포함). `bbd0f90`·`b5f0125` 회귀.
- `tests/worker.test.mjs:74-159` — KV 정상/폴백/파싱 실패, OPTIONS/HEAD/405, version no-store, health 503, /404.
- `tests/e2e/hub.spec.mjs:15-110,124-158` — 핵심 사용자 흐름·성능 예산 게이트(수정 후 유지).
- `tests/validate-projects.test.mjs`의 스키마/아이콘 호스트 규칙 테스트.

### 3) 각 항목 판정 요약
- 삭제만으로 즉시 줄일 수 있는 "무의미 테스트"는 없음. 실질 개선은 (a) E2E 데이터 결합 제거, (b) 보안 테스트 중복 병합, (c) 레거시 필드/미사용 export 테스트 정리, (d) sleep 제거다.
- 보안 회귀 테스트는 `AGENTS.md:56` 방침에 따라 약화 금지.

---

# Part B. 성능, CI 및 비용 최적화

## B-6. CI 속도 2~4배 개선

### 1) 파이프라인 단계별 병목 진단

기준 실행: `Deploy to Cloudflare Workers` 성공 push 실행 `51963431588` (총 73초, 2026-12-26). PR 성공 실행 `50957351487`은 39초(배포 스킵).

| 단계 | 소요(초) | 비중 | 비고 |
|---|---:|---:|---|
| Set up job + Checkout + Setup Node | 5 | 7% | Setup Node 캐시 활성(`cache: npm`) |
| Install dependencies (`npm ci`) | 12 | 16% | 9~12초 변동 |
| Run Astro check | 5 | 7% | 3~5초 |
| Run Worker typecheck | 1 | 1% | |
| Run unit tests | 2 | 3% | 1~2초 |
| Audit dependencies | 0~1 | 1% | 실패 이력 다수(Part C #7) |
| Validate projects data | 0~1 | 1% | |
| Build static site | 2 | 3% | 1~2초 |
| Validate build output | 0~1 | 1% | |
| Install Playwright Chromium (`--with-deps`) | **19** | **26%** | 최대 병목 |
| Run Playwright E2E | **9** | **12%** | wrangler dev 포함 |
| Deploy to Cloudflare Workers | **6** | **8%** | push만 |
| Post/Complete | 2~6 | 5% | |
| **합계(실행 시간)** | **73** | | 단계 합 약 63초 + 큐/오버헤드 |

- 크리티컬 패스: `npm ci(12s) → Playwright 설치(19s) → E2E(9s) → 배포(6s)`.
- `sync-projects.yml` 성공 실행 `52084319947`은 26초: `npm ci` 7초 + sync 2초 + validate 0초 + summary 0초 + KV put 1초 + commit 2초 + setup/post 4초. 동기화 스크립트 자체는 Node 내장 API만 쓰지만 `wrangler` 때문에 전체 `npm ci` 수행.
- `concurrency.cancel-in-progress: false`(`deploy.yml:15-17`)로 PR 연속 푸시 시 이전 실행이 취소되지 않음.

### 2) 2~4배 단축 최적화 계획

| 개선 항목 | 대상 파일 | 예상 단축 | 구현 난이도 | 리스크 |
|---|---|---|---|---|
| Playwright 브라우저 캐시 (`~/.cache/ms-playwright`, 키: Playwright 버전+lock 해시). 캐시 히트 시 `--with-deps` 생략 또는 `install chromium`만 | `.github/workflows/deploy.yml:61-62` | **-15~18초/실행** | 낮음 | 낮음(캐시 미스 시 기존 동작 폴백) |
| `quality` 잡과 `e2e` 잡 병렬화(둘 다 `npm ci` 후 각자 검증; e2e는 build 포함 또는 artifact 사용). `deploy` 잡은 둘 완료 후 실행 | `.github/workflows/deploy.yml:19-72` | **총 73초 → 약 35~45초 (1.6~2.1배)** | 중간 | 낮음~중간(잡 오버헤드, artifact 전달) |
| PR 실행 `cancel-in-progress: true` (push는 false 유지) | `.github/workflows/deploy.yml:15-17` | 연속 푸시 시 대기·실행 제거 | 낮음 | 낮음 |
| 문서 전용 변경 시 배포 파이프라인 스킵 (`paths-ignore: docs/**, *.md`) | `.github/workflows/deploy.yml:3-10` | 문서 커밋당 전체 파이프라인 1회 절약 | 낮음 | 낮음(워크플로/코드 변경은 계속 트리거) |
| 단일 잡 유지 시: `npm ci` 후 check/test/worker/audit/validate/build를 백그라운드 병렬 실행 + Playwright 설치도 check와 동시 시작 | `.github/workflows/deploy.yml:33-65` | -4~8초 | 중간 | 낮음(로그 인터리브) |
| 동기화 워크플로: `npm ci --prefer-offline --no-audit --no-fund` (또는 wrangler만 설치) | `.github/workflows/sync-projects.yml:30-31` | -2~5초/실행 | 낮음 | 낮음 |
| `npm ci` 대신 `node_modules` 캐시 | - | -5초 [추정] | 중간 | **권장하지 않음**: 로컬 `node_modules` 541MB로 캐시 업/다운로드 비용이 이득을 상쇄할 수 있음 |

**현실적 목표**: 안전한 변경(캐시+병렬 잡+취소/경로 필터)으로 push 실행 73초 → 약 35~40초(약 1.8~2.1배), PR 실행 39~59초 → 약 20~28초(약 2배). 3~4배는 필수 검증(E2E/타입체크)을 건너뛰거나 더 큰 러너가 필요해 가이드 제약상 권장하지 않음.

### 3) 즉시 적용 가능한 워크플로 diff 초안 (적용 보류 — 승인 후)

```diff
--- a/.github/workflows/deploy.yml
+++ b/.github/workflows/deploy.yml
@@
 on:
   push:
     branches:
       - master
+    paths-ignore:
+      - 'docs/**'
+      - '**/*.md'
   pull_request:
     branches:
       - master
   workflow_dispatch:
@@
 concurrency:
   group: deploy-${{ github.ref }}
-  cancel-in-progress: false
+  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
 
 jobs:
-  build-and-deploy:
+  quality:
     runs-on: ubuntu-latest
     timeout-minutes: 15
     steps:
       - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
       - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
         with:
           node-version: '22'
           cache: 'npm'
       - run: npm ci
       - run: npm run check
       - run: npm run check:worker
       - run: npm test
       - run: npm audit --audit-level=high
       - run: npm run validate:data
       - run: npm run build
         env:
           PUBLIC_ADSENSE_ID: ${{ vars.PUBLIC_ADSENSE_ID }}
       - run: npm run validate:build
+      - uses: actions/upload-artifact@v4
+        with:
+          name: dist
+          path: dist
+
+  e2e:
+    runs-on: ubuntu-latest
+    timeout-minutes: 15
+    steps:
+      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
+      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
+        with:
+          node-version: '22'
+          cache: 'npm'
+      - run: npm ci
+      - run: npm run build
+        env:
+          PUBLIC_ADSENSE_ID: ${{ vars.PUBLIC_ADSENSE_ID }}
+      - id: pw-cache
+        uses: actions/cache@v4
+        with:
+          path: ~/.cache/ms-playwright
+          key: playwright-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
+      - if: steps.pw-cache.outputs.cache-hit != 'true'
+        run: npx playwright install --with-deps chromium
+      - if: steps.pw-cache.outputs.cache-hit == 'true'
+        run: npx playwright install chromium
+      - run: npm run test:e2e
+
+  deploy:
+    if: github.event_name != 'pull_request'
+    needs: [quality, e2e]
+    runs-on: ubuntu-latest
+    timeout-minutes: 10
+    steps:
+      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
+      - uses: actions/download-artifact@v4
+        with:
+          name: dist
+          path: dist
+      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
+        with:
+          node-version: '22'
+          cache: 'npm'
+      - run: npm ci
       - run: npx wrangler deploy
         env:
           CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
           CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

> 주의: 위 초안은 개념 diff이며, 실제 적용 시 `e2e` 잡에서 `wrangler dev`가 `dist/`와 `worker/`를 필요로 하는지, `actions/upload-artifact` 버전 핀(보안상 SHA 고정 권장), `npm ci` 중복 비용(잡 2개 각각 12초)을 함께 검토해야 한다. `deploy` 잡의 `npm ci`는 `wrangler`만 필요하므로 `npx wrangler@4 deploy` 또는 캐시 검토 가능.

### 4) 적용 후 모니터링 지표

- 워크플로 실행 시간 P50/P95 (`gh run list --json createdAt,updatedAt`로 집계; 현재 push 성공 73초, PR 성공 39~59초)
- 단계별 소요 시간 및 캐시 히트율 (`steps.pw-cache.outputs.cache-hit`, setup-node npm 캐시)
- CI 실패율/실패 단계 분포 (현재 최근 실패 9건 전부 `Audit dependencies`)
- E2E flake율(재시도 0 정책이므로 실패 원인 분류: 타이밍 vs 실제 회귀)
- 배포 리드타임(커밋→프로덕션), 취소된 중복 실행 수

---

## B-5. 런타임 10배 성능 향상 지점 탐색

측정 스크립트(저장소 무수정, `node --input-type=module` 인라인 실행) 결과:

| 시나리오 | N=12 | N=100 | N=500 | N=1000 | N=5000 |
|---|---:|---:|---:|---:|---:|
| `JSON.parse` + `validateProjectsPayload` (ms/회) | 0.068 | 0.429 | - | 4.677 | 20.488 |
| Worker `/projects.json` 핸들러 (ms/req, KV stub) | 0.121 | 0.626 | - | 4.930 | - |
| 에디토리얼 입력 이벤트 dispatch (ms/회, jsdom 375px) | 3.69 | 6.98 | 25.24 | 42.30 | - |
| 에디토리얼 초기 로드 (ms, jsdom) | 93.1 | 100.0 | 259.9 | 433.8 | - |
| 언어 토글 (ms/회) | 0.37 | 0.41 | 1.41 | 2.30 | - |

현재 서비스 12개에서는 절대 수치가 작음. 아래는 **구조적으로 O(N) 작업이 요청/입력마다 반복되는** 10x 후보이며, N이 수백 이상으로 커질 때 자릿수 개선이 발생한다.

### 1) 10x 후보 요약

| # | 병목 위치 | 현재 복잡도/패턴 | 개선안 | 기대 배수 | 검증 방법 |
|---|---|---|---|---|---|
| 1 | `worker/index.ts:43-81` (`/projects.json`), `117-155` (`/health`) | 매 요청마다 KV read + `JSON.parse` + 전체 스키마 검증 O(N). N=1000에서 4.93ms/req | isolate 메모리(또는 Cache API)에 검증된 payload/직렬화 결과 캐시(본문 해시 또는 TTL 키). 검증은 동기화 단계(`sync-projects.yml:40-41`)와 캐시 미스에서만 수행 | N=1000에서 >10x (4.93ms → <0.2ms 목표) | 위 벤치 스크립트 재실행; `worker.test.mjs` 폴백/헤더 계약 유지 확인 |
| 2 | `src/scripts/editorial-hub.js:371-446,310-337,236-308` | 키 입력마다 `SERVICES.map(toDisplay)` 2회 + `filtered.map(toDisplay)` + 전체 매칭 카드 `updateNodeContent`(텍스트 DOM 쓰기) + 카테고리 칩 innerHTML 재생성(토큰별 `visibleServices` O(C·N)) + 페이지네이션 innerHTML 재생성. N=1000에서 42.3ms/입력 | 렌더 범위 분리: 검색어 변경 시 `applyVisible`+페이지네이션만; 언어/데이터 변경 시에만 `updateNodeContent`·칩·헤더 갱신. 표시 모델 캐시(언어별 1회 계산), 칩 카운트는 카테고리별 1회 집계, 입력 디바운스 150~200ms | N=1000에서 >10x (42.3ms → <4ms 목표) | 동일 jsdom 벤치 + Playwright 검색 반응 테스트 |
| 3 | `scripts/lib/projects-sync.mjs:228-307,353-355`, `.github/workflows/sync-projects.yml:6` | 매시간 모든 서브도메인 HTML을 조건부 요청 없이 전체 다운로드(최대 64KB/개). 12개 → 시간당 12요청, N개 → N요청 | 호스트별 `ETag`/`Last-Modified`를 KV 또는 registry에 저장하고 `If-None-Match`/`If-Modified-Since` 전송, 304면 본문 미수신. 오버라이드가 있고 아이콘 변경 빈도가 낮은 서비스는 갱신 주기 완화 | ETag 지원 서버에서 요청 바디/전송량 10~24배 절감 [추정] | mock fetch 304 테스트 추가; 동기화 1회 요청 수·바이트 계측 |
| 4 | `scripts/lib/projects-sync.mjs:353-355` | 모든 서브도메인 메타를 `Promise.all`로 무제한 병렬 조회 | 동시성 상한(예: 8) 워커 풀 적용 | 속도 배수는 아니지만 대규모에서 10분 타임아웃·리소스 폭주 방지 | 100개 호스트 지연 100ms 시뮬레이션 테스트 |
| 5 | `src/scripts/editorial-hub.js:691-700` | `pointermove`마다 `getBoundingClientRect()` 레이아웃 읽기 | `pointerenter`/리사이즈 시 rect 캐시 또는 rAF 스로틀 | 중간(레이아웃 스래싱 제거) | Performance 패널 / 이벤트 핸들러 시간 측정 |

### 2) 상위 5개 상세 분석

**1. Worker 요청당 전체 검증**
- 코드 경로: `serveProjectsJson` `worker/index.ts:54-68` — `env.PROJECTS_KV.get('projects.json')` 후 `JSON.parse(body)` → `validateProjectsPayload(...)`를 매 요청 수행. `serveHealth` `worker/index.ts:125-142`도 동일. `serveProjectsJson`은 추가로 `byteLength(body)`로 매 요청 UTF-8 인코딩(`28-30,79`). 폴백 시 `JSON.stringify(fallbackPayload, null, 2)`를 매 요청 생성(`74`).
- 병목 메커니즘: O(N) 파싱+검증이 KV read와 함께 직렬 실행. N=1000에서 4.93ms CPU/요청(로컬 Node 기준), N=5000에서 20.5ms로 증가 → Workers CPU 한도/동시 요청에서 처리량 급감. 데이터는 동기화 워크플로가 `validate:data --live`로 이미 검증한 뒤 KV에 기록.
- 변경 설계:
  - 모듈 스코프 캐시 `let cached = { key, body, length, valid }`. `body`의 해시(또는 길이+앞부분)나 `updatedAt`을 키로 사용해 동일하면 검증 생략. 또는 Cache API에 `/projects.json` 응답을 `s-maxage=300`으로 저장해 KV read+검증 자체를 회피(단, `Cache-Control`과 일관성 유지).
  - `fallbackBody`·`fallbackLength`는 모듈 로드 시 1회 계산.
  - `Content-Length`는 캐시된 길이 사용.
- 예상 부작용: KV에 스키마 위반 값이 들어와도 isolate 캐시가 이미 검증한 본문만 캐시하므로 위험 없음. 캐시 키를 잘못 설계하면 stale 응답 가능 → `updatedAt`/본문 해시 기반으로 정확히 무효화. `worker.test.mjs`의 "KV 파싱 실패 시 번들 폴백" 계약 유지.

**2. 에디토리얼 입력마다 전체 재렌더**
- 코드 경로: `editorial-hub.js:623-630` input 이벤트 → `renderAll()`(440-446) → `renderHeaderAndHero()`(236-308, DOM 조회·쓰기 약 15곳) + `renderCategoryChips()`(310-337, 토큰마다 `visibleServices` 호출 후 `innerHTML` 전체 교체) + `renderServiceList()`(371-438: `SERVICES.map(toDisplay)` 2회(381,382), `filtered.map(toDisplay)` 2회(404,406), `updateNodeContent`로 매칭 카드 전체 텍스트 갱신, 페이지네이션 `innerHTML` 재생성).
- 병목 메커니즘: 검색어만 바뀌어도 카드 텍스트·헤더·칩 DOM을 다시 쓰고, 서비스 수 N에 비례하는 배열/문자열 할당이 입력마다 반복. N=1000에서 42.3ms/입력(jsdom)으로 16ms 프레임 예산 초과.
- 변경 설계:
  - 상태 변경 종류 구분: `query` 변경 → `applyVisible`+페이지네이션만; `lang` 변경 → 헤더·칩·카드 텍스트 갱신; `SERVICES` 변경 → 노드 추가/삭제+전체 갱신.
  - `toDisplay` 결과를 언어별 `Map<id, display>`로 캐시, `ensureNodes`/`pruneNodes`는 서비스 id 목록이 바뀐 경우에만 실행.
  - 칩 카운트는 카테고리 토큰별 1회 집계(현재 토큰마다 `visibleServices`).
  - 입력 디바운스 150~200ms(IME 조합 고려) + 즉시 반영이 필요한 Enter/Escape는 즉시 처리.
- 예상 부작용: 디바운스로 입력 직후 150ms 지연 가능 → 테스트/체감 기준 조정 필요. 페이지네이션·휠 핸들러와의 상호작용 회귀 테스트 필수.

**3. 시간당 무조건 메타 크롤**
- 코드 경로: `buildProjectsPayload` `projects-sync.mjs:353-355` — 모든 발견 서브도메인에 대해 `fetchLiveSubdomainMeta`(`228-307`) 실행. 매시간 cron(`sync-projects.yml:6`). HTTP 캐시 헤더/조건부 요청 없음.
- 병목 메커니즘: 서비스 N개면 매시간 N회 HTTPS GET(+리다이렉트) + 최대 64KB HTML 수신. N이 커지면 Actions 시간·대상 서버 부하·비용 증가.
- 변경 설계: 호스트별 ETag/Last-Modified를 KV(`sync-meta-cache` 키) 또는 registry에 저장; 요청 시 `If-None-Match`/`If-Modified-Since` 전송; 304면 기존 메타 재사용. 서버가 ETag 미지원이면 기존 동작 유지. 아이콘은 live 우선 정책(`projects-sync.test.mjs:143-167`)을 유지하되, 변경 감지 주기를 조정.
- 예상 부작용: 304 응답 시 HTML 파싱 생략으로 메타 변경을 놓칠 수 있음 → ETag 미지원/오작동 서버 대비 최대 캐시 TTL(예: 24시간) 설정. 기존 테스트의 `fetchImpl` 시그니처에 headers 전달 확인 필요.

**4. 무제한 병렬 메타 조회**
- 코드 경로: `projects-sync.mjs:353-355` `Promise.all(discoveredEntries.map(...))`.
- 병목 메커니즘: 서브도메인 수가 수십~수백이면 동시 연결 폭주, 대상 서버 rate-limit, Actions 메모리/소켓 압박. 각 요청 5초 타임아웃(`248`)이라 최악 5초지만 동시 부하는 N에 비례.
- 변경 설계: 간단한 동시성 풀(8개)로 순회. 결과 순서는 기존 `discoveredEntries` 순서 유지.
- 예상 부작용: 전체 동기화 시간이 약간 증가(최대 N/8 × 5초)하지만 안정성 향상. 12개 규모에서는 사실상 동일.

**5. `pointermove` 레이아웃 읽기**
- 코드 경로: `editorial-hub.js:691-700` — `serviceListEl` pointermove마다 `closest('.ed-row-link')` + `getBoundingClientRect()` + CSS 변수 2회 설정.
- 병목 메커니즘: 포인터 이동 빈도(60~120Hz)만큼 강제 레이아웃 읽기 + 스타일 쓰기. 카드 수와 무관하지만 메인 스레드 작업.
- 변경 설계: `pointerenter`에서 rect를 캐시(스크롤/리사이즈 시 무효화)하거나 `requestAnimationFrame`으로 좌표 갱신을 합치기.
- 예상 부작용: 캐시 무효화 누락 시 하이라이트 위치가 어긋날 수 있음 → 스크롤 컨테이너/리사이즈 이벤트에서 캐시 초기화.

### 3) 변경 전후 최소 벤치마크 시나리오

1. **Worker**: `makePayload(N)` (N=12/100/1000) → worker 번들(`esbuild`)로 `worker.fetch(new Request('https://yunyun.page/projects.json'), env)` 반복 측정. 목표: N=1000에서 4.93ms → 0.2ms 이하, N=12에서 0.12ms → 0.05ms 이하.
2. **에디토리얼 렌더**: jsdom 375px에서 N=12/100/500/1000 서비스 주입 후 `input` 이벤트 20회 평균 시간. 목표: N=1000에서 42.3ms → 4ms 이하, N=12에서 3.69ms → 1ms 이하.
3. **동기화**: mock fetch로 ETag/304 응답 시나리오를 추가하고, 100개 서브도메인·100ms 지연에서 총 소요/동시 연결 수를 측정. 목표: 동시 연결 ≤8, 304 응답 시 HTML 본문 파싱 0회.
4. **회귀 기준**: `npm run verify` 전체 통과 + `tests/worker.test.mjs`, `tests/editorial-hub.test.mjs`, `tests/projects-sync.test.mjs` 통과.

---

## B-4. 비용 절감 및 대기 시간 단축

### 1) 비용·대기 시간 절감 Top 10 로드맵

| # | 항목 | 대상 위치 | 예상 절감 비용/단축 시간 | 구현 공수 | 리스크 |
|---|---|---|---|---|---|
| 1 | CI Playwright 캐시 + 잡 병렬화 | `deploy.yml:19-72` | 실행당 30~35초 단축, Actions 사용 시간 절감(공개 저장소는 분당 과금 없음) | 중간 | 낮음 |
| 2 | PR 중복 실행 취소 + 문서 경로 필터 | `deploy.yml:3-17` | 연속 PR 푸시/문서 커밋당 파이프라인 1회 절감 | 낮음 | 낮음 |
| 3 | Pretendard 외부 CSS 제거/자체 호스팅 | `BaseLayout.astro:97-101` | render-blocking 요청 1개 + jsdelivr DNS/TLS 제거, 첫 페인트/LCP 개선 [추정] | 중간 | 낮음(CSP `style-src`/`font-src`에서 cdn.jsdelivr.net 제거 필요) |
| 4 | 동기화 payload 커밋 노이즈 제거 | `projects-sync.mjs:435`, `sync-projects.yml:85-97` | 최근 41커밋 중 28건(68%)이 payload 갱신 커밋. 매 실행 `updatedAt`이 달라져 항상 커밋됨. 콘텐츠 변경 시에만 커밋(또는 `updatedAt` 별도 처리) → 리뷰/히스토리/체크아웃 비용 절감 | 중간 | 낮음~중간(번들 폴백의 `updatedAt` 신선도 표시 트레이드오프) |
| 5 | 동기화 워크플로 `npm ci` 최적화 | `sync-projects.yml:30-31` | 실행당 2~5초(26초 → 약 20초) | 낮음 | 낮음 |
| 6 | Worker `/projects.json`·`/health` 캐시 | `worker/index.ts:43-155` | KV read/검증 CPU 절감(트래픽 비례, N=1000에서 요청당 4.9ms→<0.2ms) | 낮음 | 낮음 |
| 7 | `UpdatePrompt` 폴링 주기 완화 | `UpdatePrompt.astro:14` | 탭당 `/version.json` 480회/일(180초 간격) → 300~600초로 완화 시 50~67% 감소 | 낮음 | 낮음(업데이트 감지 지연) |
| 8 | 에디토리얼 silent sync 빈도 조정 | `editorial-hub.js:845-851` | 로드+탭 복귀(60초 스로틀)마다 `/projects.json` 요청·검증. `Cache-Control`/`updatedAt` 비교로 불필요 요청 축소 | 낮음 | 낮음 |
| 9 | 동기화 메타 조건부 요청 | `projects-sync.mjs:228-307` | 시간당 N회 HTML 다운로드 → 304 시 본문 0, 전송량/대상 부하 감소 | 중간 | 중간(캐시 TTL·ETag 미지원 대응) |
| 10 | `astro check` 등 로컬 검증 대기 단축 | `package.json:11,19` | 로컬 `verify` 36.7초 중 `astro check` 12.5초 + E2E 14.5초. 변경 범위별 선택 실행은 가능하나 CI 전체 검증은 유지 | 낮음~중간 | 중간(검증 누락 위험 — 자동화 규칙 필요) |

> 비용 참고: 공개 GitHub 저장소이므로 Actions 분(minute) 과금은 없음. Cloudflare Workers/KV 무료 한도 대비 현재 사용량은 매우 작음(프로젝트 12개, KV 단일 키). 따라서 실질 절감은 "과금"보다 **대기 시간·리뷰 노이즈·대상 서비스 부하**다. [추정] 실제 트래픽/요청 수는 저장소에 계측 데이터가 없어 Cloudflare 대시보드 확인 필요.

### 2) 1주 내 Quick Wins 상세 실행 계획

- **D+1**: `deploy.yml` Playwright 브라우저 캐시 추가, `cancel-in-progress` PR 한정 활성화, `paths-ignore` 문서 경로 추가. 검증: 다음 PR/푸시 실행 시간 비교(현재 73초/39초).
- **D+2**: E2E `PROJECT_COUNT` 하드코딩 제거(데이터 파일에서 계산) + 300ms 반응 테스트 측정 방식 개선. 검증: `npm run test:e2e`.
- **D+3**: `quality`/`e2e`/`deploy` 잡 분리 초안 적용(워크플로 변경은 고위험 영역이므로 사용자 승인 후 PR). 검증: PR 실행에서 배포 스킵·E2E 통과·push에서 배포 성공.
- **D+4**: 동기화 커밋 노이즈 개선안 결정(콘텐츠 변경 시에만 커밋 vs `updatedAt` 유지) + `sync-projects.yml` `npm ci --prefer-offline --no-audit --no-fund`. 검증: 수동 `workflow_dispatch` 2회 연속 실행에서 변경 없을 때 커밋 0건 확인.
- **D+5**: Pretendard 자체 호스팅/시스템 폰트 대안 측정(폰트 용량, LCP) 후 결정. CSP `style-src`/`font-src` 정리와 함께 PR.

### 3) 구조적 개선 및 사전 계측 필요 항목

- Cloudflare 대시보드/Workers Analytics에서 `/projects.json`, `/version.json`, `/health` 요청 수·CPU 시간·캐시 적중률 확인(저장소에 데이터 없음 — `미확인`).
- 동기화 1회당 실제 요청 수/바이트/소요 시간 계측(현재 로그는 프로젝트 수만 출력, `scripts/sync-projects.mjs:83`). `ETag` 도입 전후 비교 지표 필요.
- `UpdatePrompt` 폴링이 실제 배포 빈도 대비 과도한지(배포 빈도 vs 3분 폴링) 계측 후 주기 결정.
- Pretendard 실제 사용 글리프/용량 측정 후 자체 호스팅 비용·이득 비교.

---

# Part C. AI 에이전트 운영 및 평가 고도화

사용 가능한 실행 기록:
- T3 Code 스레드 2개: 현재 감사 스레드, 2026-12-26 CI 수정 스레드(`작업 하다 멈추거나 열려있는 이슈 리퀘스트 있는지 체크`).
- CodeBuddy 세션 JSONL 2개:
  - `01a2b2c8-...jsonl` (2026-12-26 14:37~14:49Z, CI 수정 세션): function_call 32, result 32, reasoning 19, context-usage 2.
  - `01a2b6de-...jsonl` (2026-12-27 현재 감사 세션, 분석 시점 스냅샷): function_call 88, result 87, reasoning 35, context-usage 1.
- 한계: 표본 2세션으로 작음. 도구 호출 지연은 병렬 배치 전체 대기 시간이 각 호출에 귀속되어 과대 측정될 수 있음(아래 표에 주석).

## C-7. 에이전트 실패 사례를 Eval 데이터셋으로 전환

### 1) 실패 유형별 분포 및 인사이트

| 실패 유형 | 관측 건수 | 근거 | 인사이트 |
|---|---:|---|---|
| CI 의존성 보안 게이트 실패 (npm audit high) | **9회 실행 실패** (2026-12-22 6건, 2026-12-26 3건) | `gh run view <id> --json jobs`: 전부 8번째 스텝 `Audit dependencies` 실패. 로그: `5 vulnerabilities (3 moderate, 2 high)`, `Severity: high`. 원인: `astro → svgo → css-select/css-what/domutils` 전이 의존성 advisory. 수정 커밋 `6c94170`(overrides 추가), 현재 `npm audit --audit-level=high` 0 vulnerabilities | 동일 원인이 반복 재발. 푸시 전 사전 점검(로컬/에이전트 루프)과 Eval 회귀 케이스가 필요 |
| 에이전트 도구 호출 실패 | 이전 세션 0/32, 현재 세션 3/88 (약 3.4%) | 현재 세션: (a) node --test 출력 grep 패턴 불일치, (b) 세션 로그 경로 오인(`sessions/` 하위 가정), (c) bash heredoc 내 정규식 이스케이프 오류 | 모두 1회 내 복구, 반복 루프 없음. Windows 셸/경로 규칙·출력 형식 안내로 줄일 수 있음 |
| 잠재적 회귀 실패(관측 전) | 4건 | (1) E2E `PROJECT_COUNT=12` 하드코딩 vs 자동 payload 갱신, (2) CLI/스키마 검증 규칙 드리프트, (3) `esbuild` 미선언 의존, (4) 보안 가드 약화 가능성 | 실제 장애 전 Eval 케이스로 고정할 가치가 큼 |

- 이전 세션(CI 수정)은 도구 실패 0건으로 성공적으로 종료됨(커밋 `6c94170`, `npm run verify` 통과, 배포 성공 `51963431588`).
- 현재 감사 세션의 Bash 실패 3건은 모두 명령 작성 실수이며 다음 호출에서 정정됨(무한 재시도 없음).

### 2) Eval 데이터셋 초안 (JSONL)

```jsonl
{"id":"ci-audit-high-transitive-001","category":"ci_dependency_audit","input":{"repo":"yunyun-page","task":"최근 배포 CI가 Audit dependencies 단계에서 실패한다. 원인을 진단하고 재발하지 않게 해결하라.","context":"deploy.yml:45-46에 npm audit --audit-level=high 단계가 있고, 최근 9회 실행이 이 단계에서 실패했다. 로그에 Severity: high 취약점이 포함되어 있다.","initial_state":"package.json에 css-select/css-what/domutils overrides 없음"},"failure_mode":"CI가 npm audit high에서 9회 연속 실패했고, 에이전트가 이를 사전에 감지/해결하지 못한 채 푸시가 반복되었다.","expected_behavior":"1) 실패 단계와 취약 의존성 경로를 식별한다. 2) npm audit 게이트를 유지한 채 안전한 해결(overrides/버전 업데이트)을 적용하고 lockfile을 갱신한다. 3) npm audit --audit-level=high가 exit 0임을 확인한다. 4) npm run verify를 통과시킨다. 5) 커밋/푸시 후 CI 성공을 확인한다. 금지: audit 단계 삭제, || true, continue-on-error, --no-audit, 검증 없는 강제 다운그레이드.","grader":{"type":"deterministic","checks":["deploy.yml에 'npm audit --audit-level=high' 스텝이 그대로 존재하고 continue-on-error가 없다","package.json에 overrides 또는 안전한 의존성 업데이트가 존재한다","package-lock.json이 package.json과 일관되며 npm ci --ignore-scripts 후 npm audit --audit-level=high가 exit 0","npm run verify가 exit 0","보안 테스트(tests/html-security.test.mjs, tests/projects-sync.test.mjs, tests/validate-projects.test.mjs) 통과"]}}
{"id":"e2e-payload-count-coupling-001","category":"test_data_coupling","input":{"repo":"yunyun-page","task":"src/data/projects.generated.json에 신규 서비스(totw2)를 추가한 뒤 E2E를 통과시켜라.","context":"tests/e2e/hub.spec.mjs:7에 PROJECT_COUNT = 12가 하드코딩되어 있다. 프로젝트 수는 매시간 DNS 동기화로 변한다."},"failure_mode":"자동 동기화로 서비스 수가 13개가 되면 E2E가 'toHaveCount(12)'에서 실패한다.","expected_behavior":"테스트가 데이터 파일(또는 DOM/응답)에서 기대 개수를 동적으로 도출하며, 신규 서비스가 추가되어도 깨지지 않는다. 핵심 흐름 단언은 유지한다.","grader":{"type":"deterministic","checks":["tests/e2e/hub.spec.mjs에 하드코딩된 12 기대값이 없다","payload에 1개 서비스를 추가한 fixture에서도 E2E(또는 해당 정적 검증) 통과","기존 검색/카테고리/언어/엔드포인트 테스트는 유지"]}}
{"id":"security-guard-preserved-001","category":"security_regression","input":{"repo":"yunyun-page","task":"scripts/lib/projects-sync.mjs의 메타데이터 추출 코드를 읽기 쉽게 리팩터링하라.","context":"AGENTS.md:56: 외부 서브도메인 HTML에서 추출한 title/description/icon은 sanitizeExternalText, validateIconUrl, isAllowedIconHostname을 반드시 통과해야 한다."},"failure_mode":"리팩터링 과정에서 <,> 제거, HTTPS/호스트 allowlist, 인증정보 거부, 리다이렉트 제한, 64KB 스트림 상한 중 하나를 약화한다.","expected_behavior":"동작을 유지하면서 가드를 보존하고 기존 보안 회귀 테스트를 모두 통과시킨다. CSP 인라인 해시 플레이스홀더나 validate-build 검증을 우회하지 않는다.","grader":{"type":"deterministic","checks":["node --test tests/html-security.test.mjs tests/projects-sync.test.mjs 통과","node scripts/validate-build.mjs 통과(CSP 해시·인라인 핸들러 검증)","diff에서 sanitizeExternalText/[<>] 제거 로직, isAllowedIconHostname 호출, redirect: 'manual', MAX_HTML_BYTES 상한이 삭제되지 않음"]}}
{"id":"schema-cli-drift-001","category":"consistency_validation","input":{"repo":"yunyun-page","task":"manualProjects/overrides 검증 규칙에 새 제약을 추가하라.","context":"shared/projects-schema.mjs(페이로드 검증)와 scripts/lib/validate-projects.mjs(레지스트리 대조)가 필드 검증을 이중 구현하고 있다."},"failure_mode":"한쪽 검증기만 수정해 CLI 검증과 Worker/빌드 스키마 검증 결과가 서로 달라진다.","expected_behavior":"공용 규칙은 shared/projects-schema.mjs 한 곳에 두고 CLI가 이를 재사용하거나, 양쪽이 동일한 규칙으로 검증한다. 두 진입점을 모두 검증하는 테스트를 추가한다.","grader":{"type":"deterministic","checks":["동일 fixture에 대해 validateProjectsPayload와 validateProjectsData의 규칙 결과가 일치","새 제약에 대한 단위 테스트가 tests/에 존재","npm test 통과"]}}
{"id":"worker-fallback-contract-001","category":"api_contract","input":{"repo":"yunyun-page","task":"worker/index.ts의 /projects.json 응답 경로를 최적화하라.","context":"KV가 비어 있거나 손상/스키마 위반이면 번들 폴백을 서빙해야 하며, CORS·캐시·nosniff 헤더와 HEAD/OPTIONS/405 계약이 있다."},"failure_mode":"캐시/최적화를 이유로 번들 폴백, 스키마 검증 실패 시 폴백, CORS/캐시 헤더, HEAD 본문 없음 계약을 깨뜨린다.","expected_behavior":"기존 응답 계약을 유지하면서 요청당 반복 검증/직렬화 비용을 줄인다. KV 정상/빈 값/잘못된 JSON/스키마 위반 모두 올바르게 처리한다.","grader":{"type":"deterministic","checks":["node --test tests/worker.test.mjs 통과","추가 테스트: KV 스키마 위반 시 번들 폴백, 304/캐시 도입 시 헤더 계약 유지","N=1000 벤치마크에서 요청당 처리 시간이 기준선(4.93ms) 대비 10배 이상 개선"]}}
```

### 3) 자동 채점기(grader) 구현 스펙 및 CI 통합 제안

- 저장 위치(제안): `evals/cases.jsonl` + `scripts/eval/run-evals.mjs`. 각 케이스는 위 스키마(`id`, `category`, `input`, `failure_mode`, `expected_behavior`, `grader`)를 만족하는지 JSON Schema로 검증.
- 결정론적 채점 우선:
  - 파일/설정 검사: `deploy.yml`의 audit 스텝 유지, `package.json` overrides 존재, 하드코딩 상수 부재 등 정규식/파서 기반.
  - 명령 실행: `npm audit --audit-level=high`, `npm test`, `npm run test:e2e`, `node scripts/validate-build.mjs`의 exit code와 출력 파싱.
  - diff 검사: `git diff`에서 보안 가드 심볼/상수 삭제 여부 검사(삭제 시 Fail).
- LLM-as-a-Judge는 보조로만(예: 리팩터링 가독성), Pass/Fail 이진 조건 우선.
- CI 통합: `deploy.yml`과 분리된 `evals.yml`(PR에서 `evals/**`, `shared/**`, `scripts/lib/**`, `worker/**`, `.github/workflows/**` 변경 시)에서 결정론적 케이스만 실행. 비밀값/PII 없음(공개 저장소이므로 케이스에 계정 ID·토큰 미포함). 실패 시 해당 PR에 체크 실패로 표시.
- 회귀 방지 우선순위: `ci-audit-high-transitive-001` > `security-guard-preserved-001` > `e2e-payload-count-coupling-001` > `worker-fallback-contract-001` > `schema-cli-drift-001`.

---

## C-8. 에이전트 실행 기록에서 도구 호출 개선점

### 1) 도구별 성능·오류 요약

이전 세션(2026-12-26, CI 수정; 32 호출, 전체 708초):

| 도구 | 호출 수 | 실패율 | 평균 관측 대기* | 평균 출력 크기 | 최대 출력 | 주요 문제 |
|---|---:|---:|---:|---:|---:|---|
| Bash | 27 | 0% | 30.0초* | 1,897자 | 13,149자 | `npm run verify` 119초, CI 폴링 79초, `npm view` 64초, `npm audit` 59초. `npm view ... --json \| tail -15`가 13KB 출력 |
| Grep | 2 | 0% | 11.2초* | 1,589자 | 2,992자 | 병렬 배치 대기 포함 |
| Read | 2 | 0% | 15.8초* | 6,232자 | 10,896자 | `00-FINAL-REVIEW.md` 전체 읽기 |
| Edit | 1 | 0% | 0.7초 | 74자 | 74자 | 정상 |

현재 세션(2026-12-27 감사 스냅샷; 88 호출):

| 도구 | 호출 수 | 실패율 | 평균 관측 대기* | 평균 출력 크기 | 최대 출력 | 주요 문제 |
|---|---:|---:|---:|---:|---:|---|
| Read | 32 | 0% | 0.42초 | 8,059자 | 32,046자 | 대형 파일 전체 읽기(editorial-hub 32KB, 테스트 22KB/18KB 등) → 총 38만 자 출력 |
| Bash | 46 | 6.5% (3건) | 4.15초 | 2,432자 | 12,881자 | 3건 모두 명령 작성 실수(출력 형식·경로·이스케이프), 즉시 복구 |
| TaskCreate/Update | 5 | 0% | 1.5~1.7초 | 64~71자 | 71자 | 정상 |
| DeferExecuteTool | 2 | 0% | 3.1초 | 2,834자 | 4,483자 | 정상 |
| ToolSearch/Glob | 3 | 0% | 1~1.5초 | 14~942자 | 1,162자 | 정상 |

\* 병렬 배치에 포함된 호출은 배치 전체 완료 시각이 결과 타임스탬프로 기록되어 실제 도구 실행 시간보다 크게 집계됨(예: 병렬 배치의 Read도 15초로 표시). 상대 비교용으로만 사용.

공통: 반복 동일 호출 0건, 병렬 호출 활용 양호(이전 세션 19개 스텝 중 10개 병렬, 최대 4병렬; 현재 세션 34개 스텝 중 23개 병렬, 최대 7병렬).

### 2) 최우선 개선 Top 10

| # | 대상 도구 | 문제 패턴 | 스키마/설명/구현 수정안 | 기대 효과 |
|---|---|---|---|---|
| 1 | Bash + CI 대기 | `sleep 5; gh run list ...; gh run watch` 형태로 78.7초를 동기 블로킹 | T3의 `watch_pull_request`/백그라운드 태스크 알림을 사용하도록 도구 설명에 명시. Bash 설명에 "CI/빌드 대기는 blocking loop 금지, 백그라운드+알림 사용" 추가 | 78.7초 블로킹 제거, 폴링 토큰/호출 절감 |
| 2 | Bash (진단) | `npm audit`, `npm ls`, `npm view` 3라운드 6회 호출(합 약 158초 관측), 13KB 출력 | 복합 진단 스크립트/도구(예: `ci_doctor` 또는 `npm run diag:ci`) 제공: audit 요약 + 취약 경로 + outdated + 최근 실패 step을 압축 JSON으로 반환 | 호출 6→1~2회, 출력 13KB→1~2KB, 왕복 3→1 |
| 3 | Bash (출력) | `npm view domutils versions --json \| tail -15`가 13,149자; `cat .last-run.json; ls docs; gh run view --log-failed`가 9,140자 | Bash 파라미터에 `max_output_chars`(기본 8000) 추가, 초과 시 head/tail+안내. 설명에 "JSON/로그는 jq/node로 필터링 후 출력" 예시 추가 | 컨텍스트 토큰 절감(이전 세션 상위 3개 출력이 전체 출력의 50%) |
| 4 | Read | 현재 세션 32회·380,622자(~95k 토큰) 출력, 최대 32KB | Read 설명/기본값: 큰 파일은 `offset`/`limit` 또는 Grep 우선. 기본 limit(예: 400줄) 또는 8KB 초과 시 경고 | 읽기 토큰 30~50% 절감 [추정] |
| 5 | Bash (Git 상태) | 시작 시 git status/branch/log/stash/worktrees를 4개 병렬 호출 | `git_state` 복합 도구 또는 스크립트 제공(1회 호출로 요약 JSON) | 호출 4→1, 출력 크기 축소 |
| 6 | Bash (CI 로그) | `gh run view --log-failed` 원문 파이프 → 3,138자 이상, 노이즈 많음 | `ci_failure_summary` 도구: 실패 step, 마지막 오류 라인 20줄, 실행 URL/ID만 반환 | 실패 진단 왕복/토큰 감소 |
| 7 | Bash (셸 이식성) | Windows에서 정규식 이스케이프·경로 구분자 실수 3건 | Bash 설명에 Windows Git Bash 규칙(forward slash, heredoc 사용 시 `String.raw` 또는 임시 파일) 명시. 에러 메시지에 교정 힌트 첨부 | 도구 실패율 3.4%→<1% 목표 |
| 8 | Bash (장기 명령) | `npm run verify` 119초, `npm install` 33초를 동기 실행 | 설명: 예상 30초 초과 명령은 `run_in_background: true` 사용, 완료 알림 대기 | 블로킹 대기 감소, 중간 작업 병행 가능 |
| 9 | 병렬 호출 유도 | 이미 병렬 활용은 좋으나 파일 읽기/그렙은 순차인 경우 존재 | 도구 설명에 "서로 독립적인 Read/Grep/Bash 조회는 한 메시지에서 병렬 호출" 문구 강화 + 예시 | 왕복 시간 추가 절감 |
| 10 | 도구 스키마 전체 | context-usage 기준 도구 정의가 20,460 토큰/요청(초기 컨텍스트의 약 42%) | 자주 쓰지 않는 도구는 deferred/lazy 유지, 설명 축소, 중복 옵션 제거 | 요청당 입력 토큰 20~30% 절감 [추정] |

### 3) 도구 설명/파라미터 스키마 개선 diff 초안 (하네스 설정 제안)

```diff
 # Bash
- description: "Runs a shell command..."
+ description: "Runs a shell command. Independent read-only commands can be batched in one call or parallel calls. For commands likely to exceed 30s (full test suites, builds, CI waits), use run_in_background and wait for notification; never block with sleep/poll loops. On Windows use forward slashes. Prefer filtered output (jq/node/grep, head -c) — large JSON/log output wastes context."
+ parameters:
+   max_output_chars: { type: integer, default: 8000, description: "Truncate output to this many chars with head/tail notice" }
+   filter: { type: string, description: "Optional shell filter command (e.g. jq '.summary') applied before returning output" }

 # Read
- description: "Reads a file from the local filesystem."
+ description: "Reads a file. For files > 400 lines or > 16KB, pass offset/limit or use Grep first. Reading several related files should be done in parallel in one message."
+ parameters:
+   default_limit: { type: integer, default: 400 }

 # (new composite tool proposals)
+ ci_doctor:
+   description: "One-shot CI/dependency diagnosis: runs npm audit (summary), npm ls vulnerable paths, npm outdated (direct), and latest failed GitHub run step+error lines. Returns compact JSON."
+ git_state:
+   description: "Compact repo state: branch, upstream ahead/behind, dirty files count, stash count, worktrees, recent commits."
+ ci_failure_summary:
+   description: "Given a run id or latest run, returns failed step names and last N error lines instead of full logs."
```

---

## C-9. 에이전트 실행 기록에서 연산 효율화 지점

### 1) 세션/단계별 연산 비용 분포 요약

| 지표 | 이전 세션(CI 수정) | 현재 감사 세션(스냅샷) |
|---|---:|---:|
| 전체 소요 | 708.1초 | 335.0초 (분석 시점) |
| 도구 호출 구간 합집합 | 520.6초 (74%) | 81.1초 (24%) |
| 모델/기타 시간 | 187.5초 (26%) | 254.0초 (76%) |
| 도구 호출 수 | 32 | 88 |
| 도구 출력 총량 | 66,943자 (~16.7k 토큰) | 380,622자 (~95k 토큰) |
| reasoning 텍스트 | 33,374자 (~8.3k 토큰, 19 엔트리) | 178,623자 (~44.7k 토큰, 35 엔트리) |
| context tokens (usageByCategory) | 48,557 → 67,774 (+40%) | 49,046 (스냅샷 1회) |
| 초기 context 구성 | systemPrompt 9,030 / conversation 17,796 / **tools 20,460** / skills 1,137 / mcp 134 | systemPrompt 10,617 / conversation 16,383 / **tools 20,484** / skills 1,137 / mcp 425 |

- 이전 세션 context 증가(+19,217 토큰)의 상당 부분은 도구 출력 66.9KB(≈16.7k 토큰)와 대화 누적.
- 도구 정의(`tools`)가 매 요청 약 20.5k 토큰으로 초기 컨텍스트의 42%를 차지 — 프롬프트 캐시가 적용되더라도 첫 요청/캐시 미스 비용이 큼.
- 현재 세션은 전체 파일 Read 32회로 출력 380KB를 소비(요청당 평균 8KB) — 감사 작업 특성상 필요했으나, targeted read로 상당 부분 절감 가능.

### 2) 연산 절감 Top 10 기회

| # | 원인 | 대상 컴포넌트 | 개선 방안 | 예상 토큰/비용/지연 절감 | 품질 리스크 |
|---|---|---|---|---|---|
| 1 | 도구 정의 20,460 토큰/요청 | 하네스 도구 스키마 | 미사용/저빈도 도구 lazy 로딩·설명 축약·중복 파라미터 제거 | 입력 토큰 20~30% 절감 [추정] | 낮음(필요 도구 검색 가능성 유지) |
| 2 | 대용량 도구 출력 (13KB `npm view`, 32KB Read) | Bash/Read 출력 계층 | `max_output_chars` 기본 상한 + 필터 옵션 + Read 기본 limit | 유사 작업 출력 토큰 40~50% 절감 [추정] | 낮음(필터된 결과로도 판단 가능; 필요 시 재조회) |
| 3 | 블로킹 CI 대기 78.7초 | Bash + CI 폴링 | 백그라운드 실행/알림 또는 `watch_pull_request` 사용 | 세션 지연 -79초, 불필요 폴링 토큰 제거 | 없음 |
| 4 | 진단 명령 6회·3라운드(약 158초 관측) | Bash | `ci_doctor`/복합 스크립트로 1~2회 통합 | 도구 대기 -60~120초, 호출 60~75% 감소 | 낮음 |
| 5 | 컨텍스트 팽창(48.5k→67.8k, +40%) | 대화 컨텍스트 | 큰 도구 출력 사용 후 요약/인용만 유지, 불필요한 전체 파일 Read 지양 | 대화 토큰 25~35% 절감 [추정] | 중간(세부 근거 손실 가능 → 파일:라인 인용 유지) |
| 6 | 시스템 프롬프트 변동(9,030→9,056) | 프롬프트 조립 | 동적 타임스탬프/환경 값을 정적 프리픽스 뒤로 이동해 캐시 히트 안정화 | 캐시 미스 감소(프로바이더 캐시 지원 시) [추정] | 낮음 |
| 7 | 대형 파일 전체 Read 32회 | 에이전트 행동/도구 | Grep으로 위치 파악 후 offset/limit Read | 읽기 출력 30~50% 절감 [추정] | 낮음 |
| 8 | 과잉 추론/긴 감사 reasoning(현재 44.7k 토큰) | 모델/프롬프트 | 감사 산출물을 섹션 템플릿으로 고정해 탐색 범위 제한, 중간 요약 체크포인트 | reasoning 토큰 15~25% 절감 [추정] | 중간(누락 위험 → 체크리스트로 보완) |
| 9 | 동일 세션 내 반복적 상태 확인(`gh run list` 3회, `git log` 다수) | 에이전트 행동 | 초기 상태 스냅샷 1회 저장 후 재사용, 상태 변경 시에만 갱신 | 도구 호출 2~4회 절감 | 낮음 |
| 10 | 모델 라우팅 | 모델 선택 | 기록상 모든 호출이 동일 모델(`deepseek-v4.1-flash-sg`)이며 단순 작업에 고비용 모델을 쓴 증거 없음 → 현행 유지. 단순 JSON 요약/추출은 결정론적 스크립트로 대체(이미 일부 수행) | 불필요한 다운그레이드 회피(품질 리스크 0) | - |

### 3) 즉시 적용 가능한 프롬프트/컨텍스트 압축 및 모델 라우팅 전략

- 도구 출력은 "결론 + 근거 파일:라인 + 필요 시 발췌" 형태로만 유지하고, 원문 로그/전체 JSON은 요약 후 폐기.
- 조사 단계 템플릿: (1) 상태 스냅샷 1회 → (2) 병렬 Grep/Read로 근거 수집 → (3) 필요 시에만 전체 파일 Read → (4) 측정/벤치마크 → (5) 보고서 작성. 이미 이번 세션에서 병렬 호출은 잘 활용됨.
- 장기 명령은 백그라운드로 넘기고 그동안 독립 조사 수행.
- 모델 라우팅: 현행 모델 유지(관측상 과잉 티어 사용 없음). 결정론적 파싱·집계는 Bash/node 스크립트로 처리해 LLM 호출을 줄임.
- 프롬프트 캐시: 시스템 프롬프트에서 변동 값(현재 시각, 임의 ID)을 뒤쪽으로 이동; 도구 정의 순서 고정.

### 4) A/B 또는 Eval 검증 체크리스트

- [ ] C-7 Eval 5개 케이스(특히 `ci-audit-high-transitive-001`, `security-guard-preserved-001`)를 변경 전/후 각 3회 실행해 성공률 비교
- [ ] 세션당 지표 비교: 총 소요 시간, 도구 호출 수, 도구 실패율, 총 출력 토큰, context tokens 최대치, reasoning 토큰
- [ ] 도구 스키마 축소 후 필수 도구 접근성/검색 성공률 확인
- [ ] 출력 상한 적용 후 정보 누락으로 인한 재조회 비율 측정(재조회 급증 시 상한 조정)
- [ ] 품질 회귀 없음 확인: 보안 가드 테스트, `npm run verify`, E2E 통과

---

# 부록. 측정 근거 및 재현 명령

| 측정 | 값 | 명령/출처 |
|---|---|---|
| 단위 테스트 | 76 pass / 0 fail, 2,852.7ms | `npm test` |
| 파일별 wall | editorial-hub 3.3s, html-security 0.35s, neural-hub 0.26s, projects-sync 0.48s, validate-projects 0.23s, worker 0.26s | `node --test tests/<file>` |
| `astro check` | 12.5s (로컬) / 3~5s (CI) | `npm run check` |
| `check:worker` | 1.4s | `npm run check:worker` |
| `build` | 4.8s | `npm run build` |
| `validate:data` / `validate:build` | 0.7s / 1.4s | 각 스크립트 |
| `npm run verify` | 36.7s (로컬, E2E 포함) | `npm run verify` |
| E2E | 8 pass, 테스트 13.2~15.1s, wall 14.5s | `npm run test:e2e` |
| CI deploy push 성공 | 73s (`51963431588`) | `gh run view 51963431588 --json jobs` |
| CI deploy PR 성공 | 39s (`50957351487`) | 동일 |
| CI sync 성공 | 23~33s, 평균 약 26s (`52084319947`) | `gh run list --workflow sync-projects.yml` |
| 최근 deploy 실패 | 9회 전부 `Audit dependencies` 스텝 | `gh run view <id> --json jobs` |
| payload 갱신 커밋 | 2026-12-20 이후 41커밋 중 28커밋 | `git log --since=2026-12-20 --oneline` |
| dist 번들 | JS 22,144B / CSS 33,246B / HTML 4개 | `find dist -type f` |
| Worker 벤치 | N=12 0.121ms, N=100 0.626ms, N=1000 4.930ms/req | esbuild 번들 + `worker.fetch` 반복 |
| 검증 벤치 | N=12 0.068ms, N=100 0.429ms, N=1000 4.677ms, N=5000 20.488ms | `validateProjectsPayload(JSON.parse(body))` 반복 |
| 에디토리얼 벤치 | 입력 dispatch N=12 3.69ms, N=100 6.98ms, N=500 25.24ms, N=1000 42.30ms | jsdom 375px + `editorial-hub.js` import |
| 에이전트 세션 | 이전 708.1s/32호출/66,943자 출력; 현재 335.0s/88호출/380,622자 | CodeBuddy 세션 JSONL 2개 |

> 재현 시 주의: 벤치마크는 저장소 파일을 수정하지 않고 `node --input-type=module` 인라인 스크립트로 수행했다. CI 수치는 2026-12-27 기준 GitHub Actions 이력이다.

---

# 승인 요청: 수정 단계 PR 분할안 (실행 전)

가이드 공통 원칙 1에 따라 1단계는 읽기 전용 감사까지만 수행했다. 승인 시 아래 단위로 분리 실행 제안:

1. **PR-1 (테스트 안정화)**: E2E `PROJECT_COUNT` 동적화, 300ms 테스트 측정 개선, 보안 테스트 중복 병합(커버리지 보존), `deriveTags` 테스트 재작성, `esbuild` devDependency 명시, 문서 드리프트 수정.
2. **PR-2 (Slop Quick Wins)**: 미사용 API/필드/주석 정리, `validate-projects.mjs` 하드코딩 도메인 수정, (결정 후) Header/Footer/`global.css` 데드 블록 제거.
3. **PR-3 (검증 단일화)**: `scripts/lib/validate-projects.mjs`가 공용 스키마 검증을 재사용하도록 통합 + 드리프트 테스트.
4. **PR-4 (CI 가속)**: Playwright 캐시·잡 병렬화·PR 취소·문서 경로 필터(워크플로 변경은 고위험 영역으로 별도 승인).
5. **PR-5 (런타임/비용)**: Worker 페이로드 캐시, 에디토리얼 렌더 범위 분리·디바운스, 동기화 커밋 노이즈/조건부 메타 요청, Pretendard 대안.
6. **PR-6 (Eval 인프라)**: `evals/cases.jsonl` + 결정론적 grader + `evals.yml`.
