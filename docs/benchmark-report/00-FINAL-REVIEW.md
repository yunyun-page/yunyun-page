# [Phase 4] 최종 종합 검토물 및 고도화 청사진 — 00-FINAL-REVIEW

작성일: 2026-12-26
입력: `01-as-is-baseline.md`(기준점) · `02-discovery-and-selection.md`(선정) · `03a~03e`(심층 대조)
이 문서는 의사결정자가 바로 검토·실행 지시를 할 수 있도록 통합 요약·매트릭스·원칙·Track별 실행 계획을 담는다.

---

## 1. Executive Summary

### 1.1 현재 프로젝트의 객관적 위치
yunyun-page는 **"DNS가 오브 레코드인 자동 발굴형 공식 서비스 디렉토리"**라는 특수하면서도 견고한 포지션을 갖는다. 36개 후보 조사 결과(Phase 2), 이 포지션을 같은 구조로 푼 프로젝트는 없다:
- Linktree류: 사람이 링크를 등록하는 크리에이터 도구 — 자동 발굴·상태·공개 API 없음
- homepage/Homarr/Dashy: homelab 대시보드 — 자동 발굴·상태 점이 있으나 서버 상주·설정 파일 의존·공개 디렉토리 아님
- BioDrop: git JSON PR 디렉토리 — 사람 유지 의존으로 소멸(2024-07 아카이브)
- flare: 경량 런처 — 데이터가 수동 YAML, Workers 아님

**결론: yunyun-page의 데이터 파이프라인(DNS→검증→KV→공개 API)과 보안 설계는 벤치마크군 중 최상위권이나, "살아있는 허브"의 마지막 두 축 — 실측 상태와 발견·구독 채널 — 이 비어 있다.** 이 둘은 모두 기존 구조(Worker+KV+Actions)의 자연스러운 확장으로 채울 수 있다.

### 1.2 가장 치명적인 격차 Top 5
| # | 격차 | 근거(파일·출처) |
|---|---|---|
| 1 | **상태 점이 장식** — 실측 없음, error 톤 도달 불가 | `scripts/lib/projects-sync.mjs` L394, `src/scripts/service-status.js` / 03d 전체 |
| 2 | **신규 서비스 발견·구독 채널 부재** — 증감이 조용히 일어남 | Phase 1 §1.4 / 03e §6 |
| 3 | **검색 입력마다 전체 innerHTML 재렌더** — 스케일 시 INP 악화 예정 | `src/scripts/editorial-hub.js` L600–607 / 03e §1.1 |
| 4 | **필터·검색·언어 상태가 URL에 없음** — 공유·복귀 불가 | Phase 1 §1.4-2 / 03e §2.3 |
| 5 | **E2E·성능 예산 게이트 부재** — 체감 품질 회귀를 CI가 못 잡음 | Phase 1 §4.4 / 03e §7 |

### 1.3 가장 강력한 벤치마크 Top 3
1. **gethomepage/homepage** — 자동 발굴+선언형 데이터+`siteMonitor` 상태 점+아이콘 자동 매핑의 완성형(★34,239,当日 활성). yunyun-page의 확장 방향을 모두 포함(03a)
2. **Gatus + Cloudflare Monitors 판정 로직** — SVG badge API·조건식·`consecutive_up/down` 히스테리시스·전환 로그. Worker+KV 상태 실측의 이론·실전 정답(03d)
3. **UX 표준 세트(cmdk/APG/npm IA/SWR/content-visibility)** — 스케일 렌더·검색·접근성·구독의 수치 검증된 패턴(03e)

