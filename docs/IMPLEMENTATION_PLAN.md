# LAST WALK MVP 구현 계획

기준일 2026-11-29 · 기준 문서 `CLAUDE_HANDOFF.md` 부록 「MVP 기능명세 v2.0」(= `LAST_WALK_MVP_CODEX_SPEC.md`, 내용 동일 확인)

## 0. 단계 0 결과 — 현재 상태 재현

| 항목 | 결과 |
|---|---|
| Git | 작업 루트에 Git 메타데이터 없음. 제공된 소스에서 시작 |
| 런타임 | 시스템 Node 22.20 → 요구 버전(≥24) 미달. 시스템을 바꾸지 않고 `%LOCALAPPDATA%\node24`에 Node 24.22.3 포터블(SHA256 검증)을 두고 corepack으로 pnpm 11.25.0 실행 |
| 의존성 | `pnpm install --frozen-lockfile` 성공 (공급망 정책 통과) |
| lint / typecheck | 통과 |
| 단위·통합 테스트 | 4개 파일, 20건 통과 |
| 프로덕션 빌드 | 통과 (라우트 11개) |
| 360px e2e | 설치된 Chrome(`PLAYWRIGHT_CHANNEL=chrome`)으로 1건 통과 — 등록→생성→비교→재생성→다운로드→평가→이력→삭제, 타인 접근 404 |
| Docker/Podman, Supabase 키, OpenAI 키 | 없음 → 실제 Supabase Auth/Storage, 실제 OpenAI 호출은 검증 불가(미검증으로 보고) |

알려진 사항: e2e 서버 로그의 `local_database_error ... P0001`은 소유권 거부 테스트의 기대된 NOT_FOUND입니다.

### 현행 구조 요약

- API: `src/app/api/[...path]/route.ts` 단일 진입점, 최대 3구간, GET/POST/PATCH/DELETE. Origin 검사, Zod, `{data}`/`{error}` 응답.
- DB: `public.last_walk(action,user,data)` plpgsql RPC 하나가 모든 업무 로직 담당(service_role 전용). 예약은 전역 카운터 → 사용자 카운터 → pet 순 잠금.
- 로컬: PGlite가 v1 migration 한 개를 초기화 때만 실행. 파일은 `.last-walk/data/files`.
- AI: `provider.ts`(OpenAI SDK edit, maxRetries 0, mock), `prompt.ts`(v1 템플릿), 결과 PNG 정규화.

## 1. 설계 원칙

1. **Additive**: 기존 migration은 수정하지 않고 `20261129090000_mvp.sql`을 추가. `last_walk`는 `create or replace`로 기존 action 계약을 유지하며 확장. 새 도메인은 별도 RPC `last_walk_memory`, `last_walk_admin`, `last_walk_privacy`로 분리.
2. **이중 상태 방지**: `pets.deletion_state`는 기존 `deleting boolean`에서 파생되는 generated column. `generations.mode`도 `provider`에서 파생. 쓰기 경로는 하나만 존재.
3. **잠금 순서(전 트랜잭션 공통)**: `ai_settings` → `usage_global_daily` → `usage_daily` → `profiles` → `pets`. 동의 철회·계정 삭제는 `profiles` 행을, 대표 지정·삭제는 `pets` 행을 잠금.
4. **계정 활성 조건**: 모든 사용자 action 시작 시 `profiles.account_status='active'` 확인. 프로필이 없으면 거부. 새 사용자는 `auth.users` insert 트리거로 프로필 생성, 기존 사용자는 migration에서 백필.
5. **비용**: 금액은 SQL `numeric(14,6)`에서만 계산·비교. real 모드는 활성 가격표·양수 예산 없으면 예약 거부. mock은 `not_charged`, real 통계 제외.

## 2. 단계별 변경 계획

