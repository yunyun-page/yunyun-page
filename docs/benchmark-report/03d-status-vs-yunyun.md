# [Phase 3-d] 상태 실측 벤치마크 — Gatus + Uptime Kuma + openstatus + Cloudflare Monitors vs yunyun-page

작성일: 2026-12-26
yunyun-page 현재 상태 표시의 실체(Phase 1 §1.3-1): 상태 점은 레지스트리 `status` 정적값 또는 상수 `'live'`(`scripts/lib/projects-sync.mjs` L394)이며, `service-status.js`의 `error/offline` 톤은 데이터 파이프라인상 도달 불가능 코드. 즉 **상태 기능은 존재하지만 실측이 없는 "장식" 상태**다.

---

## 1. Gatus (TwiN/gatus) — 정답 형태

- 수치: ★13,221 · Apache-2.0 · Go · v5.38.0(2026-10-28) (https://github.com/TwiN/gatus , https://gatus.io)
- 체크 메커니즘: YAML 선언형 엔드포인트, 기본 interval 60s(권장: 간단 체크 30s/복잡 체크 5m), 프로브 HTTP/TCP/UDP/SCTP/ICMP/DNS/WebSocket/gRPC/SSH/TLS 인증서/도메인 만료(RDAP·WHOIS는 최소 5m), 기본 동시성 3, 기본 timeout 10s
- 조건식: `[STATUS] == 200`, `[RESPONSE_TIME] < 300`, `[CERTIFICATE_EXPIRATION] > 48h`
- **핵심 차용점 1 — SVG badge API**: `/api/v1/endpoints/{key}/uptimes/{duration}/badge.svg`, `/health/badge.svg`, shields.io 형식(`/badge.shields`). 외부 사이트가 `<img>` 한 줄로 상태 배지를 임베드
- **핵심 차용점 2 — read-only 상태 API**: `GET /api/v1/endpoints/statuses` — UI와 외부 소비자가 같은 데이터를 읽음
- 한계(HN 110pt 스레드): 단일 위치 모니터링의 SPOF 지적 (https://news.ycombinator.com/item?id=24363302) — Cloudflare Workers는 전역 엣지에서 cron이 돌므로 이 한계를 구조적으로 회피 가능
- 라이선스: Apache-2.0 — 패턴 참조 자유(GPL보다 자유롭다)

## 2. Uptime Kuma — 규모의 증거와 함정

- 수치: ★95,933 · MIT · v2.5.13(2026-12-01) · Node 상주+SQLite (https://github.com/louislam/uptime-kuma)
- 체크: 최소 20s interval, HTTP(s)/TCP/Keyword/JSON Query/WebSocket/Ping(ICMP)/DNS/Push/Steam/Docker
- UI: Vue 3 SPA + 다중 status page(도메인 매핑) + WebSocket 실시간 + ping chart + SSL 만료 표시
- **함정(1차 이슈 확인)**:
  - 메모리 불안정: #3039 "Highly inconsistent memory usage", #2820 "Possible memory leaks", #3460
  - SQLite 잠금: #2302 "SQLITE_BUSY: database is locked"
  - 알림 복잡도: #3285(알림 개수 제한), #4223(다중 알림 누락), #1534(알림 번들링)
  - 리소스 비교: 8개 체크 기준 Kuma RAM ~160MB vs Gatus ~19MB (https://nick-web.co.uk/gatus-tiny-vps/)
- **판정**: 상주 서버+SQLite+WebSocket 구조는 Cloudflare Workers 무료 한도(CPU 10ms, 100k req/day, KV 쓰기 1k/day)와 **구조적으로 양립 불가**. 도입 후보가 아니라 "무엇을 하지 말지"의 근거로 사용. 차용은 "모니터→heartbeat→집계 상태" 3계층 모델뿐.

## 3. openstatus — 구독 채널과 데이터 모델

- 수치: ★9,332 · AGPL-3.0 · TS(+Go checker) (https://github.com/openstatusHQ/openstatus)
- 27 리전×3 클라우드 병렬 체크, 상태 페이지는 체크 결과의 **파생 뷰**("the page shows what the checks measure")
- 구독자 알림: **email + RSS + webhook** — RSS가 1급 채널로 포함된 실전 사례
- 인시던트 타임라인(severity/commander), 유지보수 윈도, YAML/Terraform IaC로 모니터 정의 관리
- **차용점**: ① 상태 페이지=파생 뷰(수동 입력 없음) ② 구독은 RSS부터 ③ 모니터 정의를 선언형 파일로(registry 패턴과 동일 구조 확인)
- 라이선스 주의: AGPL-3.0 — 코드 차용 금지, 패턴만 참조

## 4. Cloudflare Health Checks/Monitors — 자체 구현의 이론 근거

- 출처: https://developers.cloudflare.com/health-checks/ · https://developers.cloudflare.com/load-balancing/monitors/ · https://developers.cloudflare.com/load-balancing/understand-basics/health-details/
- 판정 로직: 지역당 3 DC 체크 → 과반(quorum) 통과 시 그 지역 healthy → 과반 지역 healthy 시 엔드포인트 healthy
- **`consecutive_up`/`consecutive_down` 히스테리시스** — 1회 실패로 즉시 전환하지 않음
- 3단 상태: Healthy / Degraded(일부 다운) / Critical(임계 이하)
- **event log: 상태 전환만 기록**(모든 체크 결과가 아님)
- 가격: Standalone Health Checks는 **Free 플랜 미제공**(Pro 10개/Business 50개) → 자체 구현의 경제적 정당성

## 5. yunyun-page "Worker+KV 경량 상태 점" 설계 (종합)

### 5.1 제약 조건 (1차 문서 수치)
- Workers Free: 100,000 req/day, CPU 10ms/req(평균 Worker ~2.2ms), Cron Triggers 5개/계정 (https://developers.cloudflare.com/workers/platform/limits/)
- KV Free: 100,000 reads/day, 1,000 writes/day, 동일 키 1 write/초, value 25MiB (https://developers.cloudflare.com/kv/platform/limits/)
- 단일 cron의 서브도메인 HTTP 체크: 12개 서비스 × 매 5분 = 하루 3,456 fetch — Workers fetch 한도 내(문서: subrequest 50/req — 12개를 1회 cron에서 처리 가능)

### 5.2 설계안 (벤치마크 종합)
1. **체크**: Worker Cron(예: 5분 주기)이 각 `projects[].url`에 HEAD(실패 시 GET 폴백 — homepage siteMonitor 패턴, 03a §1)를 수행, `expectedStatus`·`RESPONSE_TIME` 조건 평가(Gatus 조건식 축소판)
2. **히스테리시스**: Cloudflare Monitors 규칙 — `2연속 실패 → down`, `2연속 성공 → up`(1회 플래핑 무시)
3. **저장**: 상태 **전환 시에만** KV 쓰기 — `status:all` 단일 키에 `{ id: { state: 'up'|'degraded'|'down'|'error', since, latencyMs, lastCheckedAt } }` 롤링 요약(Uptime Kuma의 전체 히스토리 저장을 하지 않음으로써 메모리·쓰기 한도 회피). 쓰기는 전환 발생 시에만 발생 → 1,000 writes/day 한도와 사실상 무충돌
4. **서빙**: ① 허브 카드의 상태 점이 `status:all`을 참조 ② **`GET /status/<sub>/badge.svg`** — Gatus badge 패턴을 Worker로 재구현(색상 SVG 동적 생성, 읽기만 하므로 CPU 무시 가능) ③ `/health`에 개별 서비스 상태 집계 추가
5. **SPOF 회피**: Workers cron은 Cloudflare 엣지에서 실행 — Gatus HN 스레드의 단일 위치 모니터링 한계를 구조적으로 회피. 단, "지역별 quorum"까지는 불가(단일 리전 cron) — `미확인`: Workers cron의 실행 리전 분산 동작은 공식 문서상 명시적 보장 부재
6. **알림**: Uptime Kuma의 알림 복잡도 이슈를 회피 — 알림 채널은 RSS(changelog) 1개로 제한(03e §6)

### 5.3 트레이드오프 명시
- cron 체크는 실측이므로 "서비스가 느리지만 응답함"의 임계값 판단이 필요 — 조건식 임계(예: 3s)는 registry에서 선언
- 체크가 서비스에 미소량 부하를 줌(12개 × 288회/일 = 3,456 req/일/서비스) — 무시 가능하나 서비스 측 로그에 기록됨. User-Agent 식별(`YunYun-Hub-Healthcheck/1.0`) 필수(기존 스크래핑 UA 관례 `projects-sync.mjs` L256 연장)
- 상태 점이 실측이 되면 "빨간 점"이 실제로 찍히는 순간의 UX 책임이 생김 — Degraded 중간 상태(Homepage/Cloudflare 공통 패턴)로 완화

---
다음: `03e-ux-performance-vs-yunyun.md`