### 1.4 자동 결정 내역 (에이전트가 추천 값으로 자율 결정한 항목)
| # | 결정 | 근거 |
|---|---|---|
| D1 | 비교 대상을 "선언형 데이터+자동 동기화+경량 읽기 전용 허브" 이질 그룹까지 확장 (homepage·flare·BioDrop 포함) | Phase 1 문제 정의에서 도출한 본질 기준 — 스타 수 기준 선택 시 homepage·uptime-kuma만 남아 격차 커버 실패 예방 |
| D2 | flare를 "Cloudflare Workers KV 런처 유사 후보"에서 **제외** (조사 결과 Go+YAML Docker 앱으로 교정) | https://github.com/soulteary/flare 리포 직접 확인 — 리서치 가설을 수치로 반박해 배제 |
| D3 | 우선순위 기준: 체감 품질(사용자) > 데이터 신뢰(운영자) > 아키텍처 순 | 개인 사업자 서비스 허브의 성장 단계(12개 서비스)에서 신뢰·재방문이 최대 제약이라 판단 |
| D4 | 라이트 테마·가상화·위젯 시스템·커스텀 도메인은 **도입하지 않음**으로 확정 | 규모 과소 적합+보안 포지션 훼손 위험(03a §5, 03e §1.2-6) — Track C에는 "확장 경로"로만 기록 |
| D5 | 상태 체크 방식을 서드파티 도입(Uptime Kuma 등 상주 서버)이 아닌 **Worker cron 자체 구현**으로 확정 | Workers 무료 한도와 구조적으로 양립 불가+statping류 반복 사망 사례(03d §2, Phase 2 §4) |
| D6 | debounce 300ms를 "표준"이 아닌 **"관례값(NN/g 반응시간 체계 기반)"**으로 문서화 | "300ms 표준 문서" 존재 확인 불가 — 근거 과장 방지(03e §1.2-4) |
| D7 | 미확인 항목(Reddit 본문 일부, GitHub Topics 재검증, Workers cron 리전 분산)은 추측 대신 `미확인` 유지 | 임무 규칙 5(추측 금지) |
| D8 | 보고서 파일은 01·02·03(인덱스)·03a~03e·00 8개로 분할 | 무제한 깊이 보장+토큰 한계 방지(임무 규칙 3) |

---

## 2. 종합 비교 매트릭스

`현재 프로젝트(yunyun-page)`를 첫 행에 고정. 수치는 2026-12-26 GitHub API/공식 문서 기준.

| | **yunyun-page** | homepage | Linktree | BioDrop | Gatus | openstatus | Dashy |
|---|---|---|---|---|---|---|---|
| 유형/라이선스 | 자체 운영(비공개) | OSS GPL-3.0 | 상용 SaaS | OSS MIT(archived) | OSS Apache-2.0 | OSS AGPL-3.0 | OSS MIT |
| 규모 지표 | 12개 서비스 운영 | ★34,239 | $1.3B 밸류(2022) | ★5,666(2024-07 종료) | ★13,221 | ★9,332 | ★27,293 |
| 서비스 발굴 | **DNS 자동**(매시간 Actions) | Docker/K8s label 자동 | 수동(UI) | 수동(JSON PR) | YAML 선언 | YAML/IaC | YAML+UI |
| 데이터 모델 | DNS→스키마 검증→KV+registry 오버라이드 | services.yaml(+위젯) | 클로즈드 | git JSON(자유 스키마) | YAML 엔드포인트 | YAML+Terraform | 단일 conf.yml |
| 상태 실측 | **없음(장식 점)** | siteMonitor(HEAD)+ping | 없음 | 없음 | **조건식+badge.svg** | 27리전 체크 | status check |
| 상태 표시 UX | 점(4톤, 실질 1톤) | 점+statusStyle+응답시간 | 없음 | 없음 | **SVG 배지 API** | status page+인시던트 | 점+응답시간 |
| 검색/필터 | **클라이언트 검색+칩**(재렌더 비용) | 없음 | 없음 | 태그 검색 | endpoint 필터 | 모니터 필터 | 검색+filter 문법 |
| 구독/알림 | 없음 | 없음 | 이메일 마케팅(유료) | 없음 | 알림 다채널 | **email+RSS+webhook** | 없음 |
| 공개 API | **/projects.json(CORS *)** | 없음(로그인) | 없음 | git 자체 | /statuses read-only | 있음 | REST API |
| 성능 구조 | 정적+Workers KV(런타임 0) | Next.js 상주(~50MB RAM) | SaaS CDN | Next.js 서버 | Go 상주 | Next+Turso+Tinybird | Vue SPA |
| 핵심 강점 | 자동 발굴+검증 CI+보안(CSP 해시·스크래핑 가드)+공개 API | 발굴·위젯·아이콘 생태계 | 쓸모 완결 무료+수익화 | 기여 모델·선언형 | 경량·badge·조건식 | 구독 채널·파생 뷰 모델 | 테마·기능 폭 |
| 핵심 약점 | 상태 미실측·구독 부재·URL 상태 없음 | 설정 분산·크리덴셜 저장소화 | 유료 게이팅 반발 | 유지 소멸·데이터 삭제 | 단일 리전 SPOF(HN 지적) | 스택 무거움(AGPL) | 대형 conf.yml·에디터 유실 불만 |
| yunyun-page 대비 시사점 | — | 상태·아이콘·그룹 모델 차용 | scheduling·발견성(llms.txt) 차용 | 스키마 그룹 필드·실패 교훈 | badge API·히스테리시스 차용 | RSS 구독·changelog 차용 | statusStyle·"설정 단일화 유지" 교훈 |