| 단계 | 변경 파일 | DB 전환 | 검증 |
|---|---|---|---|
| 1 기반 | `supabase/migrations/20261129090000_mvp.sql`, `local-platform.ts`(순차 migration 러너+이력), `auth.ts`(OTP 검증, 활성 계정), `storage.ts`(새 버킷), `generate-types.ts`, `database.ts` | profiles(+트리거·백필), pets 확장 컬럼·traits 500자, consents.withdrawn_at, generations.request_hash/mode, 새 테이블 전체, RLS/grant, 버킷 3개 | 기존 로컬 DB 위 migration 적용, 교차 사용자 RLS, 기존 데이터 전후 조회 |
| 2 앱/홈/반려동물 | `shell.tsx`(하단 탭 5개·관리자 레이아웃), `home.tsx`, `onboarding.tsx`, `pet-editor.tsx`, `pet-profile.tsx`, `mypage.tsx`, 라우트 `/onboarding /pets/[id]/edit /mypage /studio` | — | 360px 등록/수정/선택 e2e |
| 3 AI/보관함 | `service.ts`(run 직전 재검증, 비용 이벤트), `PUT /api/pets/:id/representative`, `history.tsx`(pet 필터·대표 배지), `result.tsx`(대표 지정) | reserve: 해시·mode·설정·예산·동의 철회, claim 재검증, finalize 비용 상태 | mock 전체 경로, 대표 경합, 해시 409 |
| 4 추억 | `memories.ts`(서비스), `memories.tsx`, `memory-editor.tsx`, `memory-view.tsx` | memories/memory_media staging→finalize, version | 0~5장, 수정 실패 시 기존 ready 유지, 앨범=타임라인 동일 데이터, cursor |
| 5 편지 | `letters.tsx`, letter API | letters version | CRUD, 409, 타인 404, AI 미전송 |
| 6 관리자 | `admin.ts`(서비스), `src/app/admin/*`, `scripts/bootstrap-admin.ts`, `scripts/seed-pricing.ts` | admin_roles/audit, ai_settings 버전, ai_pricing, ai_usage_events | 일반 사용자 403, operator/owner 차이, 감사 기록, 비용 분리 |
| 7 개인정보 | `privacy.ts`(서비스), `/settings/privacy`, `scripts/cleanup.ts` | export_jobs, deletion_jobs(+manifest), receipt, rate_limits | 재인증, 신규 작업 차단, 실패 주입 후 재개, Storage 잔존 0, 탈퇴 후 접근 차단 |
| 8 마무리 | README, 이 문서 결과 갱신 | — | lint/typecheck/test/e2e/build |

### 2.1 API 라우터

`[...path]`를 최대 4구간과 PUT으로 확장하고 리소스별 핸들러(`src/lib/routes/*.ts`)로 분리. Origin 검사, Zod, 에러 매핑, `no-store`는 공통 함수 유지. `POST /api/auth/login`은 호환 경로로 유지(= `/api/auth/otp`).

### 2.2 기존 상태 매핑

| 기존 | MVP |
|---|---|
| `pets.deleting` | 유지(쓰기 원본). `deletion_state` = generated(active/deleting) |
| `pet_photos.deleting` | 유지 |
| `generations.status='deleting'` | 유지 (삭제는 별도 상태) |
| `consents`(v1, 철회 없음) | `withdrawn_at` 추가. 활성 동의 = 현재 정책 버전 + 미철회 |
| `request_payload` | 데이터·키 유지. `request_hash` = sha256(jsonb text) 백필 후 NOT NULL |
| `usage_*_daily` | 유지. 한도 값만 `ai_settings`에서 읽음 |
| 과거 생성 비용 | `ai_usage_events` 백필: mock → not_charged, openai → unknown + `pricing_version null`(미집계, 0원으로 표시 금지) |

### 2.3 원복/복구

- migration 2는 테이블·컬럼 추가 위주. 원복 시 새 테이블 drop, 추가 컬럼 drop, `last_walk`를 v1 정의로 재생성(v1 파일의 함수 본문). 운영 적용 전 개발 DB 백업 필수.
- 로컬 PGlite: `.last-walk/data`를 복사해 두면 그대로 복원 가능.

