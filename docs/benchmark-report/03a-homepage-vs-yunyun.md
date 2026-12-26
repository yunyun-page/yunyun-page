# [Phase 3-a] gethomepage/homepage vs yunyun-page — 전 6축 대조

작성일: 2026-12-26
대상: **gethomepage/homepage** — ★34,239 · GPL-3.0 · Next.js/TypeScript · v2.11.0(2026-12-22) · 마지막 커밋 2026-12-26 · open issues 1
출처: https://github.com/gethomepage/homepage · https://gethomepage.dev/configs/services/

---

## 1. 기능 완성도 및 엣지 케이스

| 기능 | homepage | yunyun-page 현재 | 격차 판정 |
|---|---|---|---|
| 서비스 자동 발굴 | Docker label/K8s annotation 자동 인식 | Cloudflare DNS 레코드(A/AAAA/CNAME) 자동 발굴 | **동격** — 데이터 소스가 다를 뿐 발굴 철학 동일 |
| 수동 오버라이드 | `services.yaml` 직접 편집 | `projects.registry.json` overrides | 동격 |
| 상태 실측 | `siteMonitor`(HTTP HEAD→GET 폴백) + `ping`(ICMP) 응답시간 표시 | 없음 — 상태 점은 레지스트리 `status` 정적값('live' 상수) | **치명적 격차** |
| 아이콘 | 이름만 쓰면 dashboard-icons(3,400+) CDN 자동 매핑 | 각 서브도메인 favicon 직접 로드 + `favicon.ico` 폴백 | 격차 — 아이콘 품질이 각 서비스에 종속 |
| 그룹핑 | 중첩 가능한 Group | 카테고리 문자열 토큰화(`'·'` 구분) | 부분 격차 — 계층 구조 없음 |
| 위젯/라이브 데이터 | 150+ 서비스 통합 위젯 | 없음 | 격차이나 **도입 판단 유보** — yunyun-page는 "외부 비밀 없는 읽기 전용 허브"가 보안 강점(§5) |
| 검색/필터 | 없음(브라우저 검색에 의존) | 클라이언트 검색+카테고리 칩 | **역방향 격차** — yunyun-page 우위 |
| i18n | Crowdin 다국어 | KO/EN 클라이언트 토글(라우트 없음) | 상호 보완(03e §A-2 참조) |
| 접근 제어 | Board 공개/사용자·그룹 권한(Homarr 참조) | 불필요(전부 공개) | 대상 아님 |

**엣지 케이스 대조:**
- 서비스 다운: homepage는 siteMonitor가 즉시 반영 · yunyun-page는 DNS 레코드가 살아있으면 'live' 표시(감지 불가)
- 대량 서비스: homepage는 YAML 수백 항목도 그리드로 처리 · yunyun-page는 적응형 페이지네이션으로 처리하나 검색 재렌더 비용 증가(03e §4)
- 메타 누락: homepage는 description 생략 가능 · yunyun-page는 `${hostname} 웹 서비스` 폴백(`scripts/lib/projects-sync.mjs` L369) — 자동 생성 텍스트의 품질 저하

## 2. UX/UI 및 인터랙션

- homepage: 정보 밀도 높은 그리드+위젯, `statusStyle`(dot/basic) 상태 스타일 선택, 테마 시스템(다크/라이트+color 변수). 단 UI 편집기 없음, 초기 설정 진입장벽
- yunyun-page: Night Halftone 단일 다크 토큰(`src/styles/global.css` L16–51), 에디토리얼 레이아웃, 노스크롤 데스크톱 설계. **미학적 일관성은 오히려 우위**
- 격차: homepage의 상태 점은 **실측 응답시간까지 시각화** · yunyun-page의 점은 장식(Phase 1 §1.3-1)
- 피해야 할 것: homepage처럼 설정이 여러 YAML로 분산되는 패턴 — yunyun-page의 단일 registry는 유지 가치 있음

## 3. 아키텍처 및 코드베이스 설계

