# [Phase 3-c] BioDrop(구 LinkFree) + flare vs yunyun-page — 데이터 모델·아키텍처·실패 교훈

작성일: 2026-12-26
대상 1: **BioDrop** — ★5,666 · MIT · Next.js · 2024-07-01 **archived**
출처: https://github.com/EddieHubCommunity/BioDrop · 리브랜딩 논의 https://github.com/EddieHubCommunity/BioDrop/discussions/8791
대상 2: **flare** — ★181(+docker-flare ★2,145) · AGPL-3.0 · Go(Fiber)+vanilla JS · 0.6.15(2026-11-13)
출처: https://github.com/soulteary/flare · 저자 글 https://sspai.com/post/71555

---

## 1. BioDrop — git 기반 선언형 데이터 모델의 완전판

### 1.1 데이터 모델
- `data/{username}.json`을 **PR로 제출 → 리뷰 → 병합 시 프로필 노출**. DB 없음, git이 데이터스토어.
- 프로필 스키마: `name, bio, tags[], socials[{icon,url}], testimonials[](타 유저 username 참조), links[{group,name,url,icon}], milestones, events`
- 예시(1차 확인): https://cdn.jsdelivr.net/gh/EddieHubCommunity/BioDrop@main/data/eddiejaoude.json
- 3,980 포크 — 수천 명의 JSON 기여를 유치한 "오픈소스 기여 훈련장"

### 1.2 yunyun-page와의 구조 대조

| 항목 | BioDrop | yunyun-page |
|---|---|---|
| 진실 원천 | git의 JSON PR | Cloudflare DNS(시스템 오브 레코드) + 수동 registry |
| 검증 계층 | 인간 리뷰(PR approve) | `validateProjectsPayload` 스키마 검증(`shared/projects-schema.mjs`)+CI |
| 데이터 유입 | 수작업(기여자가 PR) | 자동(매시간 Actions 동기화) |
| 스키마 진화 | 자유 JSON → 시간지나며 느슨함 | `schemaVersion: 1` 고정, 허용값 화이트리스트 |
| 참조형 위젯 | testimonials(타 유저 참조) | 없음 |
| 최종 운명 | 2024-06-10 데이터 삭제 공지 → 아카이브 | 운영 중 |

**동일한 철학**: 선언형 데이터+검증 계층 분리+기계 판독 가능.
**yunyun-page가 더 나은 지점**: (1) DNS라는 시스템 오브 레코드 — 서비스 추가가 "DNS 레코드 만들기"로 끝남 (2) 스키마 강제 — BioDrop은 자유 JSON이라 필드 드리프트 발생 (3) 데이터 삭제 없이 번들 폴백 보존.

**BioDrop에서 차용할 설계:**
1. **`links[].group` 필드** — 링크 그룹핑의 스키마 레벨 표현. yunyun-page의 `category` 자유 텍스트를 `groups: string[]`로 스키마화하는 근거
2. **testimonials형 참조 필드** — "이 서비스와 함께 쓰는 서비스" 같은 관계형 메타의 확장 경로(Track B 후보)
3. **데이터 파일 단일 출처 유지** — BioDrop의 실패 요인이 아닌 부분(기여 모델)만 취하고, 사람 리뷰는 Actions 검증으로 대체한 현재 구조 재확인