보조 비교(참조군): Homarr(board 권한·활성), uptime-kuma(규모·메모리 함정), Uptime Kuma 이슈 목록(03d §2), flare(경량 지표·보안 기본값 번복), Organizr/Heimdall/statping-ng(정체 사례), linkding/Shaarli(메타 추출·RSS), Cloudflare Health Checks(quorum·가격), npm/VS Code/Linear(IA·changelog).

---

## 3. 차용할 베스트 프랙티스 vs 절대 피해야 할 안티패턴

### 3.1 차용할 설계 원칙 (영역별)
1. **데이터**: 선언형 데이터+시스템 오브 레코드+스키마 강제(homepage·BioDrop·yunyun-page 공통 확인) — 유지할 것+`groups[]` 스키마화로 진화
2. **상태**: 조건식 평가→히스테리시스(2연속)→**전환만 기록**→집계 뷰 파생(Gatus·Cloudflare Monitors·homepage siteMonitor 종합)
3. **상태 표시**: SVG badge API로 재사용 가능한 형태(Gatus) + Degraded 3단(Cloudflare) + 응답시간 노출(homepage)
4. **구독**: RSS 1급 채널+changelog permalink+NEW 배지(openstatus·Linear·GitHub blog)
5. **렌더**: DOM 유지+hidden 토글+`content-visibility:auto`(MDN·web.dev), DOM 파괴형 전체 재렌더 금지
6. **동기화 UX**: cache-first-with-refresh(SWR/MDN) — 갱신은 diff 반영만
7. **IA**: 결과 건수+정렬 토글+카드 메타+URL 직렬화(npm·VS Code)
8. **접근성**: APG Combobox 계약+색 단독 금지(WCAG 1.4.1)+reduced-motion(이미 준수)
9. **토큰**: 의미 쌍(background/foreground…) 규약으로 라이트 확장 비용 최소화(Tailwind 4·shadcn)
10. **운영**: fail-visible(검증 결합+실패 알림)·시맨틱 배포·버전 정체 방지(awesome list·Organizr 반면교사)

### 3.2 절대 피해야 할 안티패턴
1. **대시보드가 크리덴셜 저장소화**(homepage 취약점 분석·bigiron) — 외부 API 키 없는 읽기 전용 유지
2. **보안 기본값 번복**(flare 0.6.8→0.6.9) — 기본값은 한 번 열면 못 닫음
3. **릴리스/버전 관리 정지**(Organizr 7년 공백) — `version.json`·시맨틱 배포 유지
4. **리브랜딩·도메인 이동**(LinkFree→BioDrop·LinkStack 리네임) — 도메인·브랜드 자산 보존
5. **서비스 종료 시 데이터 삭제**(BioDrop) — 번들 폴백 JSON이 보증 역할
6. **파이프라인 무감시**(awesome list) — 검증 미결합 스크래핑은 조용히 죽음
7. **스타 수를 건강도로 오인**(BioDrop 역설) — last release·archived 플래그 확인 습관
8. **Uptime Kuma형 과잉 구축**(전체 히스토리 저장·다중 알림 채널) — 규모 대비 유지보수 파산
9. **휠/스와이프의 과도한 preventDefault**(현재 데스크톱 휠 페이지네이션) — 스크롤 우선 존재 보완 필요(Track B)
10. **render-blocking 서드파티 CSS 과다**(Google Fonts mono 1개) — 소량 사용 폰트는 시스템 스택 대체

---

## 4. 현재 코드베이스 적용 고도화 청사진 (To-Be Upgrade Plan)

> 표기: [벤치마크 출처 / 현재 문제점 및 파일 경로 / 구현 방안 / 기대 효과 / 리스크·Breaking Change 여부]

### Track A — 즉시 투입·고임팩트 (기존 구조 유지, 1~2주 단위 실행 가능)