| 항목 | homepage | yunyun-page |
|---|---|---|
| 렌더링 | Next.js SSR/CSR (서버 상주) | Astro 정적 + 바닐라 JS(`src/scripts/editorial-hub.js`) |
| 데이터 | `services.yaml` + docker socket + K8s API | DNS API → 스크래핑 → `projects.generated.json` → KV |
| 상태 관리 | React 상태+위젯별 fetch | 모듈 레벨 `state` 객체(`editorial-hub.js` L101–108) |
| 빌드/배포 | Docker 이미지 | GitHub Actions → Cloudflare Workers Static Assets |
| 확장 구조 | 위젯 추가=코드 기여 필요 | 스키마 필드 추가(`shared/projects-schema.mjs`)만으로 데이터 확장 |

**차용 가능 패턴:**
1. **siteMonitor 모델**: 서비스 정의에 `siteMonitor` 필드를 추가해 HTTP 체크 대상을 선언 — yunyun-page 스키마에 `monitor?: { url, expectedStatus }` 확장의 원형
2. **dashboard-icons 이름 매핑**: 오버라이드에 `icon` 미지정 시 아이콘 이름 규칙으로 자동 부여하는 폴백 계층 (https://github.com/homarr-labs/dashboard-icons)
3. **그룹 중첩 데이터 모델**: `category` 자유 텍스트 → `category: string[]`(토큰 배열) 또는 슬러그 참조로 스키마 진화

## 4. 성능 및 최적화
- homepage: Next.js 서버 런타임 필요, RAM ~50MB 주장(https://homelabstarter.com/homelab-dashboard-homarr-dashy/). 위젯 다수 시 클라이언트 fetch 폭증
- yunyun-page: 프레임워크 런타임 0, `_astro/*` immutable 캐시, SSR 인라인 데이터. **정적 허브로서 성능 구조 우위** — 이 우위를 훼손하지 않는 선에서 상태·아이콘 격차만 메우는 것이 정답(Track A/B 방향 결정 근거)

## 5. 안정성, 보안 및 운영성
- homepage 리스크(1차 확인): 위젯 API 키가 대시보드에 저장됨 → 인프라 크리덴셜 노출 표면(https://www.bigiron.cc/guides/self-hosted-dashboards-homepage-vs-homarr-vs-heimdall-vs-dashy) · 실제 취약점 분석 존재(https://www.anvilsecure.com/blog/vulnerabilities-in-homepage-dashboard.html) · Docker socket 마운트 보안 이슈
- yunyun-page: 시크릿은 Actions/env에만 존재, Worker는 읽기 전용, CSP 해시 자동 주입 — **보안 포지션이 오히려 강함. 유지할 것**
- 라이선스: homepage GPL-3.0 — **코드 복사 시 파생물 GPL 의무. 패턴 참조는 자유, 코드 차용은 피함**(청사진에서 독립 재구현 명시)

## 6. 실제 사용자 피드백
- 칭찬: "커뮤니티 표준 추천"(https://www.bigiron.cc/guides/... , https://homelabstarter.com/...) · 자동 발굴+아이콘 시스템 완성도
- 불만 Top: ① 설정 YAML 분산 ② 위젯별 API 키 필요 ③ UI 편집기 부재 ④ Homarr 대비 초기 진입장벽(Reddit 비교 스레드 본문 — `미확인`)
- 이탈 트리거: 위젯 통합이 필요해지면 Homarr로 이동하는 사례 언급(HN/Reddit — `미확인`)

## 7. homepage의 미해결 Gap (yunyun-page 공략 기회)
1. **SEO/발견성**: 대시보드는 로그인 뒤에 있어 공개 디렉토리 SEO와 무관 — yunyun-page의 JSON-LD+sitemap+`/projects.json` 공개 API는 homepage에 없는 영역
2. **변경 피드**: 서비스 추가/제거 이력 알림 없음 — `/changelog`+RSS로 공략(03d §4)
3. **단일 사업자 큐레이션**: homepage는 개인 homelab용 — 공식 사업자 서비스 포트폴리오의 "신뢰 브랜딩"(사업자 정보, 정책 페이지)은 yunyun-page 고유 영역

---
다음: `03b-linktree-vs-yunyun.md`
