# [Phase 3-b] Linktree vs yunyun-page — 기능·UX·피드백 대조

작성일: 2026-12-26
대상: **Linktree** — 상용 SaaS(linktr.ee), 2016년 설립, 2022년 $110M 조달($1.3B 밸류). GitHub 비공개.
출처: https://linktr.ee · https://linktr.ee/s/pricing · https://linktr.ee/llms.txt

---

## 1. 기능 완성도 및 엣지 케이스

| 기능 | Linktree | yunyun-page 현재 | 격차 |
|---|---|---|---|
| 링크(서비스) 표시 | 무제한(Free 포함) | 12개 서비스(DNS 발굴) | 동등 |
| **link scheduling** | 표시 시작/종료 시간 예약 | 없음 | 격차 — "이벤트성 서비스 공지" 유스케이스 |
| **priority links** | 상단 고정(Paid) | `order` 필드로 완전히 가능 | **동격**(무료로) |
| 임시 링크/공지 배너 | 큐레이션 기능 | 없음 — 레지스트리에 `coming_soon` 상태만 존재(`shared/projects-schema.mjs` L4) | 격차 |
| analytics | 내장(클릭수 등) | 없음 — Cloudflare Analytics만 `미확인` | 격차 — 단, 프라이버시 우위 |
| 썸네일/미디어 | 링크별 이미지 | favicon만 | 부분 격차 |
| SEO | server-rendered 프로필+sitemap | Astro 정적+sitemap+JSON-LD | **동등 이상**(yunyun-page 우위 — JSON-LD Organization/WebSite 내장) |
| 에이전트 발견성 | `llms.txt` 공식 제공 | 없음 | 신규 격차 — `llms.txt`(에이전트용 인덱스)는 2024~ 표준 트렌드 |
| 상태 표시 | 없음(링크 도구) | 상태 점(장식) | **역방향 격차** — yunyun-page 고유 기능 |

**엣지 케이스:** Linktree는 서비스가 링크 대상 사이트의 가용성을 검증하지 않음 — yunyun-page의 "허브가 서비스 집합을 소유" 구조에서는 검증 의무가 오히려 더 큼(모순적 격차: 상태 점이 있는데 실측이 없는 현재 구조가 최악의 조합).

## 2. UX/UI 및 인터랙션 디자인
- Linktree UX의 본질: **단일 컬럼 스택 + 프로필 헤더 + 테마**. 모바일 퍼스트.
- yunyun-page: 데스크톱 2열 노스크롤 그리드+모바일 리스트 — 정보 밀도가 높은 "디렉토리" UX로 차별화됨. Linktree 모방은 **정답이 아님**.
- 차용점:
  1. **프로필/브랜드 헤더의 완성도** — Linktree는 아바타+바이오+인증 배지로 "신뢰"를 먼저 보여줌. yunyun-page는 사업자 정보가 푸터에만 있음(`src/pages/index.astro` L297–313) — 히어로에 사업자 인증 요약을 올리는 개선 여지
  2. **link scheduling의 UX 언어**("이 링크는 12/31까지 표시") — 임시 서비스 공지에 재사용 가능
  3. 테마/스킨은 **도입하지 않음** — 단일 브랜드 정체성(Night Halftone)이 사업자 허브에는 더 적합

## 3. 아키텍처 (참조 수준)
- Linktree: 비공개 SaaS, 서버 렌더+앱/웹. 아키텍처 세부 `미확인`.
- 비교 포인트만: HN 평가 — "Linktree is a billion dollar business and it's basically a key value store."(https://news.ycombinator.com/item?id=49926414) → yunyun-page의 실제 KV 구조는 이 농담을 그대로 구현한 셈. 데이터 모델의 단순함이 스케일 증명.

## 4. 성능
- Linktree 프로필은 전 세계 CDN 서빙+이미지 최적화. 세부 수치 `미확인`.
- yunyun-page: Workers Static Assets+KV — 동일한 엣지 전략. 격차 없음.

## 5. 안정성·보안·운영성·라이선스/가격
- **가격 모델 대조(핵심 참고점)**:
  - Linktree: Free(무제한 링크+판매) → Starter/Pro/Premium(브랜딩 제거·고급 analytics 유료 게이트)
  - Carrd: $19/년부터, 무료 코어 완전 개방(https://carrd.co/pro)
  - yunyun-page: 자체 운영, 외부 의존 없음 — **"무료 완결+부가 유료" 게이팅 문제 자체가 없음**
- 불만 사례(1차 확인): 가격 불만 3rd-party 분석(https://rupa.pro/blog/why-is-linktree-so-expensive) · analytics 오작동 스레드(https://www.reddit.com/r/MarketingAutomation/comments/zxitpa/linktree_analytics_not_working/) · 모바일 앱 철수(https://news.ycombinator.com/item?id=49513879)
- 교훈: 유료 게이팅이 핵심 쓸모를 닫으면 오픈소스 대체재 카테고리가 생겨남(Phase 2 §1-A-4) — yunyun-page는 공개 데이터 API(`/projects.json` CORS `*`)를 계속 유지하는 것이 이 카테고리에서의 신뢰 차별점

## 6. 실제 사용자 피드백 및 이탈 트리거
- 칭찬: 무료 티어의 쓸모 완결성, 설정 간편함
- 불만 Top(수집된 것): ① 가격 인상 대비 기능 ② analytics 신뢰성 ③ 앱 지원 축소 ④ 브랜딩 제거가 최상위 플랜에만 ⑤ 커스텀 도메인 유료 — (⑤는 yunyun-page에 무의미)
- 이탈 트리거: 가격+커스터마이징 한계 → Carrd/셀프호스트로 이동이 반복 언급됨(Phase 2 §4 클론 소멸 사례의 역방향)

## 7. Linktree의 미해결 Gap (yunyun-page 공략 기회)
1. **서비스 상태/헬스 개념 부재** — 링크 도구는 본질적으로 불가. yunyun-page는 소유 서비스라 가능
2. **공개 데이터 API 부재** — 링크 데이터를 기계가 읽을 수 없음(SSH JSON은 비공개). `/projects.json`은 이미 공개
3. **llms.txt** — 에이전트 발견성 표준 미도입(공식 제공하는 링크트리와 반전: 이건 역차용 가능)
4. **changelog/신규 링크 알림** — 구독자가 링크 추가를 알 방법 없음

---
다음: `03c-datasource-vs-yunyun.md`
