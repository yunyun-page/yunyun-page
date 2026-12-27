Last updated: 2026-12-26 | Base commit: 095aa03

# AGENTS.md — yunyun-page 프로젝트 지도

## Project Overview
윤윤(YunYun) 공식 서비스 허브 사이트 — `*.yunyun.page` 서브도메인 프로젝트 목록을 Cloudflare DNS에서 수집해 중앙 허브(`https://yunyun.page`)로 집계하는 Astro 정적 사이트 + Cloudflare Worker(Static Assets + KV) + GitHub Actions 자동 동기화/배포.
스택: Astro 7 (static output) + Tailwind CSS 4 (Vite 플러그인) + TypeScript, Worker는 Cloudflare Workers (KV 바인딩 `PROJECTS_KV`), 테스트는 `node:test` (외부 테스트 러너 없음).

## Directory Map
- `src/pages/` — Astro 페이지: `index.astro`(허브), `404.astro`, `privacy.astro`, `terms.astro`
- `src/components/` — `BrandMark` / `Header` / `Footer` / `UpdatePrompt`(버전 폴링 자동 새로고침)
- `src/config/site.ts` — 사이트·사업자·AdSense·NAV 설정 (모든 정적 설정의 단일 출처)
- `src/data/projects.registry.json` — 수동 오버라이드·제외 규칙 (커밋 대상, 사람이 편집)
- `src/data/projects.generated.json` — **자동 생성** 페이로드 (동기화가 갱신; 번들 폴백 겸용)
- `src/scripts/` — 클라이언트 JS: `editorial-hub.js`(허브 UI), `neural-hub/adapter.js`(순수 함수), `service-status.js`
- `src/styles/` — `global.css`, `editorial.css` (Tailwind 4)
- `worker/index.ts` — Cloudflare Worker 엔트리 (KV 읽기/서빙, 동기화 쓰기 없음)
- `shared/projects-schema.mjs` — 페이로드 스키마 검증 (Worker/빌드/CLI가 공용으로 import)
- `scripts/` — CLI: `sync-projects.mjs`(DNS→페이로드), `validate-projects.mjs`, `validate-build.mjs`, `generate-brand-assets.mjs`, `eval/run-evals.mjs`(결정론적 Eval 채점)
- `evals/cases.jsonl` — 결정론적 Eval 케이스 5개(스키마: `id`/`category`/`input`/`failure_mode`/`expected_behavior`/`grader`)
- `scripts/lib/projects-sync.mjs` — 동기화 코어 (메타 추출·리다이렉트/아이콘 URL 검증·페이로드 빌드; Worker가 아님)
- `tests/` — `node:test` 단위 테스트 6개 파일 + `e2e/` Playwright E2E 스펙
- `public/` — 정적 에셋 (`nav.js` no-op 스텁, 파비콘, `ads.txt`, `_headers`에 `__INLINE_SCRIPT_HASHES__` 플레이스홀더)
- `.github/workflows/` — `deploy.yml`(검증+배포), `sync-projects.yml`(매시간 17분 KV 동기화), `evals.yml`(PR 결정론적 Eval)

## Core Entry Points
- 사이트 빌드: `astro.config.mjs` (sitemap + `version.json` 기록 + 인라인 스크립트 CSP 해시 주입 인테그레이션)
- Worker: `worker/index.ts` (`wrangler.jsonc`의 `main`; `/projects.json`, `/version.json`, `/health`, `/404` 라우팅)
- 동기화 CLI: `scripts/sync-projects.mjs` → `scripts/lib/projects-sync.mjs`
- 검증 CLI: `scripts/validate-projects.mjs`, `scripts/validate-build.mjs`

## Commands
```bash
npm install            # 의존성 설치
npm run dev            # astro dev (http://localhost:4321)
npm run check          # astro check (타입/진단)
npm run check:worker   # tsc -p worker/tsconfig.json --noEmit
npm test               # node --test (tests/ 전체)
npm run validate:data  # 레지스트리 대조 + 스키마 검증
npm run build          # astro build → dist/
npm run validate:build # dist/ HTML의 CSP 해시·SEO·No-JS 검증
npm run verify         # check + check:worker + test + validate:data + build + validate:build + test:e2e
npm run sync:projects  # DNS 조회 로컬 동기화 (운영은 Actions 전담)
node scripts/eval/run-evals.mjs [--only <id>] # 결정론적 Eval 실행 (validate-build 케이스는 선행 npm run build 필요)
npm run deploy         # sync + verify + wrangler deploy
```
린트 도구는 별도 없음(`check`가 타입 검사 역할).

## Do Not Scan / Do Not Edit
- 순회 금지(대용량/생성물): `node_modules/`, `.git/`, `dist/`, `.astro/`, `.wrangler/`, `.cloudflare/`
- 자동 생성 산출물 — 직접 수정 금지: `src/data/projects.generated.json` (sync가 갱신, 변경 없으면 미커밋), `dist/_headers`의 CSP 해시, `dist/version.json`, `.astro/` 타입
- 민감/비밀: `.env*` (`.env.example`만 커밋), `*.pem`/`*.key`/`*.p12`/`*.pfx`, `.dev.vars*`, `wrangler.jsonc`의 KV namespace id 외 계정 식별자
- lockfile(`package-lock.json`)은 의존성 설치 시에만 갱신.

## Key Conventions & Gotchas
- **동기화 주체 분리**: KV 쓰기는 `sync-projects.yml`(Actions)만 수행. Worker는 읽기/서빙 전용 — Worker에 동기화 로직을 추가하지 말 것 (`worker/index.ts` 상주석 참조).
- **스키마는 공용**: 페이로드 검증 로직은 `shared/projects-schema.mjs`에 두고 Worker/빌드/CLI에서 import. 중복 구현 금지.
- **외부 입력 방어**: 서브도메인 HTML에서 추출한 title/description/icon은 `sanitizeExternalText`·`validateIconUrl`·`isAllowedIconHostname`(허브 루트 도메인 정책)을 반드시 통과해야 함. 회귀 테스트가 `tests/html-security.test.mjs`, `tests/projects-sync.test.mjs`에 있음 — 이 가드를 약화하는 변경 금지.
- **CSP 인라인 해시**: `public/_headers`의 `__INLINE_SCRIPT_HASHES__`는 빌드 시 치환된다. 직접 해시를 하드코딩하지 말 것.
- **환경 변수** (로컬/Actions용, Worker 시크릿 아님): `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `PROJECTS_KV_NAMESPACE_ID`, `ROOT_DOMAIN`(기본 `yunyun.page`), `CF_DNS_READ_TOKEN`(없으면 `CLOUDFLARE_API_TOKEN` 폴백), `PUBLIC_ADSENSE_ID`(공개 값).
- **테스트 주의**: `node --test`가 tests/ 전체를 돌리므로 단일 파일 실행은 `node --test tests/<file>.test.mjs`. `editorial-hub.test.mjs`는 jsdom(31) 사용. 로컬 Node는 CI(Node 22)와 major 정합 유지.
- **커밋 규칙**: Conventional Commits, 메시지 한국어. CI는 `master` 푸시 시 자동 배포하므로 `[skip ci]`는 데이터 갱신 커밋에만 사용.
