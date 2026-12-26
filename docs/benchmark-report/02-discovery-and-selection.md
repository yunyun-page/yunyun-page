# [Phase 2] 유사 서비스·오픈소스 전수 발굴 및 선정 — Discovery & Selection

작성일: 2026-12-26 · 입력: `01-as-is-baseline.md`에서 도출한 문제·도메인 정의
조사 방법: GitHub REST/MCP API 수치 직접 확인(2026-12-26 기준), 공식 문서 1차 확인, HN Algolia API·Reddit 검색(Rate limit으로 일부 본문 미확인 항목은 `미확인` 표기)

---

## 0. 발굴 기준(자동 결정 내역)

Phase 1 기준점에서 yunyun-page의 본질은 **"선언형 데이터(DNS→KV) + 자동 동기화 + 경량 읽기 전용 허브"**이며, 주요 격차는 ① 상태 실측 부재 ② 발견·구독 채널 부재 ③ 스케일 시 렌더 전략 ④ 아이콘/메타 품질 자동화 ⑤ UX 네비게이션 고도화로 확정했다. 이에 따라 후보 발굴 범위를 아래 4카테고리로 정의했다.

- **직접 경쟁 상용**: 동일 "공식 서비스 목록 페이지" 니즈를 파는 서비스
- **오픈소스 저장소**: 스타 수보다 **설계 품질·핵심 구현 패턴·유지보수 활성도** 우선 (선정 규칙: 마지막 릴리스 12개월 이내 + 아키텍처 문서화 + 이슈 트리아지 활성 중 2개 이상 충족)
- **인접 도메인**: 상태 모니터링, changelog/RSS, 검색·네비게이션 UX, 아이콘 시스템
- **실패·정체 사례**: 아카이브·릴리스 정지·파이프라인 사망 사례와 원인

---

## 1. 카테고리 A — 직접 경쟁 상용 서비스

