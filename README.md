# yunyun.page — 윤윤(YunYun) 공식 서비스 허브

Last updated: 2026-12-26

**윤윤(YunYun)**이 개발·운영하는 모든 웹 서비스와 앱을 한곳에 연결하는 중앙 허브(`https://yunyun.page`)입니다.

- **메인 허브 런처 (`/`)**: `projects.json` 기반 에디토리얼 서비스 디렉토리(데스크톱 적응형 2열 페이지네이션 그리드·모바일 리스트), 카테고리·검색 필터, 한/영(KO/EN) 전환, Night Halftone 다크 테마, 실시간 동기화 버튼, 공식 사업자 요약
- **레거시 임베드 스텁 (`/nav.js`)**: 플로팅 허브 위젯은 헤더 브랜드 링크로 전환됨. 기존 `<script src="https://yunyun.page/nav.js">` 태그가 남은 하위 사이트에서 404가 나지 않도록 빈 no-op 스크립트를 유지 (아무 DOM도 그리지 않음)
- **중앙 데이터 (`/projects.json`)**: 동기화는 GitHub Actions가 단독 담당 — 매시간 17분(`17 * * * *`) 스케줄(`.github/workflows/sync-projects.yml`)로 Cloudflare DNS 레코드를 조회해 KV(`PROJECTS_KV`)를 자동 갱신한다. Worker는 KV의 `projects.json` 읽기/서빙과 번들 폴백만 담당하고 동기화 쓰기는 하지 않음 (KV가 비어 있으면 빌드 시 번들본으로 폴백). 페이지는 로드 시 최신 `projects.json`을 조용히 재조회해 반영한다
- **자동 배포 (`.github/workflows/deploy.yml`)**: `master` 브랜치 푸시 시 Astro/Worker 타입 검사·단위 테스트·audit·데이터/빌드 검증 후 Cloudflare Workers로 자동 배포

## 기술 스택

- **사이트**: Astro 7 (static output) + Tailwind CSS 4 (Vite 플러그인) + TypeScript
- **엣지**: Cloudflare Workers — Static Assets 바인딩(`ASSETS`) + KV 바인딩(`PROJECTS_KV`), `wrangler` 4.x
- **자동화**: GitHub Actions (동기화 cron + 검증/배포), Cloudflare DNS API
- **테스트**: `node:test` (외부 러너 없음; `editorial-hub` 테스트만 jsdom 사용)

## 사전 준비 및 설치

- **Node.js 22** (CI 기준; jsdom 31은 Node `^22.22.2 || ^24.15.0 || >=26` 요구)

```bash
npm install
```

환경 변수는 [.env.example](.env.example) 참고 (비밀값은 커밋 금지, CI에서는 GitHub Secrets/Variables로 관리):

- `PUBLIC_ADSENSE_ID` — Google AdSense 게시자 ID (공개 값)
- `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID` — Cloudflare 배포/동기화
- `PROJECTS_KV_NAMESPACE_ID` — KV 업로드 네임스페이스
- `ROOT_DOMAIN` — 기본값 `yunyun.page`
- `CF_DNS_READ_TOKEN` — DNS 읽기 전용 토큰 (없으면 `CLOUDFLARE_API_TOKEN`으로 폴백)

## 명령어

```bash
npm run dev            # 개발 서버 (http://localhost:4321)
npm run check          # Astro 타입/진단 검사
npm run check:worker   # Worker TypeScript 검사
npm test               # 단위 테스트 (node --test, tests/ 전체)
npm run validate:data  # 프로젝트 데이터 스키마/레지스트리 검증
npm run build          # 프로덕션 빌드 (dist/ 생성)
npm run validate:build # 빌드 산출물 검증 (CSP 해시·SEO·No-JS 폴백)
npm run verify         # 전체 검증 (check + check:worker + test + validate:data + build + validate:build + test:e2e)
npm run sync:projects  # DNS 레코드 기반 projects.json 로컬 수동 동기화 (운영 동기화는 GitHub Actions 전담)
npm run assets:brand   # 브랜드 에셋 생성
npm run deploy         # 동기화 + verify + Cloudflare Workers 배포
```

