# [Phase 3-e] UX·성능·운영 패턴 세트 vs yunyun-page — 렌더 전략·검색·네비게이션·구독·토큰·테스트

작성일: 2026-12-26
대상: UX/성능 패턴 세트 — cmdk, fuse.js/minisearch, TanStack Virtual, SWR/MDN 캐싱, `content-visibility`, APG 접근성, npm/VS Code Marketplace IA, Linear/GitHub changelog, Tailwind 4/shadcn 토큰, Astro i18n/View Transitions, Lighthouse/Core Web Vitals

---

## 1. 축 4(성능) — 렌더 전략의 근본 개선

### 1.1 현재 병목의 정량화
- 현재: 검색 `input` 이벤트마다 `renderServiceList()` → 전체 리스트 `innerHTML` 재생성(`src/scripts/editorial-hub.js` L600–607, L351–385). 디바운스 없음.
- 근거 수치: long task(>50ms)는 main thread를 막고 INP를 악화(https://web.dev/articles/optimize-long-tasks) · INP 좋음 ≤200ms(https://web.dev/articles/inp) · innerHTML 재할당은 subtree 파괴/재구축+문자열 재파싱 비용(MDN https://developer.mozilla.org/en-US/docs/Web/API/HTMLTemplateElement)
- 현재 12개 서비스에서는 문제 미발생. 스케일 시(수십~수백) 입력 지연 체감 시작 — Phase 1 §4.1 병목 후보 2의 확정 근거.

### 1.2 차용 패턴(1차 소스)
1. **`<template>` + DocumentFragment**: 템플릿 content는 inert DocumentFragment — `cloneNode(true)` 후 텍스트만 교체해 삽입. 문자열 재파싱 없음, 노드 참조 유지(MDN https://developer.mozilla.org/en-US/docs/Web/API/HTMLTemplateElement)
2. **필터는 DOM 파괴가 아닌 `hidden` 토글**: 카드 DOM을 유지하고 표시만 전환 — 검색/카테고리 전환을 O(1) 스타일 변경으로
3. **`content-visibility: auto` + `contain-intrinsic-size`**: 화면 밖 콘텐츠의 layout/paint 스킵 — 공식 데모 초기 렌더 232ms→30ms(7배), Facebook 사례 복귀 시 최대 250ms 개선, Baseline Newly available(2025-09-15) (https://web.dev/articles/content-visibility) — 모바일 리스트(페이지네이션 없음)에 직접 유효
4. **디바운스**: NN/g 반응시간 한계(0.1s 즉각/1s 흐름/10s 상한, https://www.nngroup.com/articles/response-times-3-important-limits/)를 근거 체계로 200–300ms 관례값 적용. "300ms 표준 문서"는 존재하지 않음 — `미확인` 아닌 **"관례값"으로 명시**
5. **fuzzy 검색 도입 시 fuse.js basic ~6.8kB gzip**(https://github.com/krisk/Fuse) — 항목 1,000+·랭킹 중요 시 minisearch(BM25, autoSuggest, https://github.com/lucaong/minisearch). 현재 규모에서는 도입 보류가 정답(번들 0 유지)
6. **가상화는 확장 경로로만**: TanStack Virtual — 100,000 rows→mounted 10(https://tanstack.com/virtual/latest) · cmdk FAQ 공식 한계 "2,000–3,000 items까지 자체 필터로 좋은 성능"(https://cmdk.paco.me) — 현재/예상 규모에서는 불필요. **Track C 기록용**

### 1.3 데이터 동기화 UX (SWR 패턴)
- 현재: 로드 시 무음 재조회 + 탭 복귀 재조회(`editorial-hub.js` L790–795) — 이미 SWR의 "stale while revalidate"에 근접하나, **레이아웃 시프트·아이콘 캐시버스트(`?_v=`)** 로 갱신이 가끔 도드라짐
- 근거: MDN 공식 캐싱 전략 "cache first with cache refresh" 코드 패턴(https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching) · SWR의 RFC 5861 기반 설계(https://github.com/vercel/swr)
- 적용: 캐시된 리스트 즉시 렌더 → 백그라운드 재검증 → **diff 있을 때만** UI 교체 + 신규 서비스는 `NEW` 배지(§6). 전면 리렌더 대신 항목 단위 추가/변경만 반영
- 조건부 요청: `/version.json` 폴링에 `ETag`/`If-None-Match` 추가 → 304 시 처리 스킵. 3분 폴링 유지 근거: KV 자체가 최대 60초 stale(https://developers.cloudflare.com/kv/api/read-key-value-pairs/) — 실시간 push의 이득이 KV 일관성 모델에 흡수됨. SSE는 HTTP/1.1 동시연결 6개 제한+상주 서버 필요로 부적합(MDN https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events), Durable Objects는 유료 최소 $5/mo(https://developers.cloudflare.com/durable-objects/platform/pricing/)

## 2. 축 2(UX) — 네비게이션·IA

### 2.1 커맨드 팔레트
- cmdk: Vercel cmd+K 기원, Radix Dialog 조립, gzip ~16.3kB(https://github.com/dip/cmdk README·docs) — 단 React 전용. yunyun-page(바닐라)는 **APG Combobox 패턴을 vanilla로 구현**하는 것이 번들 0의 정답
- APG Combobox 공식 계약: `aria-controls`로 listbox 연결, `aria-activedescendant`, Down/Up/Enter/Escape, `aria-autocomplete=list`(https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- 적용: `/` 포커스(이미 있음)+`aria-activedescendant` 기반 결과 탐색+Enter로 서비스 열기. 최근 항목은 localStorage(선호 저장 패턴 확장, `PREFS_KEY` 재사용)

### 2.2 필터/정렬 IA (npm·VS Code Marketplace 기준)
- npm: typeahead+결과 건수+정렬 4종, "주관적 랭킹 없음" 공식 원칙(https://docs.npmjs.com/searching-for-and-choosing-packages-to-download)
- VS Code: filter 문법(`@category`, `@sort`)+카드에 메타(설치수·평점) 노출(https://code.visualstudio.com/docs/configure/extensions/extension-marketplace)
- 적용: ① 검색 결과 옆 "N개 결과" 표시 ② 정렬 토글(기본=order, 이름순, 최근 업데이트순) ③ 카드에 `updatedAt`/상태 메타 노출 — Organizr 교훈(릴리스 정체가 먼저 보이게)의 UX 응용

### 2.3 필터 상태의 URL 직렬화
- 현재: 필터/검색/언어가 URL에 없음(Phase 1 §1.4-2) — 새로고침·공유 시 소실
- 근거: VS Code Marketplace의 filter 문법이 URL query로 공유됨 · GitHub Topics의 토픽 페이지 URL 구조(https://github.com/topics — 재검증 미실시, `미확인`)
- 적용: `?q=&cat=&lang=`을 `history.replaceState`로 동기화 — Astro 정적이므로 서버 협상 불필요, 쿼리는 클라이언트에서만 해석

## 3. 축 2 — 접근성 (공식 문서 기준 현재 코드 감사)

| 항목 | 현재 구현 | APG/WCAG 요구 | 판정 |
|---|---|---|---|
| 검색 input | `aria-label`, `/` 포커스 | Combobox면 `aria-expanded`/`aria-controls`/`aria-activedescendant` | 결과 리스트 연결 시 보강 필요 |
| 카테고리 칩 | `aria-pressed` | 토글 버튼 패턴 준수 | **적합** |
| 상태 점 | `role="img"`+`aria-label`(상태 라벨) | WCAG 1.4.1 색 단독 금지 | **적합하나 라벨이 전부 "온라인"이라 의미 없음** — 실측화 시 해소 |
| 페이지 전환 애니메이션 | `prefers-reduced-motion: no-preference` 가드(`editorial.css` L431) | WCAG 2.3.3 | **적합** |
| 동기화 중 | `aria-busy`+토스트(`role="status"` aria-live) | 상태 메시지 공개 | **적합** |
| 스킵 링크 | `#main-content` | APG 표준 | **적합** |
| 모바일 터치 타깃 | 44px 최소(`editorial.css` L882–901) | WCAG 2.5.5 참조 | **적합** |

현재 a11y 기반은 양호 — 보강점은 ① 검색 결과 listbox 연결 ② 상태 점 실측화 ③ 휠 스와이프 페이지네이션의 키보드 대체(←/→ 이미 존재) 명시.

## 4. 축 2 — 디자인 토큰·테마 확장성
- 현재: Night Halftone 단일 다크(`global.css` L16–51), `@custom-variant dark` 정의 있으나 라이트 세트 없음. 허브용 `ed-*` 토큰(`editorial.css` L11–29)이 `night-*` 토큰을 재래핑 — 2층 토큰 구조
- 표준(Tailwind 4 `@theme` CSS-first, https://tailwindcss.com/docs/theme · shadcn 의미 쌍 규약 background/foreground/primary/muted/accent/border/ring, https://ui.shadcn.com/docs/theming)
- 적용: 토큰 이름을 의미 쌍으로 정규화하면 라이트 테마 추가가 "값 추가" 작업이 됨. **라이트 테마 즉시 도입은 아니고**, 토큰 구조만 정규화(Track B). 현재 2층 구조(night→ed)는 유지 가능 — 재래핑 계층이 이미 의미 토큰 역할

## 5. 축 4 — 로딩·번들
- 현재: Pretendard dynamic-subset(jsDelivr)+JetBrains Mono(Google Fonts, render-blocking CSS 가능성 — `index.astro` L138–143)
- 개선 근거: JetBrains Mono는 소량 사용(.ed-brand-domain, .ed-search-kbd, .ed-footer-mono) — `font-display=swap` 이미 있음, preconnect 있음. **시스템 mono 스택으로 대체하면 요청 1개·렌더 블로킹 CSS 1개 제거** — Track A 저비용 고임팩트
- View Transitions: `@view-transition { navigation: auto; }`(Chrome/Edge 126+, zero-JS) — 페이지 수가 적은 정적 허브에서 ClientRouter(script 재실행·CSP 해시 재관리) 대비 우선 검토(https://docs.astro.build/en/guides/view-transitions/) — `transition:persist` 요건이 생기면 ClientRouter

## 6. 축 1·6 — changelog/RSS/구독
- 현재: 서비스 증감이 조용히 일어남(매시간 sync) — 사용자가 신규 서비스를 알 방법 없음(Phase 1 §1.4)
- 표준 사례: Linear changelog(날짜-제목-요약+permalink, https://linear.app/changelog) · GitHub blog changelog+RSS(https://github.blog/changelog/) · openstatus의 구독=email+RSS+webhook(https://github.com/openstatusHQ/openstatus)
- 설계: 동기화 파이프라인에서 **신규 서비스 first_seen 타임스탬프를 KV에 1회 기록**(서비스당 1회 쓰기 → KV 1k/day 한도와 무충돌) → ① 14일 이내 항목에 `NEW` 배지 ② `/changelog` 정적 페이지(동기화 커밋 diff에서 빌드 타임 생성) ③ `/rss.xml`(RSS 2.0 https://www.rssboard.org/rss-specification — Astro 정적 엔드포인트 1개)
- 이탈 트리거 관점: "새 서비스가 생겼는지 모른다"는 허브 재방문율의 최대 악재 — 구독 채널이 이를 직접 공략

## 7. 축 5 — 테스트·운영성
- 현재: `node:test` 6파일(스키마/동기화/보안/worker/hub jsdom/검증 CLI) — E2E·시각 회귀·성능 예산 부재(Phase 1 §4.4)
- 근거·도구(1차 확인): Lighthouse CI(성능 예산 게이트), Astro의 `@view-transition`은 별도 JS 요구 없음. `/version.json` 폴링·`/health`·`/projects.json`은 이미 Playwright로 커버 가능한 라우트 3개뿐 — E2E 도입 비용 최소
- 운영: Organizr 교훈(릴리스 정체가 선행 신호) — `version.json`+빌드 검증 CI 유지. awesome list 교훈(파이프라인은 조용히 죽는다) — sync-projects Actions 실패 시 Slack/이메일 알림 등 **fail-visible** 추가(Track A)
- KV 운영 한도(공식): reads 100k/day·writes 1k/day·동일 키 1 write/s · Workers 100k req/day·CPU 10ms·cron 5개 — 현재 설계(단일 `projects.json` coalesced entry, https://developers.cloudflare.com/kv/platform/limits/)는 권장 패턴 그대로

## 8. 본 세트의 핵심 시사점 Top 8
1. 검색 재렌더는 `<template>`/`hidden` 토글 전환으로 — INP ≤200ms 예산을 직접 방어
2. `content-visibility:auto`는 모바일 리스트에 즉시 적용 가능한 검증된 최적화(7배 데모)
3. 3분 폴링 유지 + `visibilityState` 가드 + 304 조건부 요청 — push(SSE/DO)는 제약·비용상 부적합
4. APG Combobox vanilla 구현 — 번들 0으로 커맨드 팔레트 UX 달성
5. 결과 건수+정렬 토글+카드 메타 노출 — npm/VS Code 검증 IA
6. 필터 상태 URL 직렬화 — 공유·복귀 가능한 디렉토리로
7. changelog+RSS+NEW 배지 — 허브 재방문 사유 창출(openstatus/Linear 표준)
8. E2E 최소 세트(라우트 3개)+Lighthouse 예산 — 현재 CI의 마지막 공백

---
인덱스로: `03-deep-dive-analysis.md` → 다음: `00-FINAL-REVIEW.md`