## 3. 열린 의존성 (외부 검증 필요)

- Supabase 전체 스택(Docker) 또는 개발 프로젝트: 매직링크/OTP 실제 메일, PostgREST RLS, Storage 서명 URL, `auth.admin.deleteUser`, 세션 global signOut.
- OpenAI: 계정의 모델 권한, 실제 단가(가격표는 팀이 공식 가격 페이지 확인 후 `pnpm seed:pricing`으로 등록), 비용 승인 후 1회 smoke test.
- 팀 스타일 레퍼런스 이미지, 강아지 5마리 이상 유사도 평가(T14).
- 개인정보 처리방침 문구 법률 검토.

## 4. 진행 결과 (2026-11-29)

### 4.1 단계별 상태

| 단계 | 상태 | 주요 산출물 |
|---|---|---|
| 0 | 완료 | 기준선 재현(위 표), 이 문서 |
| 1 | 완료 (로컬) | `20261129090000_mvp.sql`, 순차 migration 러너, profiles·트리거·백필, 활성 계정 검사, RLS/grant, 버킷 3개, 타입 재생성 |
| 2 | 완료 | 하단 탭 셸·관리자 레이아웃, 온보딩, 홈, 반려동물 프로필/수정, 스튜디오, 마이 |
| 3 | 완료 (mock) | 요청 해시 409, 설정 기반 한도, 실행 직전 재검증, 비용 장부, 대표 지정/해제, 보관함 반려동물 필터 |
| 4 | 완료 | 추억 draft→staging→finalize, 순서·제거, 앨범=타임라인 동일 데이터, 날짜 미상·연도 필터·cursor |
| 5 | 완료 | 편지 CRUD, version 409, AI 미전송 |
| 6 | 완료 (로컬) | 역할 검사, 지표·비용 분리, 생성 기록 처리(제공자 재호출 없음), 설정 버전·감사, 가격표 CLI, 예약 초과 시 자동 중단 |
| 7 | 완료 (로컬) | 동의 철회, JSON 내보내기(24시간, 파일별 인증 링크), 재인증 계정 삭제 작업(재개 가능, Storage 잔존 확인, 수신증 상태 조회·rate limit), `pnpm cleanup` |
| 8 | 완료 | README, 검증 결과 |

### 4.2 구현 중 결정과 차이

- **저장량 한도**: 별도 예약 테이블 대신 업로드 전 사전 확인 + 사진 행 삽입 시 `profiles` 행 잠금 아래 실제 크기 합계로 원자적 재검사. 경쟁 업로드는 직렬화되고 초과분은 객체를 보상 삭제합니다. DB 기록이 한도를 넘는 일은 없지만, 진행 중인 업로드 객체는 일시적으로 존재할 수 있습니다.
- **개별 삭제(반려동물·사진·결과·추억)**: 기존 동기 begin/finish(재시도 가능, 204)를 유지했고 `deletion_jobs`는 계정 삭제에 사용합니다.
- **요청 해시**: jsonb→text 캐스트가 불변 함수가 아니어서 생성 컬럼 대신 트리거로 항상 payload에서 계산합니다(누가 쓰든 해시와 payload가 어긋나지 않음).
- **활동 사용자**: 로그인 이벤트를 따로 저장하지 않으므로 기간 내 생성·추억·편지 작성자를 "서비스 활동 사용자"로 집계하고 화면에 기준을 표시합니다.
- **개발 서버 무한 새로고침(수정)**: 원인은 Turbopack 영구 개발 캐시(`.next/dev`) 오염이었습니다. 같은 폴더에서 개발 서버·빌드·테스트 서버를 반복 실행한 뒤, 요청마다 "변경 없음" 재컴파일이 변경으로 처리되어 서버 HMR 버전이 계속 올라가고 `reloadPage: HMR hash mismatch`가 반복됐습니다(웹소켓 메시지와 Next 소스로 확인, `.next` 삭제 후 소거, 로그인 포함 7개 화면 순회에서 강제 새로고침 0회). 재발 방지로 `experimental.turbopackFileSystemCacheForDev: false`를 설정했습니다. 앞서 의심했던 프로젝트 안 PGlite 쓰기는 확정 원인이 아니지만, 감시 대상과 섞이지 않도록 로컬 데이터와 Playwright 결과물은 프로젝트 밖에 둡니다.
- **스크립트 호환**: Node 스크립트가 `src/lib`를 직접 불러오도록 상대 import에 `.ts` 확장자를 명시하고, 요청 컨텍스트(`next/headers`)가 필요 없는 삭제 작업 실행기(`deletion.ts`, `auth-admin.ts`)를 분리했습니다.

