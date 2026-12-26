# [Phase 3] 심층 해부 인덱스 — Deep Dive Analysis

작성일: 2026-12-26
선정된 벤치마크 대상과 yunyun-page를 6개 축(기능 완성도 / UX·인터랙션 / 아키텍처 / 성능 / 안정성·보안·운영성 / 사용자 피드백)으로 1:1 대조한 심층 분석이다.

## 분할 파일 구성

| 파일 | 대상 | 중심 축 |
|---|---|---|
| `03a-homepage-vs-yunyun.md` | gethomepage/homepage | 전 6축 — 데이터 모델·상태·아이콘 자동화 |
| `03b-linktree-vs-yunyun.md` | Linktree(상용) | 축 1(기능)·2(UX)·6(피드백) |
| `03c-datasource-vs-yunyun.md` | BioDrop(구 LinkFree) + flare | 축 1(기능)·3(아키텍처)·6(피드백) |
| `03d-status-vs-yunyun.md` | Gatus + Uptime Kuma + openstatus + Cloudflare Monitors | 축 1(기능)·5(안정성) |
| `03e-ux-performance-vs-yunyun.md` | UX 패턴 세트(cmdk·fuse.js·content-visibility·SWR·APG·npm/VS Code IA·Linear changelog·Tailwind 4/shadcn·Astro i18n/VT) | 축 2(UX)·4(성능)·5(테스트·운영) |

## 각 파일의 공통 구조

1. 대상 개요(1차 출처 수치) — 2. yunyun-page 현재 구현(파일 경로) — 3. 축별 1:1 대조 — 4. 차용 설계/안티패턴 — 5. 경쟁작의 미해결 Gap

## 표기 규칙
- 모든 수치·기능 주장에 1차 출처 URL 병기
- 확인 불가 항목은 `미확인`
- yunyun-page 파일 참조는 `01-as-is-baseline.md`의 실제 경로 기준