## 프로젝트 구조

```
src/            # Astro 사이트 (pages, components, config, scripts, styles, data)
worker/         # Cloudflare Worker 엔트리 (index.ts)
shared/         # 프로젝트 페이로드 스키마 (Worker/빌드/CLI 공용)
scripts/        # 동기화·검증 CLI (lib/projects-sync.mjs가 동기화 코어)
tests/          # node:test 단위 테스트 + e2e/ Playwright E2E
public/         # 정적 에셋 (nav.js 스텁, _headers, 파비콘 등)
.github/        # Actions 워크플로우 (deploy, sync-projects)
```

## 서비스 메타데이터 관리

- 자동 제외 규칙·개별 서비스 메타데이터 덮어쓰기: [src/data/projects.registry.json](src/data/projects.registry.json)
- 사이트 및 사업자 설정: [src/config/site.ts](src/config/site.ts)
- Google AdSense 게시자 ID: `PUBLIC_ADSENSE_ID` 환경변수 또는 [src/config/site.ts](src/config/site.ts) 기본값 + [public/ads.txt](public/ads.txt)

## 운영 기능 및 엔드포인트

- **업데이트 감지**: `astro.config.mjs`가 빌드마다 `/version.json`에 buildId를 기록하고, `src/components/UpdatePrompt.astro`가 5분 간격으로 폴링해 새 배포를 감지하면 자동 새로고침합니다. Worker가 `/version.json`을 `no-store`로 직접 서빙하므로 엣지 캐시에 묶이지 않습니다.
- **Google AdSense**: [src/config/site.ts](src/config/site.ts)의 `PUBLIC_ADSENSE_ID` 또는 기본값 + [public/ads.txt](public/ads.txt)를 사용합니다. 현재는 광고 스크립트를 기본 로드하며, 광고 슬롯을 추가하기 전까지는 실제 광고가 표시되지 않을 수 있습니다.
- **헬스체크**: `GET /health`는 Worker 상태와 `PROJECTS_KV` 읽기 상태(`kv.state`, `kv.fallback`)를 JSON으로 반환합니다.
- **정책 페이지**: `/privacy`(개인정보처리방침, AdSense 쿠키·Cloudflare 로그 안내), `/terms`(이용약관) 정적 페이지를 제공합니다.
- **DNS 읽기 토큰 폴백**: `scripts/sync-projects.mjs`는 `CF_DNS_READ_TOKEN`이 있으면 우선 사용하고, 없으면 `CLOUDFLARE_API_TOKEN`으로 Cloudflare DNS를 조회합니다.

## 데이터 최신성 및 스케줄 주의

- GitHub Actions의 `schedule`은 best-effort이며 지연될 수 있습니다. `sync-projects.yml`은 매시간 17분 cron으로 설정되어 있지만 실제 실행 간격은 길어질 수 있습니다. 생성된 `src/data/projects.generated.json`은 실제 변경이 있을 때만 자동 커밋되어 번들 폴백과 KV의 드리프트를 줄입니다.

## 배포

`master` 푸시 시 `deploy.yml`이 타입 검사 → 단위 테스트 → 의존성 audit → 데이터/빌드 검증을 거친 뒤 `wrangler deploy`로 Cloudflare Workers에 배포합니다. 로컬 수동 배포는 `npm run deploy`(동기화 + 검증 + 배포)를 사용합니다.

### 배포 장애 시 롤백

1. Cloudflare Workers 이전 버전을 즉시 롤백합니다:
   ```bash
   npx wrangler rollback
   ```
2. 직전 정상 커밋을 확인하고 필요 시 되돌린 뒤 `master`에 푸시합니다.
3. `https://yunyun.page/version.json`, `/health`, `/`, `/projects.json` 순으로 상태를 확인합니다.
4. KV 데이터 이상 시 이전 `projects.json` 백업 값으로 복원합니다(`wrangler kv key put`).