### 4.3 인수 테스트 대응

| ID | 로컬 검증 | 남은 외부 검증 |
|---|---|---|
| T01 | 로컬 세션·로그아웃, 미인증 API 401 (e2e) | 실제 이메일 OTP/링크 만료 |
| T02 | 교차 사용자 pet/photo/parent/letter/memory/파일 404, 직접 쓰기·내부 테이블·RPC 권한 거부 (통합·e2e) | PostgREST 실제 요청 |
| T03 | 위장 MIME·손상·25MP·전송 한도 (단위), 보상 정리 코드 경로 | 실제 Storage 실패 주입 |
| T04 | mock 전체 경로, 재접속·다운로드·재생성 보존 (e2e), 입력 바이너리 순서 (단위) | 실제 OpenAI 1회 |
| T05 | 동일 키/다른 payload 409, 다른 키 1건, 전역·개인·예산 한도 (통합) | `test:db-locks` 재실행(PostgreSQL 필요) |
| T06 | 429/5xx/timeout 분류, 저장 실패 unknown, 호출 전 실패 미과금, 동의 철회·일시중지 (단위·통합) | — |
| T07 | 같은 pet 성공 결과만, 타 pet/사용자/실패 거부, 삭제 시 해제, 지정·삭제 경쟁 (통합·e2e) | — |
| T08 | 0~5장·본문 조건, 수정 실패 시 ready 유지, 동일 데이터, 날짜 미상·동률·cursor, 타인 차단 (통합·e2e) | — |
| T09 | CRUD·409·타인 404, 스크립트 문자열 그대로 텍스트 표시 (통합·e2e) | — |
| T10 | 일반 403, operator/owner 차이, 감사 기록, mock/real 분리, 가격 미확인 0원 표시 금지 (통합·수동 API·화면) | — |
| T11 | 신규 작업 차단, 실행 중 생성으로 실패 후 재개, DB 정리·비식별화, 탈퇴 후 API·파일 401 (통합·e2e) | Supabase Storage 목록·Auth 삭제 |
| T12 | 본인 데이터만, 프롬프트 미포함, 만료 후 404 (통합·e2e) | — |
| T13 | 360px 가로 스크롤 없음(주요 화면 전체), 건너뛰기 링크 포커스, 레이블·aria-live (e2e·스크린샷) | 스크린리더 실기기 점검 |
| T14 | — | 유료 테스트 승인 후 5마리 이상 평가 |
| T15 | v1 DB + 데이터 → migration 후 조회·재적용 없음 확인, 기존 테스트 20건 유지 | 개발 Supabase에서 동일 확인 |

### 4.4 최종 실행 결과

lint·typecheck 통과 / vitest 5개 파일 39건 통과 / 360px Chrome e2e 2건 통과(연속 2회) / `next build` 통과(라우트 25개) / `pnpm admin:grant`, `pnpm cleanup [--apply]`, `pnpm reconcile`, `pnpm seed:pricing`(템플릿 거부) 로컬 실행 확인.