### A-1. Linktree (linktr.ee) — 상용 선두
- 출처: https://linktr.ee , https://linktr.ee/s/pricing , https://linktr.ee/llms.txt
- 규모: 2016년 설립(호주), 2022년 $110M 조달로 $1.3B 밸류에이션. GitHub 비공개.
- 핵심 기능: 무료 무제한 링크+판매(쓸모 완결), Starter~Premium 단계 유료화(Priority links, link scheduling, 브랜딩 제거·고급 analytics는 유료 게이트)
- UX: 테마·커스터마이즈, 내장 analytics, 예약 발행, SEO 친화적 server-rendered 프로필 + sitemap
- 사용자 피드백: HN — "LinkTree is a billion dollar business and it's basically a key value store." (https://news.ycombinator.com/item?id=49926414) · 가격 불만 3rd-party 분석 다수(https://rupa.pro/blog/why-is-linktree-so-expensive) · analytics 오작동 Reddit 스레드(https://www.reddit.com/r/MarketingAutomation/comments/zxitpa/linktree_analytics_not_working/) · 모바일 앱 철수 언급(https://news.ycombinator.com/item?id=49513879)
- 벤치마킹 가치: **높음** — 무료/유료 경계 설계, "priority links/scheduling" 같은 큐레이션 기능, 발견성(SEO/llms.txt) 설계
- 참고: yunyun-page는 단일 사업자 디렉토리라 크리에이터 퍼널 자체는 대상 아님

### A-2. 신흥 link-in-bio — Beacons.ai / Komi / Bio.link(Link.bio) / direct.me
- Beacons.ai: 올인원(미디어킷+스토어+이메일 마케팅), Free 판매 시 9% seller fee (https://beacons.ai/i/pricing , https://help.beacons.ai/en/articles/4695681)
- Komi: 프리미엄 포지셔닝, 유료 $16~20/mo (https://komi.io/pricing , 3rd-party 집계: https://creatorapps.co/tools/komi)
- Bio.link→Link.bio: Free 무제한, Pro $17/mo(커스텀 도메인·13개월 analytics) (https://link.bio/pricing)
- direct.me: 단일 플랜+무수수료 주장 (https://direct.me/pricing/)
- 공통 구조: 무료 진입 → 판매 수수료 또는 구독. 리브랜딩 잦음(Bio.link→Link.bio)은 URL 자산 이동 안티패턴.
- 개별 서비스 커뮤니티 스레드: **미확인**(HN 검색 0건)
- 벤치마킹 가치: **낮음~중간** — yunyun-page와 다른 크리에이터 수익화 도메인. 제외하고 통합 비교만 반영

### A-3. Carrd — 원페이지 빌더
- 출처: https://carrd.co , https://carrd.co/pro
- 모델: 무료 3개 사이트+코어 전부 개방, Pro $19/년부터(커스텀 도메인, 폼, analytics, 배지 제거)
- 성장사례: 부트스트랩 $30k MRR (https://news.ycombinator.com/item?id=21333522)
- 벤치마킹 가치: **중간** — "무료 티어 코어 완전 개방"의 평판 모델 참고용

### A-4. LittleLink / LinkStack(구 littlelink-custom) — 오픈소스 Linktree 대체
- sethcottle/littlelink: ★3,171 · MIT · HTML/CSS 정적 단일 페이지 · v3.11.0(2026-07-29) · open issues 3 (https://github.com/sethcottle/littlelink , https://littlelink.io)
- LinkStackOrg/LinkStack: ★4,002 · AGPL-3.0 · PHP(Laravel) 다중 사용자 플랫폼 · v4.8.8(2026-10-22) (https://github.com/LinkStackOrg/LinkStack , https://linkstack.org)
- 참고점: littlelink의 **브랜드 아이콘 CSS 자체 호스팅**(CDN 의존 제거), Button Builder 명도 대비 접근성 검사
- 안티패턴: LinkStack의 **리포 리네임 반복**(littlelink-custom→LinkStack)으로 인한 커뮤니티 혼란
- 피드백: Show HN 34pt (https://news.ycombinator.com/item?id=40093558) — "셀프호스트 링크 모음으로 실사용" 논의
- 벤치마킹 가치: **중간** — 데이터 모델이 단순 링크리스트라 아키텍처 차용점은 아이콘 정책 수준

---

## 2. 카테고리 B — 최상위 오픈소스 저장소

### B-1. gethomepage/homepage ★ — 최우선 벤치마크
- 출처: https://github.com/gethomepage/homepage , https://gethomepage.dev/configs/services/
- 수치(2026-12-26): ★34,239 · GPL-3.0 · Next.js · v2.11.0(2026-12-22) · 마지막 커밋 2026-12-26 · open issues 1
- 데이터 모델: `services.yaml` — `Group → Service { href, icon, description, ping, siteMonitor, widget }` + Docker label/K8s annotation **자동 발굴**
- 핵심 패턴: ① `siteMonitor`(HTTP HEAD→GET 폴백, 응답시간 측정) 기반 상태 점 ② homarr-labs/dashboard-icons(★9,329, 3,400+ 아이콘) **이름 기반 자동 매핑** ③ 그룹 중첩·per-service 위젯·`${ENV}` 시크릿 분리
- 불만: 설정 YAML 분산, 위젯마다 API 키 필요 → 대시보드가 크리덴셜 저장소화(https://www.bigiron.cc/guides/self-hosted-dashboards-homepage-vs-homarr-vs-heimdall-vs-dashy) · 취약점 분석 사례(https://www.anvilsecure.com/blog/vulnerabilities-in-homepage-dashboard.html)
- 선정 사유: yunyun-page의 "자동 발굴+선언형 데이터+상태 점"을 가장 완성도 높게 구현한 레퍼런스

### B-2. Homarr / Dashy / Heimdall / Organizr — 대시보드 4종
| | Homarr | Dashy | Heimdall | Organizr |
|---|---|---|---|---|
| repo | https://github.com/homarr-labs/homarr | https://github.com/Lissy93/dashy | https://github.com/linuxserver/Heimdall | https://github.com/causefx/Organizr |
| ★ | 5,617(구 ajnart/homarr 7,181 archived) | 27,293 | 9,451 | 5,828 |
| 라이선스 | Apache-2.0 | MIT | MIT | GPL-3.0 |
| 언어 | TS(Next.js 모노레포) | Vue | PHP(Laravel) | PHP |
| 마지막 릴리스 | v2.17.1(2026-12-19) | 4.10.0(2026-11-22) | v2.8.8(2026-12-22) | **1.90(2019-02-26)** |
| 구성 | UI drag&drop | YAML+UI 병행 | UI | UI |
- 특징: Homarr=Board 개념·board revision(동시편집 방지)·Community Workshop; Dashy=단일 conf.yml·50+ 테마·status check 응답시간·Show HN 354pt(https://news.ycombinator.com/item?id=31636036); Heimdall=경량 심플·enhanced apps; Organizr=iframe 탭+사용자 그룹 권한(https://news.ycombinator.com/item?id=31636570)
- 공통 HN 정서: "링크 몇 개 때문에 대시보드 앱은 무겁고 문제 투성이 — 나는 직접 만든 HTML을 CI/CD로 배포한다" (https://news.ycombinator.com/item?id=31302419) → **정적 경량 접근에 대한 수요 확인**
- 선정: Dashy(선언형+상태 체크), Homarr(활성도·Board 모델) 심층 분석 대상. Heimdall/Organizr는 실패·정체 사례로 이동

### B-3. soulteary/flare
- 출처: https://github.com/soulteary/flare , https://github.com/soulteary/docker-flare (★2,145)
- **중요 교정**: 조사 결과 flare는 "Cloudflare Workers KV"가 아니라 **Go(Fiber) 단일 바이너리+YAML 파일 저장 Docker 앱**(AGPL-3.0)이다. ★181(소스 리포), 릴리스 0.6.15(2026-11-13)
- 성능 실증: 이미지 <10MB, RAM <30MB, 수천 북마크에서 1~2ms 응답(저자 측정, https://sspai.com/post/71555)
- 안티패턴: 2023-12→2026-10 **2.8년 릴리스 공백**, 보안 기본값 번복(0.6.8 private 기본 → 0.6.9 공개 복원)
- 선정: 아키텍처 유사 후보에서는 **제외**(Workers 아님)하되, 경량화·오프라인 모드 교훈과 정체 사례로 참조

### B-4. linkding / Shaarli — 북마크 관리자
- linkding: ★11,562 · MIT · Django · v1.47.0(2026-09-13) (https://github.com/sissbruecker/linkding) — **title/description/icon 자동 추출**(yunyun-page 스크래핑 가드와 동일 문제 영역), HTML 아카이브 저장
- Shaarli: ★3,923 · PHP · v0.17.0(2026-12-22) (https://github.com/shaarli/Shaarli) — DB-free 파일 저장, **공개 RSS 피드**
- 선정: linkding의 메타 추출 워크플로, Shaarli의 RSS 채널만 차용점으로 심층 분석에 포함(경량)

### B-5. 상태 모니터링 OSS — Uptime Kuma / Gatus / Checkmate
- louislam/uptime-kuma: ★95,933 · MIT · v2.5.13(2026-12-01) · Node 상주+SQLite(https://github.com/louislam/uptime-kuma). 불만: 메모리 불안정(#3039, #2820, #3460), SQLITE_BUSY(#2302), 알림 복잡도(#3285, #1534). RAM ~160MB vs Gatus ~19MB 비교(https://nick-web.co.uk/gatus-tiny-vps/)
- TwiN/gatus: ★13,221 · Apache-2.0 · Go · v5.38.0(2026-10-28) · **SVG badge API**(`/api/v1/endpoints/{key}/uptimes/{duration}/badge.svg`)·조건식(`[RESPONSE_TIME] < 300` 등)·동시성 기본 3(https://github.com/TwiN/gatus). HN 110pt에서 SPOF 지적(https://news.ycombinator.com/item?id=24363302)
- bluewave-labs/Checkmate: ★11,191 · AGPL-3.0 · TS · v4.4.0(2026-12-24) · MongoDB 필요 · Heartbeat(콜백형) 모니터(https://github.com/bluewave-labs/Checkmate)
- 선정: **Gatus를 정답 형태로**(badge API·선언형), Uptime Kuma를 규모·함정 교훈으로 심층 분석. Checkmate는 차용점(Heartbeat 개념)만 기록

### B-6. UX 라이브러리
- cmdk: ★13,500 · MIT · gzip ~16.3kB · FAQ 공식: "2,000–3,000 items까지 좋은 성능" (docs https://cmdk.paco.me) — Vercel cmd+K 기원
- fuse.js: full ~8.6kB/basic ~6.8kB gzip · zero-dep · weighted keys (https://github.com/krisk/Fuse , https://www.fusejs.io)
- minisearch: ★~6,300 · inverted index+BM25 랭킹+autoSuggest (https://github.com/lucaong/minisearch)
- TanStack Virtual: ★7,272 · 100,000 rows → mounted 10 데모 · gzip ~12.8kB (https://tanstack.com/virtual/latest)
- SWR: ★32,500 · gzip ~5.6kB · RFC 5861 SWR 패턴 (https://github.com/vercel/swr)
- 선정: fuse.js(SW 검색), cmdk 패턴, TanStack Virtual(확장 경로), SWR 패턴을 Phase 3 축 4(성능)에 반영

---

## 3. 카테고리 C — 인접 도메인 베스트 프랙티스

### C-1. openstatusHQ/openstatus — status page+SaaS
- ★9,332 · AGPL-3.0 · TS(+Go checker) (https://github.com/openstatusHQ/openstatus)
- 27 리전×3 클라우드 프로바이더 체크, 상태 페이지는 체크 결과의 파생 뷰, **구독자 알림(email+RSS+webhook)**, 인시던트 타임라인, YAML/Terraform IaC
- 선정: "RSS 1급 채널" 패턴과 "상태=파생 뷰" 데이터 모델 차용

### C-2. Cloudflare Health Checks / Load Balancing Monitors (상용)
- 출처: https://developers.cloudflare.com/health-checks/ , https://developers.cloudflare.com/load-balancing/monitors/ , https://developers.cloudflare.com/load-balancing/understand-basics/health-details/
- 지역당 3 DC 체크 후 과반(quorum) 판정, `consecutive_up`/`consecutive_down` 히스테리시스, `Degraded` 중간 상태, 상태 **전환만** event log 기록
- 가격: **Free 플랜 미제공**(Pro 10개/Business 50개/Enterprise 1,000개)
- 선정: "히스테리시스+전환 로그" 설계의 1차 근거 — Worker+KV 자체 구현의 이론적 토대

### C-3. Changelog/RSS 표준 패턴
- Linear changelog: 날짜-제목-요약+permalink (https://linear.app/changelog)
- GitHub blog changelog: 전 제품 변경사항 일원화+RSS (https://github.blog/changelog/)
- 표준: RSS 2.0(https://www.rssboard.org/rss-specification) · Atom RFC 4287(https://www.rfc-editor.org/rfc/rfc4287)
- 선정: yunyun-page `/changelog`+`rss.xml` 설계 근거

### C-4. 탐색·검색 IA 레퍼런스
- npm search: typeahead+결과 건수+정렬 4종(keyword/downloads/dependents/last published), "주관적 랭킹 배제" 공식 원칙 (https://docs.npmjs.com/searching-for-and-choosing-packages-to-download)
- VS Code Marketplace: filter 문법(`@category:themes`, `@sort:installs`)+카드에 publisher·download·rating 노출 (https://code.visualstudio.com/docs/configure/extensions/extension-marketplace)
- GitHub Topics: 토픽 페이지=카드 그리드+관련 토픽 링크(구조 재검증은 이번 세션 미실시 — `미확인` 표기)
- WAI-ARIA APG: Menu/Disclosure/Combobox 패턴 공식 문서(https://www.w3.org/WAI/ARIA/apg/patterns/combobox/ 등), WCAG 1.4.1(색 단독 의미 전달 금지)
- 선정: Phase 3 축 2(UX) 반영

### C-5. 디자인 토큰/다크모드 표준
- Tailwind 4 `@theme` CSS-first 설정(https://tailwindcss.com/docs/theme) · shadcn 의미 쌍 규약(background/foreground 등, https://ui.shadcn.com/docs/theming)
- 선정: 라이트 테마 확장 비용 최소화 설계 근거

### C-6. 플랫폼 성능·아키텍처 1차 문서
- Astro: `@view-transition { navigation: auto; }` zero-JS(Chrome/Edge 126+), ClientRouter는 persist 필요 시만 (https://docs.astro.build/en/guides/view-transitions/) · i18n `prefixDefaultLocale:false`+`fallback rewrite`(https://docs.astro.build/en/guides/internationalization/)
- Cloudflare KV: Free 100k reads/day, 1k writes/day, 동일 키 1 write/s, value 25MiB, 최대 60초 stale, coalescing 권장(https://developers.cloudflare.com/kv/platform/limits/) · Workers Free 100k req/day, CPU 10ms(평균 ~2.2ms), cron 5개(https://developers.cloudflare.com/workers/platform/limits/) · Static Assets asset-first(https://developers.cloudflare.com/workers/static-assets/routing/worker-script/) · Durable Objects 유료 최소 $5/mo, WebSocket hibernation 시 100 DO 브로드캐스트 월 $20.65(https://developers.cloudflare.com/durable-objects/platform/pricing/)
- web.dev: INP 좋음 ≤200ms, LCP ≤2.5s(https://web.dev/articles/inp) · `content-visibility:auto` 공식 데모 렌더 232ms→30ms(https://web.dev/articles/content-visibility) · long task>50ms(https://web.dev/articles/optimize-long-tasks)
- MDN: `<template>`/DocumentFragment(https://developer.mozilla.org/en-US/docs/Web/API/HTMLTemplateElement) · SW 캐싱 전략 cache-first-with-refresh(https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching) · SSE HTTP/1.1 동시연결 6개 제한(https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)
- 선정: Phase 3 축 4(성능) 및 Track C 청사진의 수치 근거

---

## 4. 카테고리 D — 실패·정체 사례

| 사례 | 수치·상태 | 정체 원인 | 교훈 | 출처 |
|---|---|---|---|---|
| **BioDrop(구 EddieHub LinkFree)** | ★5,666 · MIT · Next.js · **2024-07-01 archived** | 리브랜딩(LinkFree→BioDrop) 혼란 후 서비스 종료 공지와 함께 프로필·DB 삭제. "최다 별+가장 철저한 죽음" | **스타 수는 생존 신호가 아니다.** git 기반 선언형 데이터의 강점(수천 JSON 기여)도 유지 의지만 없으면 소멸 | https://github.com/EddieHubCommunity/BioDrop , https://dev.to/osalt/the-link-in-bio-oss-market-never-had-a-grafana-and-its-quietly-dying-anyway-may-2026-1he1 |
| **Organizr** | ★5,828 · GPL-3.0 · PHP · 릴리스 **2019-02-26 이후 없음** · 커밋도 2026년 들어 수개월 공백(두 조사 경로에서 2026-01/2026-05 상이 — 세부 `미확인`) | 릴리스 관리 부재(태그/버전 없음)가 선행 신호 → 커밋 정체 | **버전 관리 멈춤이 커밋 멈춤보다 먼저 온다** — yunyun-page `version.json`+시맨틱 배포가 방어선 | https://github.com/causefx/Organizr |
| **statping-ng** | 원본 repo **삭제** 확인, 조직에는 사이트 repo만 존재 | 유지보수 반복 중단(원조 statping도 "not stable, no longer maintained") | 자체호스팅 모니터 도구는 반복적으로 죽는다 → **규모에 맞는 자체 구현이 정석** | https://github.com/statping-ng/statping-ng.github.io , https://github.com/statping/statping |
| **flare** | ★181(+docker-flare 2,145) · 0.4.2(2023-12)→0.6.6(2026-10) **2.8년 공백** | 버스 팩터 1 · 보안 기본값 번복(0.6.8 private→0.6.9 공개) | 단기간에 보안 기본값을 뒤집지 말 것 · 지표 문서화(docs/baseline-metrics.md)는 본보기로 칭찬 | https://github.com/soulteary/flare |
| **Linktree 클론 OSS 웨이브(2020–21)** | singlelink-co/Singlelink-API ★25 **archived** · aliahmadcse/linktree-clone ★55 · aschmelyun/laravel-links ★45 · mcreef/LinkEasy ★35 · bensch777/linktree ★22 — 전부 2022년 이전 마지막 push | ① 유료 SaaS 무료 티어 개선으로 니즈 잠식 ② 1인 사이드 프로젝트 유지 동기 소실 ③ ★수백 미만 기여자 0 | **단순 프런트 복제는 차별화가 없어 같이 죽는다** — 데이터 파이프라인(자동 발굴)이 자산인 구조만 생존 | GitHub search(`pushed:<2022-01-01`) 수치 직접 확인 |
| **awesome list 자동 생성 파이프라인** | alphaSeclab/sec-tool-list ★625 — 2023-06 이후 갱신 정지 · TonnyL/Awesome_APIs ★13,250 archived | 스크래핑 파이프라인이 죽어도 **아무도 알아채지 못함** | 파이프라인에 검증 결합+실패 가시화(fail-visible) 필수 — yunyun-page `validate:data`/`validate:build` 구조가 정확한 방어 | https://github.com/alphaSeclab/sec-tool-list |
| **Heimdall** | ★9,451 · 2018 창설 후 8년째 v2.x 마이너(2.8.8, 2026-12-22 릴리스 존재) | 커밋은 있으나 아키텍처 진화 정지 — "살아있지만 성장하지 않음" | 버전 정체가 이탈의 선행 지표 | https://github.com/linuxserver/Heimdall |
| **uptime-kuma** | ★95,933 · 활발하나 이슈 750 open | 메모리 불안정(#3039/#2820/#3460), SQLITE_BUSY(#2302), 알림 복잡도(#3285/#1534) | 상태 저장은 "최근 N회 롤링 요약"만 · 알림 채널은 단일화 | 이슈 URL §2-B-5 |

---

## 5. 최종 선정 — 벤치마크 핵심 대상 Top 7 (자동 결정)

선정 기준: (1) yunyun-page의 5대 격차(상태 실측/구독 채널/스케일 렌더/메타 자동화/UX 고도화)를 직접적으로 풀고, (2) 1차 소스 검증 가능하며, (3) 유지보수 활성도가 확인되는 대상.

| # | 대상 | 유형 | 벤치마킹 축 | 선정 사유 |
|---|---|---|---|---|
| 1 | **gethomepage/homepage** | OSS | 아키텍처·상태·아이콘 전반 | "자동 발굴+선언형 데이터+siteMonitor 상태 점+dashboard-icons 매핑"의 완성형 |
| 2 | **Linktree** | 상용 | 기능·가격·발견성 | 카테고리 최고 점유율, 무료/유료 경계·큐레이션 기능(priority/scheduling)·SEO 설계 |
| 3 | **BioDrop(구 LinkFree)** | OSS(archived) | 데이터 모델·커뮤니티·실패 | JSON PR 모델의 강점과 아카이브 과정의 교훈 — yunyun-page 데이터 철학 검증 |
| 4 | **Gatus** (+Uptime Kuma) | OSS | 상태 실측 | SVG badge API·조건식·히스테리시스 — Worker+KV 상태 점의 정답 형태. Kuma는 규모·함정 참조 |
| 5 | **openstatus** | OSS | 구독 채널·IaC | RSS 1급 구독 채널+상태=파생 뷰 모델 |
| 6 | **Cloudflare Health Checks/Monitors** | 상용 문서 | 상태 설계 이론 | quorum·consecutive_up/down·전환 로그 — 자체 구현의 1차 근거 |
| 7 | **UX 패턴 세트** (cmdk·fuse.js·content-visibility·SWR·APG·npm/VS Code IA·Linear changelog) | 인접 | UX·성능 | 스케일 렌더 전략, 검색, 접근성, changelog/RSS의 표준 구현 |

### 제외 사유 명시
- **Beacons/Komi/Bio.link/direct.me**: 크리에이터 수익화 도메인 — yunyun-page(사업자 서비스 디렉토리)와 사용자 여정이 다름. 공통 구조만 A-2에 반영
- **Carrd**: 가격 모델 참고용으로만 — 기능·아키텍처 차용점 부족
- **littlelink/LinkStack**: 단순 링크리스트 도메인 — 아이콘 정책만 차용. LinkStack은 AGPL 전환+리포 리네임 혼란으로 아키텍처 참조 부적합
- **Homarr**: 활발하나 UI 전용 설정(JSON 저장)이 yunyun-page의 "git 관리 데이터" 철학과 반대 방향. Board 권한 모델만 참조
- **Dashy**: 활발하나 Vue SPA+대형 conf.yml 구조 — 경량 정적 허브보다 무거움. status check 응답시간 표시만 참조
- **flare**: Workers 기반이 아니라는 사실 확인 후 아키텍처 비교 대상 제외(§2-B-3 교정) — 경량화 지표만 참조
- **Checkmate**: MongoDB 필수+AGPL — Worker+KV 환경과 불일치. Heartbeat 개념만 채택
- **linkding/Shaarli**: 싱글 유저 북마크 도구 — 디렉토리 허브 UX 자체는 목적이 다름. 메타 추출·RSS 패턴만 차용
- **Heimdall/Organizr**: 심층 분석 대상에서 제외하고 실패·정체 사례로 분류(§4)
- **statping 계열**: repo 삭제로 도입·참조 불가 — 실패 사례로만 기록

---

## 6. Phase 2 요약

- 발굴: 상용 6, 오픈소스 14, 인접 표준 8, 실패 사례 8 — 총 36 후보
- 최종 심층 대상 7(그룹화) + 참조 12
- 가설 교정 2건: flare는 Workers KV 앱이 아님(§2-B-3), Heimdall은 완전 정체가 아닌 느린 진화(§4). 리서치 가설을 수치로 검증해 반영
- 미확인 항목: 개별 link-in-bio 서비스 커뮤니티 스레드, GitHub Topics 재검증, Reddit 본문 일부(rate limit) — Phase 3에서 추측 대신 `미확인` 유지

다음 문서: `03-deep-dive-analysis.md`(인덱스) + `03a`~`03e` 심층 대조 분석