**A1. 검색·필터 재렌더를 DOM 유지형으로 전환**
- 출처: MDN `<template>`/DocumentFragment(https://developer.mozilla.org/en-US/docs/Web/API/HTMLTemplateElement) · web.dev INP ≤200ms(https://web.dev/articles/inp) · cmdk FAQ "2,000–3,000 items 자체 필터 한계"(https://cmdk.paco.me)
- 문제: `src/scripts/editorial-hub.js` L600–607 input마다 `renderServiceList()` → L351–385 전체 `innerHTML` 재생성+아이콘 `<img>` 재생성(캐시버스트 시 재다운로드)
- 방안: ① 초기 렌더 시 전체 카드 DOM을 1회 구축 ② 필터/검색은 `hidden` 토글+텍스트 노드만 갱신 ③ input에 200~300ms debounce(NN/g 반응시간 체계 기반 관례값) ④ 모바일 리스트에 `content-visibility:auto`+`contain-intrinsic-size`(`src/styles/editorial.css` .ed-index 계열)
- 효과: 검색 입력 지연 제거(long task 방지), 스케일 시 INP 예산 방어, 아이콘 재요청 제거
- 리스크: 낮음 — 페이지네이션·휠 핸들러와의 상호작용 회귀만 테스트 필요. jsdom 테스트(`tests/editorial-hub.test.mjs`) 업데이트 수반. Breaking Change 없음

**A2. 필터·검색·언어 상태 URL 직렬화**
- 출처: VS Code Marketplace filter 문법(https://code.visualstudio.com/docs/configure/extensions/extension-marketplace) · npm 검색 IA(https://docs.npmjs.com/searching-for-and-choosing-packages-to-download)
- 문제: 상태가 메모리+localStorage에만 존재 — 공유·복귀 시 소실(Phase 1 §1.4-2)
- 방안: `history.replaceState`로 `?q=&cat=&lang=` 동기화, 초기 로드 시 파라미터 복원(`editorial-hub.js` state 초기화부 L101–108에 반영). 정적 사이트라 서버 영향 없음
- 효과: 공유 가능한 검색·카테고리 링크, 뒤로가기 자연 동작
- 리스크: 낮음 — CSP 인라인 해시 재산출은 빌드가 자동 처리. Breaking Change 없음

**A3. 폰트 요청 1개 제거 — JetBrains Mono → 시스템 mono 스택**
- 출처: web.dev 폰트 로딩·LCP(https://web.dev/articles/lcp), 현재 `src/pages/index.astro` L138–143
- 문제: Google Fonts CSS가 렌더 블로킹 후보인데 사용처가 `.ed-brand-domain`·`.ed-search-kbd`·`.ed-footer-mono` 등 소량
- 방안: `--font-mono`를 `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`로 유지하고 Google Fonts 링크·preconnect 제거(`src/styles/global.css` L8 이미 시스템 폴백 포함)
- 효과: 요청 1개+render-blocking CSS 1개 제거, 첫 페인트 개선
- 리스크: 미미 — 모노폰트 모양 미변동 수준. Breaking Change 없음

**A4. 동기화 파이프라인 fail-visible — Actions 실패 알림**
- 출처: awesome list 파이프라인 사망 사례(alphaSeclab/sec-tool-list, Phase 2 §4) · `validate:data --live` 이미 존재(`.github/workflows/sync-projects.yml` L40–42)
- 문제: 스크래핑·KV 푸시 실패가 "커밋 부재"로만 가시 — 운영자가 늦게 인지
- 방안: sync-projects.yml에 실패 시 알림 스텝 추가(GitHub 이메일 기본+선택적 webhook), 성공 시에도 "N개 동기화" 요약 출력 강화(현재 CLI 로그만)
- 효과: 데이터 파이프라인 정지의 조기 감지 — 운영 리스크 최소화
- 리스크: 없음(워크플로만 수정). Breaking Change 없음

**A5. E2E 최소 세트+성능 예산 게이트**
- 출처: Phase 1 §4.4 공백, 라우트 3개(`/`, `/projects.json`, `/version.json`)+`/health` — Playwright 커버 비용 최소 · Lighthouse CI 예산
- 문제: E2E·체감 품질 회귀 게이트 부재 — A1 같은 렌더 리팩터링의 안전망 부재
- 방안: Playwright로 ① 허브 로드·카드 12개 렌더 ② 검색→필터→페이지네이션 시나리오 ③ `/projects.json` 스키마 스모크 ④ 데스크톱 뷰포트에서 휠 페이지네이션 모킹 검증. Lighthouse 예산(INP/LCP) CI 체크 추가(deploy.yml 검증 단계 연장)
- 효과: Track A~C 모든 변경의 회귀 방지망
- 리스크: 낮음 — CI 시간 증가(수 분). Breaking Change 없음

**A6. `llms.txt` 제공**
- 출처: Linktree가 에이전트용 인덱스를 공식 제공(https://linktr.ee/llms.txt) — 역차용
- 문제: 서비스 목록이 사람·HTML 중심 — AI 에이전트 발견성 표준 부재
- 방안: 빌드 인테그레이션(`astro.config.mjs` buildVersionIntegration 확장)에서 `dist/llms.txt` 생성(프로젝트 목록+설명+URL 마크다운)
- 효과: 에이전트 시대 발견성 — 비용 거의 0
- 리스크: 없음. Breaking Change 없음

### Track B — 핵심 기능·UX 고도화 및 차별화 (경쟁작 약점 공략, 1~2개월)

**B1. Worker cron 기반 실측 상태 점 + SVG badge API (최우선)**
- 출처: Gatus badge API·조건식(https://github.com/TwiN/gatus) · Cloudflare Monitors `consecutive_up/down`·전환 로그(https://developers.cloudflare.com/load-balancing/understand-basics/health-details/) · homepage `siteMonitor` HEAD→GET 폴백(https://gethomepage.dev/configs/services/) · 제약 수치 03d §5.1
- 문제: 상태 점이 'live' 상수(`projects-sync.mjs` L394) — `service-status.js`의 error 톤 도달 불가(Phase 1 §1.3-1)
- 방안: ① sync-projects cron과 별도 Worker Cron(5분, cron 한도 5개 내)이 각 `projects[].url` HEAD(폴백 GET) 체크 ② 2연속 실패→down·2연속 성공→up 히스테리시스 ③ **전환 시에만** KV `status:all` 키 갱신(1k writes/day와 무충돌) ④ `GET /status/<sub>/badge.svg` 엔드포인트(Worker에서 색 SVG 생성, wrangler.jsonc `run_worker_first` 배열에 추가) ⑤ 허브 카드 점이 `status:all` 참조+Degraded 3단 ⑥ 체크 UA `YunYun-Hub-Healthcheck/1.0`
- 효과: 벤치마크군 어디에도 없는 "자동 발굴+실측 상태 공개 API" 완성 — 점이 신뢰 오브젝트로 전환, badge는 README·문서 어디든 재사용
- 리스크: 중 — 크론 체크가 서비스에 주는 미소 부하(3,456 req/일/서비스), Workers cron 리전 동작의 명시적 보장 부재(`미확인` — 단일 리전 가정 설계). **기존 기능 Breaking 없음**(status 키 추가는 순수 확장)

**B2. 신규 서비스 first_seen·NEW 배지·/changelog·/rss.xml**
- 출처: openstatus 구독=email+RSS+webhook(https://github.com/openstatusHQ/openstatus) · Linear changelog(https://linear.app/changelog) · RSS 2.0(https://www.rssboard.org/rss-specification)
- 문제: 서비스 증감이 조용히 일어남 — 재방문 사유·구독 채널 부재(Phase 1 §1.4)
- 방안: ① 동기화에서 신규 서비스 first_seen을 registry/generated 메타에 기록(서비스당 1회) ② 14일 이내 항목에 `NEW` 배지(`editorial-hub.js` 카드 템플릿+`editorial.css`) ③ `/changelog` 정적 페이지(동기화 diff에서 Astro 빌드 타임 생성) ④ `/rss.xml` 정적 엔드포인트 ⑤ SSWR 패턴(03e §1.3)으로 갱신 시 diff만 반영하며 배지는 자연 페이드
- 효과: "살아있는 허브" 완성 — 재방문·구독 사유 창출, Linktree류에 없는 차별점
- 리스크: 낮음 — first_seen 이력 이전 데이터는 배정 불가(초기값=현재 updatedAt). Breaking Change 없음

**B3. 커맨드 팔레트(APG Combobox vanilla) + 최근 사용 항목**
- 출처: cmdk UX 기준(https://cmdk.paco.me)·APG Combobox 계약(https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) — React 의존 없이 vanilla 구현
- 문제: `/` 포커스만 존재, 카드 간 키보드 탐색·빠른 실행 없음(Phase 1 §3.4-6)
- 방안: 검색 input을 combobox로 확장(`aria-expanded`·`aria-activedescendant`·Down/Up/Enter/Escape), 결과에서 Enter로 서비스 열기, 최근 열기 3개를 localStorage(`yunyun_hub_prefs_v1` 확장)로 상단 고정
- 효과: 파워유저 실행 속도 — npm/VS Code급 탐색 UX를 번들 0으로
- 리스크: 낮음 — 키보드 핸들러 충돌(←/→ 페이지네이션과의 우선순위)만 조정. Breaking Change 없음

**B4. 정렬·결과 건수·카드 메타 노출 + 휠 UX 보완**
- 출처: npm 정렬 원칙(https://docs.npmjs.com/searching-for-and-choosing-packages-to-download) · VS Code 카드 메타 · Organizr 교훈(릴리스 정체 가시화)
- 문제: 정렬 고정(order), 건수 표시 없음, 카드에 최근 갱신 정보 없음 · 데스크톱 휠 페이지네이션이 스크롤과 충돌 가능(Phase 1 §3.4-1)
- 방안: ① 정렬 토글(기본 order/이름순/최근 동기화 변경순) ② 검색 결과 "N개" 표시 ③ 카드에 `updatedAt`·상태 점(A1과 결합) 노출 ④ 휠은 내부 스크롤 우선 유지+페이지 하단 도달 시에만 전환(현재 `canScrollListInternally` 로직 유지, 임계값 40→소폭 상향 검토)
- 효과: 탐색 신뢰성+입력 마찰 감소
- 리스크: 낮음. Breaking Change 없음

**B5. 데이터 스키마 진화 — 카테고리 그룹 배열화**
- 출처: BioDrop `links[].group`(03c §1.2) · homepage 그룹 중첩(03a §1)
- 문제: `category`가 `'·'` 구분 자유 텍스트 — 파서 취약(`deriveCategoryTokens`), 폴백 체인 3단 중복(`index.astro` L60–63)
- 방안: `schemaVersion: 2`로 `category: { groups: string[] }`(또는 `groups[]`) 도입+`shared/projects-schema.mjs`에 v1↔v2 변환 계층. 스크래핑 폴백 텍스트는 `groups:['웹 서비스']`로 정규화. 소비측 폴백 체인을 어댑터 1곳(`neural-hub/adapter.js`)으로 집중
- 효과: 타입 안전 카테고리, 칩 분류 견고화, 중복 폴백 제거
- 리스크: 중 — KV 기존 페이로드와의 호환 기간 필요(Worker는 v1·v2 모두 검증하도록 이중 지원). **Breaking Change 있음**(스키마 버전 이행 절차 수반 — 폴백 번들 선갱신 필요)

**B6. 토큰 의미 쌍 정규화(라이트 테마 준비)**
- 출처: Tailwind 4 `@theme`(https://tailwindcss.com/docs/theme) · shadcn 의미 쌍(https://ui.shadcn.com/docs/theming)
- 문제: 다크 단일·2층 토큰이 브랜드 특화 명명(`night-*`, `ed-*`) — 라이트 확장 시 수정 범위 불명확
- 방안: `editorial.css` `ed-*` 토큰을 background/foreground/primary/muted/accent/border/ring 쌍으로 정규화(값은 현재 그대로) — 라이트 값은 도입하지 않음(D4)
- 효과: 추후 라이트 테마가 "값 추가" 작업으로 전환, 토큰 재래핑 층 단순화
- 리스크: 낮음 — 값 불변 리팩터링. Breaking Change 없음

### Track C — 구조적 리팩토링·성능 스케일링 (장기, 분기 단위)

**C1. 허브 PWA — Service Worker cache-first 오프라인**
- 출처: MDN 캐싱 전략(https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching) · flare 오프라인 기본값(03c §2.2)
- 문제: manifest만 존재, 오프라인에서 허브 자체가 실패(Phase 1 §1.3-5)
- 방안: SW에 정적 자산 cache-first+`projects.json` network-first(fallback 캐시) 전략, 버전 폴링과 충돌 없도록 SW는 자산 캐시만 담당(데이터 갱신은 기존 폴링 유지)
- 효과: 오프라인·저속 환경에서 허브 가용 — 디렉토리 허브로서 신뢰 상향
- 리스크: 중 — 캐시 무효화 버그 시 stale UI. `version.json` 폴링과의 역할 분리 명확화 필수. Breaking Change 없음(신규 파일)

**C2. 대규모 서비스 수 대응 — 검색 인덱스·가상화 확장 경로**
- 출처: fuse.js ~6.8kB(https://github.com/krisk/Fuse)·minisearch BM25(https://github.com/lucaong/minisearch)·TanStack Virtual 100k rows 데모(https://tanstack.com/virtual/latest)
- 문제: 현재 선형 필터+전체 DOM — 서비스 수백 개 이상에서 A1으로도 한계
- 방안: ① 서비스 50+ 도달 시 fuse.js 도입(번들 +6.8kB 승인) ② 500+ 도달 시 TanStack Virtual-core 도입·모바일 리스트 가상화 ③ 동기화 스크래핑에 동시성 상한(p-limit류, 8) 도입 — Actions 10분 타임아웃 방어
- 효과: 수백~수천 서비스에서도 응답성 유지
- 리스크: 낮음(트리거 기반 도입이라 현재 비용 0). Breaking Change 없음

**C3. 다국어 정적 라우트(`/en/`) + View Transitions**
- 출처: Astro i18n `prefixDefaultLocale:false`+fallback rewrite(https://docs.astro.build/en/guides/internationalization/) · `@view-transition { navigation: auto; }`(https://docs.astro.build/en/guides/view-transitions/)
- 문제: 언어가 클라이언트 토글만 — 영문 콘텐츠가 SEO 비가시(Phase 1 §1.4-6)
- 방안: ① `src/pages/en/` 미러(인덱스·404·privacy·terms)+`i18n.fallback` ② 언어 토글이 `/en/` 라우트 이동으로 전환(localStorage 유지) ③ 페이지 전환은 zero-JS `@view-transition` at-rule(ClientRouter 불도입 — CSP 해시 관리 복잡성 회피)
- 효과: 영문 발견성(SEO)·공유 가능한 언어 상태
- 리스크: 중 — 빌드 산출물 2배(4페이지 수준이라 소폭), i18n 문자열의 정적 주입 필요(I18N 사전 SSR 연동). **라우트 추가라서 기존 URL Breaking 없음**

**C4. 상태·이벤트 이력의 운영 스키마 (status 이벤트 로그)**
- 출처: Cloudflare event log=전환만 기록(https://developers.cloudflare.com/load-balancing/understand-basics/health-details/) · openstatus 인시던트 타임라인
- 문제: B1의 `status:all`은 현재 상태만 — "언제 어떻게 죽었나" 이력 없음
- 방안: 전환 발생 시 `status:history`(최근 N=100 이벤트 롤링) 키에 append(KV 쓰기 1회/전환 — 한도 내) + `/changelog`에 상태 이벤트 섹션 통합
- 효과: 서비스 신뢰도의 공개 증명 — SaaS status page의 핵심 UX를 자체 데이터로
- 리스크: 낮음 — 읽기 전용 확장. Breaking Change 없음

**C5. 허브 자체 아이콘 자산 계층**
- 출처: homepage·dashboard-icons 이름 매핑(https://github.com/homarr-labs/dashboard-icons) · flare MDI 내장(03c §2.2) · littlelink 브랜드 CSS 자체 호스팅
- 문제: 아이콘이 각 서브도메인 원본 직로드 — 서비스 장애·느린 CDN에 허브 렌더 품질 종속(Phase 1 §4.1-3)
- 방안: 동기화가 아이콘을 검증 후 허브 도메인 자산(예: `/icons/<id>.svg` — R2/정적 번들)으로 미러링, 원본 URL은 `source` 메타로 보존. `validateIconUrl` 가드는 그대로 유지·강화
- 효과: 렌더 안정성+허브가 아이콘 캐시 정책 통제(SWR 헤더 일원화)
- 리스크: 중 — 아이콘 라이선스·갱신 주기 관리 필요. **Breaking Change 없음**(폴백 순서 확장)

---

## 5. 실행 우선순위 요약 (의사결정권자용)

| 순위 | 항목 | Track | 왜 먼저인가 |
|---|---|---|---|
| 1 | B1 실측 상태 점+badge API | B | 최대 격차(#1) 해소+경쟁작에 없는 차별점 완성 |
| 2 | A1 렌더 전환+A2 URL 상태 | A | 격차 #3·#4 해소, 저비용·고체감 |
| 3 | B2 changelog/RSS/NEW 배지 | B | 격차 #2 해소 — 재방문 사유 창출 |
| 4 | A5 E2E+성능 예산 | A | 이후 모든 변경의 안전망 |
| 5 | A3·A4·A6 저비용 3종 | A | 폰트 1개 제거·fail-visible·llms.txt |
| 6 | B3~B5 UX·스키마 고도화 | B | 차별화 심화, B5는 스키마 이행 절차 필요 |
| 7 | C1~C5 스케일링·구조 | C | 트리거 기반(서비스 수·요구 발생 시) |

## 6. 검증된 1차 출처 목록 (실제 확인)

**공식 문서**
- https://docs.astro.build/en/guides/view-transitions/ · https://docs.astro.build/en/guides/internationalization/
- https://developers.cloudflare.com/kv/platform/limits/ · https://developers.cloudflare.com/workers/platform/limits/ · https://developers.cloudflare.com/workers/static-assets/routing/worker-script/ · https://developers.cloudflare.com/durable-objects/platform/pricing/ · https://developers.cloudflare.com/kv/api/read-key-value-pairs/ · https://developers.cloudflare.com/health-checks/ · https://developers.cloudflare.com/load-balancing/monitors/ · https://developers.cloudflare.com/load-balancing/understand-basics/health-details/
- https://web.dev/articles/inp · https://web.dev/articles/lcp · https://web.dev/articles/optimize-long-tasks · https://web.dev/articles/content-visibility
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLTemplateElement · https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching · https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events · https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- https://www.w3.org/WAI/ARIA/apg/patterns/combobox/ · https://www.w3.org/WAI/ARIA/apg/patterns/menubar/ · https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/ · https://www.w3.org/TR/WCAG21/#animation-from-interactions
- https://tailwindcss.com/docs/theme · https://tailwindcss.com/docs/dark-mode · https://ui.shadcn.com/docs/theming
- https://docs.npmjs.com/searching-for-and-choosing-packages-to-download · https://code.visualstudio.com/docs/configure/extensions/extension-marketplace
- https://www.rssboard.org/rss-specification · https://www.rfc-editor.org/rfc/rfc4287 · https://www.nngroup.com/articles/response-times-3-important-limits/

**GitHub 저장소(수치 직접 확인)**
- https://github.com/gethomepage/homepage · https://github.com/homarr-labs/dashboard-icons · https://github.com/homarr-labs/homarr
- https://github.com/Lissy93/dashy · https://github.com/linuxserver/Heimdall · https://github.com/causefx/Organizr
- https://github.com/louislam/uptime-kuma · https://github.com/TwiN/gatus · https://github.com/bluewave-labs/Checkmate · https://github.com/openstatusHQ/openstatus
- https://github.com/EddieHubCommunity/BioDrop · https://github.com/soulteary/flare · https://github.com/sethcottle/littlelink · https://github.com/LinkStackOrg/LinkStack
- https://github.com/sissbruecker/linkding · https://github.com/shaarli/Shaarli · https://github.com/krisk/Fuse · https://github.com/lucaong/minisearch · https://github.com/tanstack/virtual · https://github.com/vercel/swr · https://github.com/dip/cmdk · https://github.com/timc1/kbar
- https://github.com/statping-ng/statping-ng.github.io · https://github.com/statping/statping · https://github.com/alphaSeclab/sec-tool-list

**이슈·토론·커뮤니티**
- uptime-kuma: https://github.com/louislam/uptime-kuma/issues/3039 · /2820 · /3460 · /2302 · /3285 · /4223 · /1534
- BioDrop 리브랜딩: https://github.com/EddieHubCommunity/BioDrop/discussions/8791
- HN: https://news.ycombinator.com/item?id=49926414 · id=40093558 · id=24363302 · id=31636036 · id=31636570 · id=31302419 · id=21333522 · id=50351311 · id=12552176
- Reddit: https://www.reddit.com/r/MarketingAutomation/comments/zxitpa/ · https://www.reddit.com/r/selfhosted/comments/17sly19/ (본문 일부 미확인)
- 분석·블로그: https://dev.to/osalt/the-link-in-bio-oss-market-never-had-a-grafana-and-its-quietly-dying-anyway-may-2026-1he1 · https://nick-web.co.uk/gatus-tiny-vps/ · https://www.bigiron.cc/guides/self-hosted-dashboards-homepage-vs-homarr-vs-heimdall-vs-dashy · https://www.anvilsecure.com/blog/vulnerabilities-in-homepage-dashboard.html · https://sspai.com/post/71555 · https://homelabstarter.com/homelab-dashboard-homarr-dashy/ · https://rupa.pro/blog/why-is-linktree-so-expensive

**상용 공식**
- https://linktr.ee · https://linktr.ee/s/pricing · https://linktr.ee/llms.txt · https://carrd.co/pro · https://beacons.ai/i/pricing · https://komi.io/pricing · https://link.bio/pricing · https://direct.me/pricing/ · https://linear.app/changelog · https://github.blog/changelog/ · https://gethomepage.dev/configs/services/

**미확인 항목(추측 배제)**
- 개별 link-in-bio 서비스(Beacons/Komi/direct.me)의 커뮤니티 스레드, Reddit 일부 스레드 본문, GitHub Topics 페이지 재검증, Workers cron 실행 리전의 분산 보장, start.me/Raindrop.io 공식 문서, flare HN 스레드 존재