### 1.3 BioDrop의 실패 해부 (가장 중요한 교훈)
- 타임라인: 2022~23 최성기(★5.7k) → 2023-08 LinkFree→BioDrop 리브랜딩 → 2024-06-10 "프로필·DB 전부 삭제, 서비스 종료" 공지 → 2024-07-01 아카이브
- 원인 분석(os-alt 기사: https://dev.to/osalt/the-link-in-bio-oss-market-never-had-a-grafana-and-its-quietly-dying-anyway-may-2026-1he1):
  1. **스타 수는 생존 신호가 아니다** — 최다 별과 가장 철저한 죽음의 공존
  2. 리브랜딩(LinkFree→BioDrop)이 검색 자산·커뮤니티 인지를 훼손
  3. 유지 인력 소진 후 서비스 종료를 "데이터 삭제"로 마무리 — 기여자 신뢰 파괴
- **yunyun-page 적용 불변칙**: ① 리브랜딩/도메인 이동 금지(`yunyun.page` 도메인 자체가 자산) ② 종료 시에도 데이터는 보존 공개(번들 폴백 JSON이 그 보증) ③ `[skip ci]` 데이터 커밋·시맨틱 배포로 "관리 중" 신호를 지속 발신

## 2. flare — 극한 경량화의 지표와 안티패턴

### 2.1 실증 지표 (저자 측정, 1차 확인)
- 이미지 <10MB, RAM <30MB, 수천 북마크에서 초당 4,800~5,000 요청에 1~2ms 응답 (https://sspai.com/post/71555)
- 아키텍처: Go(Fiber v3) 단일 바이너리 + `bookmarks.yml`/`apps.yml`/`config.yml`, DB 없음, Material Design Icons 내장, **날씨 위젯 외 네트워크 완전 차단 오프라인 모드 기본**

### 2.2 yunyun-page 대조
| 항목 | flare | yunyun-page |
|---|---|---|
| 데이터 | YAML 파일(수동 편집+내장 에디터) | DNS 자동 발굴+스크래핑+registry |
| 서빙 | Go 상주 서버 | Workers Static Assets+KV |
| 아이콘 | MDI 아이콘 세트 내장(오프라인 보장) | 각 서브도메인 favicon 원격 로드 |
| 오프라인 | 기본값(네트워크 차단) | Service Worker 없음 |
| 릴리스 | 2.8년 공백 후 2026-10 재개 | 빌드마다 `version.json` |

**차용할 설계:**
1. **아이콘 자체 호스팅 폴백** — flare가 MDI를 내장하듯, yunyun-page도 favicon 로드 실패 시 기본 SVG(`DEFAULT_ICON_SVG`, `src/pages/index.astro` L37)가 이미 있으나, "서비스별 고정 아이콘을 허브 도메인에서 자체 서빙"하는 계층(`public/icons/<id>.svg` 관례)으로 격상 가능 — homepage의 dashboard-icons 매핑(03a §3)과 결합
2. **오프라인 모드** — PWA Service Worker에 cache-first 전략을 적용해 허브 자체를 오프라인에서도 렌더(Track C)
3. **지표 문서화 습관** — flare의 `docs/baseline-metrics.md`처럼 번들·응답 시간을 문서화하는 것 자체를 벤치마킹(검증 게이트화는 Track A)

**피해야 할 안티패턴 (1차 확인):**
1. **보안 기본값 번복**: 0.6.8에서 private 기본 → 0.6.9에서 공개 기본으로 복원 — "기본값을 한 번 열면 다시 닫지 못한다"
2. **버스 팩터 1 + 릴리스 2.8년 공백**: 개인 프로젝트의 생존 전략은 자동화(Actions)로 유지보수 손을 줄이는 것 — yunyun-page 구조가 정답
3. 에디터 온 전환(공개 인스턴스 "아무나 수정 가능") — yunyun-page는 읽기 전용 API만 공개 중. 유지

## 3. 두 사례 공통 — yunyun-page 데이터 파이프라인의 재평가
- BioDrop: 사람이 PR로 데이터 유지 → 유지 인력 소진 시 즉사
- flare: 사람이 YAML 편집 → 편의 에디터를 만들어도 데이터 유지는 사람 손
- yunyun-page: **DNS가 오브 레코드 → Actions가 유지보수** — 유지 인력 0의 구조. Phase 2 §4 "단순 프런트 복제는 죽는다, 데이터 파이프라인이 자산" 판정의 정면 검증.
- 남은 위험: 스크래핑 메타 품질 저하(override 없는 서브도메인)와 파이프라인 무서ject(awesome list 사례, Phase 2 §4) — 해소안은 03d §4(changelog)와 00-FINAL-REVIEW Track A.

---
다음: `03d-status-vs-yunyun.md`
