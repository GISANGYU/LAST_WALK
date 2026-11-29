# LAST WALK MVP · Claude 작업지시서

기준일 2026-11-28 · 얼간이 스튜디오

> Claude에게 보낼 요청: 프로젝트 루트의 `CLAUDE_HANDOFF.md`를 처음부터 끝까지 읽고, 아래 작업 순서에 따라 기존 LAST WALK 프로토타입을 통합 MVP로 확장해 줘. 먼저 현재 상태를 재현하고 `docs/IMPLEMENTATION_PLAN.md`에 계획을 기록한 뒤 구현과 검증을 진행해 줘.

## 1. 작업 목표와 기준

이 ZIP은 이미 동작하는 Next.js 반려동물 AI 캐릭터 프로토타입의 소스입니다. 기존 폴더와 동작을 기반으로 한국어 모바일 웹 MVP를 완성합니다. 이 파일의 **「부록 · MVP 기능명세 v2.0 전문」**에 화면, DB, API, 권한, 비용, 작업 순서, 인수 기준이 모두 들어 있습니다. 기능 범위와 완료 판단은 이 전문을 기준으로 합니다. 본문의 제안은 구현 순서를 잡는 출발점입니다.

원본 [MVP 명세](LAST_WALK_MVP_CODEX_SPEC.md), [AI 프로토타입 명세](LAST_WALK_CODEX_SPEC.md), 중간보고서 HWP도 참고용으로 동봉했습니다. v2가 기존 명세보다 우선하며, 호환되는 라우트, 데이터와 보안 제약은 이어갑니다. 기존 프로토타입에 이미 포함된 생성 평가와 복구 도구도 유지합니다.

## 2. 압축 해제 후 바로 실행

ZIP을 풀고 `LAST_WALK` 폴더를 Claude Code의 작업 루트로 엽니다. `package.json`과 이 작업지시서가 같은 폴더에 있어야 합니다. 작업 루트에 Git 메타데이터가 없으므로, 처음 이력은 기존 브랜치나 원격에서 가져온 기록 없이 제공된 소스부터 시작합니다.

Node.js 24 이상, pnpm 11.25.0이 필요합니다.

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm dev
```

[로컬 스튜디오](http://localhost:3000)에서 **로그인 → 로컬 체험 시작 → 반려동물 등록 및 사진 저장 → 캐릭터 만들기 → 결과·이력 확인**을 실행합니다. 키와 Docker가 없으면 PGlite와 로컬 파일 저장소를 사용합니다. 테스트 사진은 `public/last-walk-cover.webp`를 사용할 수 있습니다. 이 파일은 UI 예시 삽화이며, 스타일 레퍼런스나 유사도 평가 자료로 계산하지 않습니다. Mock 결과는 원본을 편집한 테스트 PNG이며 화면과 PNG에 MOCK이 표시됩니다.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
```

Playwright 기본 앱 주소는 `http://localhost:3100`입니다. Windows에서 설치된 Chrome을 사용하면 PowerShell에서 `$env:PLAYWRIGHT_CHANNEL='chrome'`을 설정합니다. 러너가 서버를 종료할 수 없는 환경에서는 별도 터미널에서 `APP_ORIGIN=http://localhost:3100`, 테스트 전용 `LAST_WALK_LOCAL_DIR`을 지정하고 `pnpm dev --port 3100`을 실행합니다. 테스트 터미널에서는 `PLAYWRIGHT_EXTERNAL_SERVER=1`로 연결합니다. 독립 PostgreSQL 경합 테스트는 별도의 비어 있는 로컬 인스턴스에만 `LAST_WALK_TEST_DATABASE_URL`을 지정해 `pnpm test:db-locks`로 실행합니다. 이 테스트는 대상 인스턴스에 테스트용 역할과 스키마를 생성합니다.

개발용 Supabase 연결은 `.env.example`을 `.env.local`로 복사한 후 Supabase URL, publishable key, 서버 전용 secret key와 정확한 `APP_ORIGIN`을 설정합니다. 처음에는 `AI_PROVIDER=mock`으로 Auth, PostgREST, Storage를 검증합니다. Auth 콜백은 `/auth/callback`이며 기본 링크의 PKCE 코드와 이메일 `token_hash`를 처리합니다. OpenAI 연결은 개발 Supabase에서 해당 프로젝트가 허용하는 모델과 키를 환경변수에 등록하고, 시험 호출 비용 승인을 받은 뒤 확인합니다. 기존 환경변수와 복구·시드 명령의 세부 사항은 [README](README.md)에 있습니다.

## 3. 현재 구현과 미완료 범위

| 영역 | 이관 시점 | MVP에서 이어갈 일 |
|---|---|---|
| 인증·계정 | 개발용 로컬 쿠키 세션과 Supabase 이메일 링크 코드, 로그아웃 | 프로필, 온보딩, `/api/me`, 탈퇴 상태에서 세션과 API 차단, 실제 이메일 링크 통합 검증 |
| 반려동물 | 이름·견종·특징 CRUD, pet당 사진 최대 3장, 사진별 검증 및 삭제 | 날짜·성별·생활 상태·외형 메모 추가, 특징 500자, 사진 관리·프로필 화면 확장, 저장량 계정 한도 |
| AI | 스타일 3종 텍스트 시드, 옵션·동의·생성 예약/실행/폴링, 실제 OpenAI edit 어댑터, 모의 실행 | 철회와 최신 동의 검증, 운영 일시중지, 비용 예약 및 추적, run 직전 재검증, 팀 이미지 레퍼런스와 승인된 실제 호출 |
| 보관함 | 스타일/상태 필터, 20건 커서, 원본 비교와 다운로드, 부모 연결 재생성, 평가, 삭제 | pet 필터, 대표 캐릭터 지정과 삭제 연동, 홈 요약 |
| 추억·편지 | 구현 전 | 앨범·타임라인을 하나의 추억 데이터로 연결, staging·버전·미디어 정리, 비공개 편지 CRUD |
| 운영·개인정보 | 일일 횟수 제한과 복구 CLI, 개별 삭제 재시도 | owner/operator, 금액 장부·감사, 내보내기와 계정 삭제 작업, 과거 세션·URL 접근 검증 |
| 앱 내비게이션 | 데스크톱/모바일 반응형 화면, 상단 내비게이션 | 홈 / 추억 / AI 스튜디오 / 보관함 / 마이 하단 탭과 별도 관리자 레이아웃 |

현재 OpenAI 어댑터는 선택한 WebP 사진과 PNG 스타일 레퍼런스를 SDK 편집 요청으로 보내고 결과를 정규화합니다. SDK 요청 전송과 실패 분류는 테스트 응답으로 확인했습니다. Supabase 실제 매직링크와 비공개 버킷 서명 URL, 실제 OpenAI 호출, 서로 다른 강아지 5마리 이상의 보호자 유사도 및 디자이너 평가 결과는 아직 없습니다. 이전 PC에서 Docker/Podman이 없었고 제공된 개발 프로젝트·키·평가 자산이 없었습니다.

## 4. 변경할 파일과 우선 확인할 호환성

- 화면은 `src/app`, 고객 UI는 `src/components`에 있습니다. 기존 `/create/[petId]`, `/generations/[id]`, `/history`, `/pets/[id]` 진입점과 `POST /api/auth/login`을 확인합니다. 새 인증 경로를 추가하더라도 기존 호출자는 함께 이전하거나 호환 경로로 연결합니다.
- API 진입점은 `src/app/api/[...path]/route.ts` 하나입니다. 현재 세 구간까지만 처리하고 PUT을 export하지 않습니다. `PUT /api/pets/:id/representative`, `DELETE /api/memories/:id/media/:mediaId`, `POST /api/admin/generations/:id/reconcile` 등을 연결할 때 메서드와 구간 제한을 갱신하거나 개별 Route Handler로 분리합니다. 응답, CSRF, 검증, 에러 매핑은 일관되게 유지합니다.
- `src/lib/contracts.ts`, `service.ts`, `db.ts`와 `supabase/migrations/20261128132006_last_walk.sql`이 현행 계약입니다. `public.last_walk` RPC의 예약은 전역 카운터 → 사용자 카운터 → pet 순으로 잠급니다. 기존 `request_payload`의 데이터와 키를 보존하면서 해시와 mode를 추가하고, 비용/계정/동의/대표/삭제에서 쓰는 잠금 순서를 함께 설계합니다. 과거 요청 비용은 근거가 생길 때까지 미확정으로 유지합니다.
- 현행 DB에는 `pets.deleting`, `pet_photos.deleting`, `generations.status='deleting'`, 부모·사진 복합 FK, v1 동의 및 일일 횟수 카운터가 있습니다. 새 상태와 기존 상태를 매핑하고, 한 번의 릴리스에서 이중 상태가 서로 어긋나지 않도록 전환합니다. 대표 지정·삭제는 같은 pet 잠금 아래 실행합니다. 기존 데이터로 전후 조회와 FK를 테스트합니다.
- **단계 1에서 로컬 마이그레이션 러너도 확장합니다.** `src/lib/local-platform.ts`는 현재 v1 SQL 파일 한 개를 초기화 때만 읽습니다. 후속 SQL을 파일명 순으로 적용하고 적용 이력을 기록하도록 바꾸며, 기존 로컬 데이터를 가진 인스턴스는 초기 파일을 재실행하지 않도록 처리합니다. `pnpm types:local`과 PGlite 통합 테스트가 최종 스키마를 읽도록 검증합니다.
- `src/lib/auth.ts`, `supabase/server.ts`, `supabase/admin.ts`, `storage.ts`에 소유권과 세션·서명 URL 처리가 있습니다. 기존 직접 읽기 RLS와 서비스 역할 경로 모두 계정 active 조건을 검토합니다. 부록의 RLS 예시는 설계 참고입니다. `profiles` 읽기 권한 및 RLS 재귀를 검증하고, 보관 데이터와 새 버킷은 비공개로 유지합니다.
- `src/lib/ai/provider.ts`, `prompt.ts`, `images.ts`, `scripts/reconcile.ts`를 재사용합니다. 현재 `AI_DAILY_USER_LIMIT` 및 `AI_DAILY_GLOBAL_LIMIT`은 환경변수 기반입니다. MVP에서는 초기 시드에서만 쓰고 런타임 정책은 `ai_settings`에서 읽습니다. 예산·가격을 확인할 수 없으면 실제 실행을 차단합니다. Mock과 실제 비용을 분리하고 unknown 요청 자동 재호출 금지를 유지합니다.
- `tests/unit`, `tests/integration`, `tests/e2e`의 기존 회귀 테스트를 보존합니다. 현재 브라우저 테스트는 PGlite와 로컬 파일 흐름을 검증합니다. 실제 Supabase 스택에서도 Auth, RLS, Storage와 이전 데이터 마이그레이션을 별도로 확인합니다.

## 5. Claude가 진행할 순서

1. **첫 작업**으로 실행 명령과 Git 상태를 확인하고 현재 흐름을 재현합니다. `docs/IMPLEMENTATION_PLAN.md`에 현재 결과, 부록 §12 단계 0~8별 변경 파일과 DB 전환 계획, 검증 방법, 열린 의존성을 기록합니다. 파일 생성 뒤 구현을 이어갑니다.
2. 새 additive migration과 테스트로 프로필·계정 상태, 기존 pet 확장, RLS와 private Storage 기반을 먼저 구축합니다. 기존 migration 적용 이력이 있는 개발 DB에서 스키마를 다시 조사하고 CLI 버전에 맞는 명령을 확인합니다.
3. 앱 내비게이션·온보딩·홈·프로필, AI 보관함·대표 지정, 추억·편지를 순서대로 서버와 화면에 연결합니다. 추억 수정 실패 시 기존 ready 기록을 유지하고, 편지나 추억 본문이 AI 전송 경로에 들어가지 않도록 테스트합니다.
4. 관리자/예산과 개인정보 작업을 연결합니다. 비용 예약과 설정 중지·철회·삭제 경합을 실제로 검증합니다. 비동기 삭제나 내보내기는 재시작 후 재개 가능한 작업 단위로 만들고, 개별 제공자 청구의 확정값과 추정값을 구분합니다.
5. 부록의 T01~T15를 기준으로 검증합니다. 각 단계에서 린트, 타입 검사, 테스트와 빌드를 실행하고 README와 구현 계획에 결과를 기록합니다. 키나 Docker가 없는 환경에서도 로컬 구현과 테스트를 계속 진행하고, 외부 검증이 필요한 항목별로 실제로 남은 것을 구분합니다.

운영 DB 초기화, 기존 데이터 삭제, 유료 API 반복 호출, 배포 및 Git push는 별도 승인 범위입니다. 비밀키는 채팅이나 소스에 넣지 않고 실행 환경에 등록합니다. 앱 기능인 계정 삭제와 파일 삭제는 격리된 개발용 테스트 데이터에서 검증합니다.

## 6. 검증 기준과 패키지 내용

인수인계 기준으로 린트·타입 검사와 단위/통합 테스트 20건이 통과했습니다. 기존 이력에서 PostgreSQL 17.12의 독립 연결 경합, 프로덕션에서 Mock API 차단, 배포 파일 목록에서 로컬 데이터 제외를 확인했습니다. 프로덕션 빌드도 이번 인수인계 시점에 다시 통과했습니다. 이 ZIP을 별도 폴더에 풀어 잠금 파일로 의존성을 재설치한 뒤 단위·통합 테스트 20건, 360px Chrome 종단간 테스트, 프로덕션 빌드가 다시 통과했습니다. 같은 소스 폴더의 Next.js 개발 서버가 이미 실행 중이면 테스트 서버와 잠금이 충돌하므로 기존 개발 서버를 종료하거나 별도 폴더에서 실행합니다.

패키지에는 소스, 테스트, 개발 스크립트, 마이그레이션·시드, 생성된 DB 타입, 잠금 파일, 설정 예제와 입력 문서가 있습니다. 로컬 DB, 테스트·사용자 파일, 로그, 의존성 캐시, 빌드 결과, `.env.local` 및 실제 비밀키는 압축 대상에서 제외했습니다.

## 부록 · MVP 기능명세 v2.0 전문

아래는 받은 MVP 명세의 본문 그대로입니다.

# LAST WALK — 앱 MVP 통합 기능명세서

> v2.0 · 2026-11-28 · 얼간이 스튜디오 · Codex 구현용
> 기존 `LAST_WALK_CODEX_SPEC.md`의 AI 프로토타입을 확장하는 통합 명세. 충돌 시 본 문서 우선, 기존 AI 구현의 호환 가능한 계약과 보안 기준 유지.

## 0. Codex 작업 지시

- 기존 프로젝트의 git 상태, README, package.json, 라우트, DB migration, 환경변수 이름, AI adapter 및 실제 작동 여부를 먼저 조사하고 `docs/IMPLEMENTATION_PLAN.md`에 현재 상태와 변경 계획을 기록한다. 기존 작업을 삭제하거나 새 프로젝트로 덮어쓰지 않는다.
- 아래 10개 기능을 실제로 연결한다. UI만 구현하거나 mock 결과를 실제 AI 결과로 표시하지 않는다. 사용자에게 비밀키를 채팅에 붙여넣으라고 요구하지 않는다.
- 현재 개발 DB 스키마와 아래 목표 스키마를 비교하여 additive migration을 작성한다. 운영 DB 초기화, 데이터 삭제, 유료 API 반복 호출, 배포 및 git push는 별도 승인 없이는 수행하지 않는다.
- 기존 Next.js 모바일 웹을 앱 형태의 반응형 웹으로 확장한다. 네이티브 iOS/Android 앱 패키징은 범위 밖이다. 기존 프레임워크가 다르면 무리한 교체 대신 차이를 기록한다.
- 각 단계마다 lint/typecheck/test/build를 실행하고 결과 및 미완료 사항을 README에 남긴다. 실제 키가 없으면 mock AI + 로컬 Supabase로 검증한다. mock은 개발/테스트 전용이다.

## 1. 제품 정의와 MVP 범위

**가치 제안:** 반려동물의 사진과 추억을 보존하고, 고유한 외형을 반영한 AI 캐릭터와 개인 디지털 기록을 소장할 수 있는 서비스.

대상: 현재 반려동물과 생활하는 보호자 및 반려동물을 떠나보낸 보호자. 초기 AI 생성 대상은 강아지. 계정별 여러 반려동물 등록 허용. 모든 추억은 비공개 기본값이며 공개 피드 없음.

| 영역 | MVP 포함 | 제외 |
|---|---|---|
| 계정 | 이메일 인증, 로그인/로그아웃, 세션, 탈퇴 | 소셜 로그인, 가족 공유 |
| 프로필 | 반려동물 CRUD, 사진, 외형/성격/기념일 정보 | 자동 행동 복제 |
| AI | 사진 참조 생성, 스타일/외형 옵션, 재생성, 보관함, 대표 지정 | 3D 모델, 영상, LoRA 학습 |
| 추억 | 사진 앨범, 글, 날짜 기반 타임라인, 개인 편지 | 공개 공유, 영상/음성 업로드, AI 답장 |
| 운영 | 관리자 통계, AI 호출/비용/한도, 장애 확인 | 결제, 제휴시설, 실감미디어 예약 |
| 개인정보 | 동의, 개별 삭제, 계정 삭제 및 데이터 내보내기 | 자동 추모 알림 |

AI 결과는 재현된 디지털 캐릭터이며 실제 반려동물의 의식이나 행동을 복제한 것으로 표현하지 않는다. 접속하지 않았다는 이유로 캐릭터가 아프거나 사라지는 연출 금지. 기념일 날짜 및 사망 여부는 선택 입력이며 상실 경험을 강요하지 않는다.

## 2. 기술 스택 / 설계 기본값

- Next.js App Router + TypeScript strict + Tailwind CSS, 기존 버전 우선. Node runtime Route Handlers, Zod, Sharp.
- Supabase Auth(email OTP 또는 기존 magic link), PostgreSQL, private Storage, @supabase/ssr. 브라우저에는 publishable key만.
- AI: 기존 OpenAI Image API adapter 우선. 모델/품질/크기 지원은 실제 계정 및 공식 문서로 확인. 다른 provider 추가는 interface 수준만 준비.
- Vercel 배포 대상. 긴 작업은 실행 제한 검증, 초기 생성은 기존 예약/실행/폴링 방식; 상용 확장 시 durable queue/worker.
- 사용자 UI 한국어, 모바일 360px 이상, 데스크톱 대응. 날짜 표시 Asia/Seoul, DB timestamp UTC, 사용량/비용 집계 UTC 기준 명시.
- 기본값(팀 검토 대상): 생성당 1장, 사진 참조 1~3장, 일일 개인 5회/전체 30회, 동시 생성 1건, 사진 원본 선택 8MB 이하/전송 2MB 이하, 추억당 사진 1~5장 또는 텍스트만, 페이지 20건, signed URL 300초. 총 사진 저장량 계정당 200MB 기본, 서버 동시성 제어 적용. 금액 상한 USD 설정 필수(real mode).

## 3. 정보구조 / 화면별 기능

하단 탭 5개: 홈 / 추억 / AI 스튜디오 / 보관함 / 마이. 관리자 화면은 별도 권한 및 레이아웃. 기존 `/history`, `/create/[petId]` 유지 또는 안전한 redirect로 연결한다.

| 화면 ID | 경로 | 구성 및 동작 | 상태/검증 |
|---|---|---|---|
| S01 | /login | 이메일, OTP 또는 매직링크, 약관/개인정보 링크, 로그아웃 후 재접속 | 발송 중/성공/실패/만료, 중복 클릭 방지 |
| S02 | /onboarding | 서비스 소개, 반려동물 등록 또는 건너뛰기 | 신규 유저만, 다시 시작 가능 |
| S03 | / | 반려동물 선택, 대표 캐릭터, 최근 추억, AI 생성/추억 추가/편지 CTA | 등록 전/대표 미설정/추억 없음, 임의 알림 없음 |
| S04 | /pets/new, /pets/[id]/edit | 이름, 견종, 생일, 성별, 상태, 외형/성격, 사진 | 필수 이름, 날짜 검증, 취소/미저장 경고 |
| S05 | /pets/[id] | 프로필, 사진 관리, 대표 캐릭터, 추억/편지 목록 진입 | 사진 참조 중 삭제 제한, 타인 404 |
| S06 | /studio, /create/[petId] | 반려동물 선택 → 사진 선택 → 스타일 → 커스텀 → 동의/요약 → 생성 | 사진 부족, 한도 초과, 입력 유지, 중복 생성 방지 |
| S07 | /generations/[id] | 대기/처리/실패/결과, 원본 비교, 대표 지정, 저장, 다운로드, 재생성 | unknown 별도 안내, 가짜 진행률 금지 |
| S08 | /history | 반려동물/스타일/상태 필터, 결과 썸네일, 대표 배지, 상세 진입 | 페이지네이션, 빈 상태, 삭제 확인 |
| S09 | /memories | 앨범/타임라인/편지 탭, 반려동물 및 연도 필터, 추가 | 동일 기록을 두 뷰에서 조회, 비공개 |
| S10 | /memories/new, /memories/[id]/edit | 제목, 날짜, 내용, 사진 0~5장, 미리보기/순서/삭제 | 날짜 미상 지원, 이미지 또는 내용 최소 하나, 업로드 실패 복구 |
| S11 | /memories/[id] | 이미지 확대, 날짜, 제목/본문, 수정/삭제 | 소유권 확인, 만료 URL 갱신 |
| S12 | /letters/new, /letters/[id] | 받는 반려동물, 제목, 편지 본문, 작성일, 저장/수정/삭제 | AI 응답 없음, 미저장 경고, 비공개 명시 |
| S13 | /mypage | 계정 정보, 반려동물 관리, 개인정보 설정 | 세션 만료 시 로그인 |
| S14 | /settings/privacy | 동의 버전/철회, 데이터 내보내기, 계정 삭제 | 재인증, 삭제 범위 및 백업/외부 보존 안내, 작업 상태 |
| S15 | /admin | 기간별 가입자/활성 사용자/생성량/실패율/비용/잔여 한도 | 관리자 전용, USD/추정·확정 구분 |
| S16 | /admin/generations | 생성 ID/모델/상태/오류 코드/비용, unknown 처리 | 사진·편지·프롬프트 본문 미노출 |
| S17 | /admin/settings | 사용자/전체 한도, 예산, 생성 일시중지, 변경 감사 로그 | 재확인, 권한 검사, 정책 변경 버전 |

UI 공통: 접근 가능한 label, focus, aria-live, 로딩/빈 상태/오류/권한 거부/재시도, 44px 목표 터치 영역, 글자 확대, 키보드 지원. 디자인 토큰 분리; 기획자 시안 확정 전 중립적 임시 UI. 민감 화면은 공유 캐시 금지.

## 4. 사용자 플로우

```mermaid
flowchart TD
 A[이메일 인증] --> B{반려동물 등록 여부}
 B -->|없음| C[프로필 및 사진 등록]
 B -->|있음| D[홈]
 C --> D
 D --> E[AI 스튜디오]
 E --> F[사진 및 스타일 선택]
 F --> G[옵션과 외부 전송 동의]
 G --> H[예약 및 생성]
 H --> I{성공 여부}
 I -->|성공| J[비교 및 보관함 저장]
 J --> K[대표 캐릭터 설정]
 K --> D
 I -->|실패 또는 불명확| L[오류 및 상태 안내]
 J -->|재생성| F
 D --> M[추억 앨범]
 M --> N[사진과 글 기록]
 N --> O[타임라인]
 D --> P[편지 작성 및 저장]
 D --> Q[마이 및 개인정보]
 Q --> R[내보내기 또는 삭제 요청]
```

관리자: 인증 → 서버 관리자 권한 확인 → 대시보드 → 기간 필터 → 비용/실패 상세 → 한도 변경 또는 생성 중지 → 감사 기록. 일반 사용자는 경로 직접 접근도 불가.

## 5. 상세 기능명세 (전 항목 P0)

| ID | 기능 | 입력/처리 | 인수 기준 |
|---|---|---|---|
| AUTH-01 | 가입/로그인 | 이메일 인증, OTP/링크 검증, 안전한 redirect | 검증된 계정만 앱 접근, 만료/오류 안내 |
| AUTH-02 | 세션/로그아웃 | SSR 세션 검증, 로그아웃 | 새로고침 유지, 로그아웃 후 보호 화면 접근 실패 |
| PET-01 | 프로필 생성 | 이름 1~40자, 견종 80자, 특징 500자, 날짜/성별/상태 선택 | DB 저장, 홈에서 선택 가능 |
| PET-02 | 프로필 수정/삭제 | 본인 pet, 삭제 범위 확인 | 다른 pet 영향 없음, 관련 파일 및 기록 삭제 작업 |
| PET-03 | 사진 관리 | JPEG/PNG/WebP, 사진 선택/등록/제거 | 안전한 디코딩, 다른 사용자 접근 불가 |
| AI-01 | 스타일 선택 | NPC/동화/3D 렌더풍 2D, 활성 스타일 버전 | 실제 레퍼런스 유무 표시, 선택 저장 |
| AI-02 | 외형 커스텀 | 눈/귀/털/체형 보존 메모, 자세/표정/배경/액세서리 | 옵션과 참조 사진을 AI 입력에 반영, 원본 유지 우선 |
| AI-03 | 생성 | 사진 1~3장, 스타일 ID, requestKey, 최신 동의 | 실제 외부 이미지 edit API 호출, 결과 1장 저장 |
| AI-04 | 상태/실패 | queued/running/succeeded/failed/unknown | 재접속 복구, unknown 자동 재호출 없음 |
| AI-05 | 비용 제어 | 개인/전역 횟수, 예산, 일시중지 | 경쟁 요청에도 한도 초과 예약 없음 |
| VAULT-01 | 보관함 | 성공/실패 이력, 필터, cursor | 생성 이력 및 옵션 조회, 실패는 결과로 표시하지 않음 |
| VAULT-02 | 대표 지정 | 성공한 동일 pet의 결과만 | 홈/프로필 반영, 동시 지정 시 최종 트랜잭션 값 하나 |
| VAULT-03 | 재생성/다운로드/삭제 | 기존 옵션 복사, 새 키, PNG, 확인 | 기존 버전 유지, 삭제 시 대표 해제 및 파일 정리 |
| MEM-01 | 추억 작성 | 제목 1~80자, 본문 0~3000자, 날짜 nullable, 이미지 0~5장 | 본문 또는 사진 필수, 저장 및 재접속 조회 |
| MEM-02 | 앨범 | 사진 카드, 본문/날짜, pet 필터 | 기록 수정/삭제 즉시 반영, 사진 없는 기록도 접근 가능 |
| MEM-03 | 타임라인 | 동일 memories 데이터, event_date 기준 | 날짜 미상 별도 섹션, 동률 안정적 정렬 |
| MEM-04 | 수정/삭제 | 소유권, 버전 충돌 확인 | 본문/사진 순서 수정, 객체 정리, 실패 복구 |
| LET-01 | 편지 작성 | pet, 제목 1~80자, 본문 1~5000자 | 개인 편지 저장, 실제 반려동물의 답장 생성 없음 |
| LET-02 | 편지 조회/수정/삭제 | 날짜/반려동물 필터 | 본인만 접근, 삭제 확인, 미저장 경고 |
| ADM-01 | 관리자 통계 | 기간/모델/상태 필터 | DB 기반 카운트, 실제 호출과 mock 분리 |
| ADM-02 | AI 비용 | 호출별 예약 비용/추정/확정/unknown | 누락 비용을 0으로 표시하지 않음, 외부 청구 대조 가능 |
| ADM-03 | 운영 설정 | 개인/전역 제한, 일시중지, USD 예산 | 서버에서 원자적 적용, 감사 기록 |
| ADM-04 | 실패 운영 | unknown 상태 검토, reconciliation | 임의 재호출 금지, 사유 및 관리자 기록 |
| PRIV-01 | 동의 | 정책 버전, 외부 AI 전송 범위, 철회 | 미동의/철회 후 새 AI 요청 차단 |
| PRIV-02 | 내보내기 | 본인 데이터 JSON + 파일 manifest/다운로드 | 타인 정보/관리자 정보 제외, 일시 URL |
| PRIV-03 | 삭제/탈퇴 | 재인증, 범위 확인, 삭제 job | 신규 작업 차단, Storage와 DB 및 Auth 정리, 실패 재개 |

## 6. 데이터 모델 및 관계

기존 스키마를 유지하면서 다음을 목표로 확장한다. ID는 UUID default gen_random_uuid(), 사용자 소유 테이블은 user_id NOT NULL 및 created_at timestamptz NOT NULL default now(), 수정 가능 테이블 updated_at과 갱신 trigger. 별도 표시 없는 필수 필드는 NOT NULL. `?`는 nullable. 모든 사용자 소유 FK는 가능하면 `(id,user_id)` 또는 `(id,pet_id,user_id)` 복합 참조로 교차 소유권 차단. 사용자 FK는 auth.users(id), 계정 삭제 전 명시적으로 데이터 정리.

| 테이블 | 주요 필드 및 제약 |
|---|---|
| profiles | user_id PK, display_name?, account_status active/deleting, onboarded_at?, created_at, updated_at |
| pets | id PK, user_id, name, breed?, traits?, birth_date date?, adoption_date date?, memorial_date date?, sex? enum male/female/unknown, life_status living/deceased/undisclosed default undisclosed, appearance_notes?, representative_generation_id?, deletion_state active/deleting, unique(id,user_id) |
| pet_photos | id PK, user_id, pet_id, storage_path unique, mime_type, byte_size bigint >0, width/height int >0, created_at, unique(id,pet_id,user_id), FK pet |
| styles | id PK, slug, version int >0, name, description, prompt_template, reference_paths text[], enabled bool, created_at, unique(slug,version); 버전별 불변 |
| generations | 기존 필드 유지: id, user_id, pet_id, style_id, parent_id?, request_key, provider, model, prompt_version, prompt_text, options jsonb, status, output_path?, error_code?, provider_request_id?, started_at?, finished_at?, lease_until?, created_at, updated_at; request_hash, mode real/mock 추가; unique(user_id,request_key), unique(id,pet_id,user_id), output_path unique; 성공 시 output_path 필수 |
| generation_inputs | generation_id, photo_id, pet_id, user_id, position int 0~2; PK(generation_id,photo_id), unique(generation_id,position), 복합 FK |
| generation_feedback | 기존 기능이 있다면 유지: generation_id PK, user_id, pet_id, similarity/style_score 1~5, note? |
| memories | id PK, user_id, pet_id, title, body default '', event_date date?, version int default 1, status draft/ready/deleting, created_at, updated_at, unique(id,pet_id,user_id), FK pet |
| memory_media | id PK, memory_id, pet_id, user_id, storage_path unique, thumbnail_path? unique, mime_type, byte_size, width, height, position int 0~4; unique(memory_id,position), 복합 FK memories |
| letters | id PK, user_id, pet_id, title, body, written_on date, version int default 1, created_at, updated_at, FK pet |
| consents | id PK, user_id, policy_version, scope, accepted_at, withdrawn_at?, unique(user_id,policy_version,scope) |
| usage_daily | day date UTC, user_id, attempts int >=0, PK(day,user_id) |
| usage_global_daily | day date UTC PK, attempts int >=0 |
| ai_usage_events | id PK, generation_id? unique, user_id? FK set null, day UTC, mode, provider, model, pricing_version, reserved_usd numeric(14,6) >=0, estimated_usd? >=0, actual_usd? >=0, billing_state reserved/estimated/confirmed/unknown/not_charged, provider_request_id?, input_tokens?, output_tokens?, created_at, updated_at |
| ai_pricing | id PK, provider, model, version, unit_config jsonb, effective_from, created_at, unique(provider,model,version); 가격 출처 및 확인일 포함 |
| ai_settings | singleton id check(id=1), user_daily_limit int, global_daily_limit int, daily_budget_usd numeric(14,6), enabled bool, version int, updated_at |
| admin_roles | user_id PK, role owner/operator, enabled bool, created_at |
| admin_audit_logs | id PK, actor_id? FK set null, action, target_type, target_id? text, sanitized_details jsonb, created_at |
| deletion_jobs | id PK, user_id? FK set null, scope account/pet/generation/memory/photo, target_id?, status queued/running/failed/succeeded, phase, attempts, error_code?, created_at, updated_at; 파일 경로 manifest는 별도 서버 전용 테이블, 완료 후 제거 |
| export_jobs | id PK, user_id, status queued/running/failed/succeeded, expires_at, output_path?, created_at, updated_at |

관계: auth.users 1:N pets; pets 1:N pet_photos/generations/memories/letters; memories 1:N memory_media; generations N:M pet_photos via generation_inputs; styles 1:N generations; pets 0:1 representative generation (동일 pet 소속); generations 0:1 ai_usage_events. 앨범과 타임라인용 중복 테이블을 만들지 않는다.

### 6.1 SQL 핵심 migration 예시 (기존 DB 확인 후 적용)

아래 SQL은 확장 방향의 예시이며 그대로 운영 DB에 실행하지 않는다. 기존 이름/제약과 충돌 확인. Codex는 전체 테이블/인덱스/정책/함수/시드를 완성해야 한다.

```sql
alter table public.pets
  add column if not exists representative_generation_id uuid;
-- 기존 generations에 unique(id,pet_id,user_id)가 있는지 검사 후 추가.
alter table public.pets add constraint pets_rep_generation_fk
  foreign key (representative_generation_id,id,user_id)
  references public.generations(id,pet_id,user_id);

create table public.memories (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 pet_id uuid not null,
 title text not null check(char_length(trim(title)) between 1 and 80),
 body text not null default '' check(char_length(body)<=3000),
 event_date date,
 version integer not null default 1 check(version>0),
 status text not null default 'draft' check(status in ('draft','ready','deleting')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(id,pet_id,user_id),
 foreign key(pet_id,user_id) references public.pets(id,user_id)
);
create table public.memory_media (
 id uuid primary key default gen_random_uuid(),
 memory_id uuid not null, pet_id uuid not null, user_id uuid not null references auth.users(id),
 storage_path text not null unique, thumbnail_path text unique,
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp')),
 byte_size bigint not null check(byte_size>0),
 width integer not null check(width>0), height integer not null check(height>0),
 position integer not null check(position between 0 and 4),
 created_at timestamptz not null default now(),
 unique(memory_id,position) deferrable initially deferred,
 foreign key(memory_id,pet_id,user_id) references public.memories(id,pet_id,user_id)
);
create table public.letters (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id), pet_id uuid not null,
 title text not null check(char_length(trim(title)) between 1 and 80),
 body text not null check(char_length(trim(body)) between 1 and 5000),
 written_on date not null, version integer not null default 1 check(version>0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(pet_id,user_id) references public.pets(id,user_id)
);
create index memories_timeline_idx on public.memories(user_id,pet_id,event_date desc nulls last,id desc);
create index letters_list_idx on public.letters(user_id,pet_id,written_on desc,id desc);
create index memory_media_parent_idx on public.memory_media(memory_id);
-- 추가로 모든 FK, user_id, generation 상태/기간 및 비용 일자 인덱스 점검.
```

대표 지정은 서비스 전용 트랜잭션에서 pet row 잠금, 동일 소유/동일 pet 및 succeeded 확인, 대표 ID 갱신. generation 삭제 시 먼저 대표 해제. succeeded 이후 삭제 외 상태 되돌림 금지. 동시 요청과 삭제 경쟁은 동일 pet 잠금 순서 사용. DB check만으로 다른 행의 status 검증 불가하므로 트랜잭션 함수 및 테스트 필수.

추억 저장: draft 생성 → 파일 개별 업로드 → finalize 트랜잭션에서 본문/사진 최소 하나 검증, 사진 최대 5장 및 version 비교 → ready. 수정 시 기존 ready 기록은 유지하고 새 사진 staging 후 최종 metadata 교체를 한 트랜잭션으로 적용; 실패 시 기존 기록 유지. 참조 없는 staging 파일은 TTL 정리. DB와 Storage 사이 분산 트랜잭션은 없으므로 삭제/보상 작업 필요.

### 6.2 RLS / 권한

- 모든 public 테이블 RLS enable. `anon`, `authenticated` 및 PUBLIC 기본 grant를 검토/회수. MVP는 모든 데이터 접근을 인증된 서버 API로 통일하며 직접 Data API 쓰기 권한 없음. 필요한 직접 읽기만 명시적 GRANT 및 소유권 RLS 허용(기존 앱 사용 시). 사용자 계정 active 조건을 함께 확인. admin/usage/audit/deletion/pricing 등 내부 테이블은 브라우저 직접 접근 전면 금지.
- SSR 인증 서버 클라이언트와 service-role 서버 클라이언트 분리. 요청 body의 user_id/role 무시. service-role 사용 시 매 요청/쿼리/파일경로에 검증된 사용자 소유권 조건 강제. 다른 사용자의 ID는 404.
- 관리자 권한은 서버에서 admin_roles enabled를 직접 확인. self-service 승격 없음. owner/operator 모두 읽기/실패 조회, owner만 운영 설정 변경/관리자 지정(관리자 지정은 CLI 운영 절차, UI 제외). 사용자 metadata 신뢰 금지.
- 예약/대표/삭제/설정 트랜잭션 함수는 SECURITY INVOKER, EXECUTE PUBLIC/anon/authenticated 회수, service_role만 허용. 모든 migration에서 grants 확인.

```sql
alter table public.memories enable row level security;
revoke all on public.memories from public, anon, authenticated;
-- 직접 조회가 필요할 때만 아래를 사용. profiles 접근 정책과 함께 검증.
-- grant select on public.memories to authenticated;
create policy memories_own_select on public.memories for select to authenticated
using ((select auth.uid()) = user_id and exists (
 select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.account_status = 'active'
));
```

계정 삭제 시작 후 모든 API/직접 읽기/신규 signed URL 발급 차단. 기존 signed URL은 만료 또는 객체 삭제까지 유효할 수 있음을 안내. 서비스 역할 전용 쿼리에서 삭제 상태를 반드시 별도로 검사.

## 7. Storage / 파일 업로드

| private bucket | 경로 |
|---|---|
| pet-originals | userId/petId/photoId.ext |
| pet-generations | userId/petId/generationId.png |
| style-references | styleSlug/version/referenceId.png |
| memory-media | userId/petId/memoryId/mediaId.ext |
| memory-thumbnails | userId/petId/memoryId/mediaId.webp |
| user-exports | userId/exportId.json (필요 시 분할 manifest) |

브라우저 직접 bucket 접근 정책 없이 서버 경유, 짧은 signed URL. 사용자 입력 경로/URL 무시, 서버 생성. JPEG/PNG/WebP만, magic bytes + 실제 decode, 25MP 이하, EXIF 제거/회전, 긴 변 1600px, 전송 2MB 이하, 파일별 요청. 썸네일 긴 변 480px. 원본 선택 8MB 제한은 전송 크기와 구분. 계정 200MB 저장 한도는 DB 예약 및 동시 업로드 잠금으로 적용하고 실제 저장 크기 정산. 실패한 저장/DB 갱신은 보상 삭제와 reconciliation. 로그에 URL/본문/이미지 기록 금지. 내보내기는 큰 ZIP을 Vercel 함수에서 만들지 않고 JSON + 인증된 파일별 다운로드 링크 방식으로 우선 구현.

## 8. API 계약

공통 성공 `{data: ...}` / 실패 `{error:{code,message,requestId}}`. GET no-store, cursor 기반 20건, 최대 50건. 모든 mutation에 origin/CSRF 방어 및 Zod 검증, 인증/권한 검증. PATCH는 허용 필드만 명시적 매핑. 날짜는 YYYY-MM-DD, timestamp ISO 8601. 401 미인증, 403 관리자 권한 부족, 404 없음/타인 객체, 409 충돌/참조/실행중, 413 크기, 422 입력/동의, 429 한도, 502 외부 실패, 503 설정/중지. 삭제는 비동기 작업이면 202 + jobId, 실제 완료 시 204 또는 succeeded. API 경로 기존 계약 우선 호환.

| Method / route | 입력 | 출력 |
|---|---|---|
| POST /api/auth/otp | email | 발송 결과 (계정 존재 노출 금지) |
| POST /api/auth/verify | email, token | 세션 쿠키 (magic link 사용 시 callback으로 대체) |
| POST /api/auth/logout | 없음 | 204 |
| GET/PATCH /api/me | displayName?, onboarded? | profile |
| GET/POST /api/pets | name, breed?, traits?, birthDate?, adoptionDate?, memorialDate?, sex?, lifeStatus?, appearanceNotes? | 목록/201 pet |
| GET/PATCH/DELETE /api/pets/:id | 허용 프로필 필드 | pet 또는 deletion job |
| POST /api/pets/:id/photos | multipart file | photo ID, URL |
| DELETE /api/photos/:id | 없음 | 삭제 또는 409 참조중 |
| GET /api/styles | 없음 | 활성 스타일 공개 필드 |
| POST /api/consents | policyVersion, scope, accepted | 동의 기록 |
| DELETE /api/consents/ai | 없음 | 철회 기록 |
| POST /api/generations | 아래 JSON | 202 id,status |
| POST /api/generations/:id/run | 없음 | 상태 (동일 작업만 실행) |
| GET /api/generations | petId?,styleId?,status?,cursor? | items,nextCursor |
| GET /api/generations/:id | 없음 | 상태, 공개 옵션, 결과 URL |
| GET /api/generations/:id/download | 없음 | PNG 다운로드 |
| DELETE /api/generations/:id | 없음 | 삭제 job |
| PUT /api/pets/:id/representative | generationId 또는 null | pet 대표 정보 |
| GET /api/memories | petId?,view?,year?,cursor? | ready records, nextCursor |
| POST /api/memories | petId,title,body?,eventDate? | 201 draft |
| POST /api/memories/:id/media | multipart file | staging media ID, URL |
| DELETE /api/memories/:id/media/:mediaId | 없음 | staging 제거; ready 파일은 PATCH에서 제거 예약 |
| POST /api/memories/:id/finalize | version, mediaIds[] | ready record |
| GET/PATCH /api/memories/:id | title?,body?,eventDate?,mediaIds?,version | record (version+1) |
| DELETE /api/memories/:id | 없음 | deletion job |
| GET/POST /api/letters | petId?,cursor? / petId,title,body,writtenOn | items 또는 201 letter |
| GET/PATCH/DELETE /api/letters/:id | title?,body?,writtenOn?,version | letter/204 |
| GET /api/admin/overview | from,to,model?,mode? | 집계 및 비용 상태별 합계 |
| GET /api/admin/generations | status?,from?,to?,cursor? | 최소 메타데이터 |
| GET/PATCH /api/admin/settings | version, enabled?,limits?,budgetUsd? | 정책 및 version |
| POST /api/admin/generations/:id/reconcile | action,reason | 검증된 상태/감사 기록 |
| POST /api/privacy/export | 없음 | export job ID |
| GET /api/privacy/exports/:id | 없음 | job 상태, 만료 시간, manifest URL |
| POST /api/privacy/delete-account | confirmation, reauth proof | 202 job ID 및 삭제 상태 조회용 단기 opaque receipt |
| GET /api/privacy/deletion-status | receipt (헤더) | 비식별 삭제 상태; rate limit |
| GET /api/deletion-jobs/:id | 없음 | 본인 작업 상태 (계정 삭제는 receipt 사용) |

```json
{
  "petId":"uuid", "photoIds":["uuid"], "styleId":"uuid", "requestKey":"uuid",
  "parentId":null,
  "options":{"pose":"sitting","expression":"natural","background":"solid","accessory":"none","preserveNotes":"왼쪽 귀가 접혀 있음"}
}
```

옵션: pose=sitting/standing, expression=natural/happy, background=solid/forest, accessory=none/scarf. preserveNotes 300자 이하. 눈/귀/털/체형 수정은 보존 메모와 명시적 수정 요청을 구분해 프롬프트에 반영; 기존 adapter의 안전한 옵션 계약을 확장할 때 버전 기록. 사용자에게 원본과 완전히 일치한다고 보장하지 않는다.

```json
{"petId":"uuid","title":"처음 함께 간 공원","body":"햇살이 좋았던 날","eventDate":"2024-05-12"}
```

```json
{"petId":"uuid","title":"오늘의 편지","body":"함께했던 순간을 기억하고 있어.","writtenOn":"2026-11-28"}
```

타임라인 정렬: event_date DESC NULLS LAST, id DESC. 날짜 미상은 별도 표시하고 cursor에 null 구분 포함. 앨범도 ready records만. 편지는 written_on DESC,id DESC. 편지 기본 작성일은 사용자 시간대 오늘, 서버 유효 날짜 확인. 모든 리스트 pet 필터 소유권 확인.

## 9. AI 실행 및 비용 관리

기존 프로토타입의 provider adapter, prompt template 및 이미지 전처리 코드를 재사용한다. 원본 사진은 실제 이미지 입력으로 전달하고 스타일 레퍼런스는 그림체에만 사용한다. 사용자가 명시적으로 변경한 외형 외에는 털색, 무늬, 귀, 눈, 체형을 유지하도록 지시한다. 결과 유사도를 보장하지 않는다. 제공자 모델 지원 범위와 상업적 사용 조건 확인. 외부 AI에는 선택한 반려동물 사진과 생성 옵션만 보내고 편지/추억/계정 이메일을 전송하지 않는다.

### 9.1 상태 머신과 동시성

`queued -> running -> succeeded | failed | unknown`; 성공/실패 결과를 재생성하는 것은 새 ID 생성이다. 삭제는 별도 상태 및 작업. 요청 idempotency key + canonical payload hash; 동일 키/동일 payload는 기존 ID, 다른 payload는 409. 예약 트랜잭션은 설정/전역 일일 카운터/사용자 카운터/계정/pet 순으로 일관된 잠금을 설계한다. 동시 작업 unique partial index는 queued/running/unknown에 적용. 비용 예약, generation 및 inputs, ai_usage_events 삽입은 한 트랜잭션. 계정/반려동물 삭제 또는 동의 철회와 경쟁 시 동일 잠금 체계를 사용한다.

run은 조건부 UPDATE로 queued 한 건만 실행권 획득. 실행 직전 활성 계정/반려동물/동의/운영 일시중지 재검증. SDK 자동 재시도 비활성, 서버 타임아웃은 실제 호스팅 제한 이내. 성공 결과 파일을 결정적 경로에 저장하고 DB 갱신. 제공자 요청 이후 통신 단절은 unknown, 자동 재시도 금지. lease 만료는 reconciliation으로 처리. 클라이언트 폴링 2~3초, 화면 이탈 시 중지. 브라우저 이탈 후 실행 지속을 보장하지 않는다. queued는 재접속 후 run 가능; 내구성 작업이 필요하면 큐/워커를 별도 도입한다.

### 9.2 비용 정책

- 실제 API의 단가는 모델/입력/출력/품질에 따라 달라진다. 가격표 버전 및 출처/확인일을 저장하고, 가격을 확인할 수 없거나 상한 비용을 추정할 수 없으면 real generation 예약 금지.
- USD numeric 또는 decimal 라이브러리를 사용, 부동소수점 금액 비교 금지. 예약 금액은 지원하는 입력/출력 조건의 보수적 상한으로 설정. 예약 중/unknown은 상한 유지. 실제 청구 확인 시 actual_usd 갱신; 신뢰 가능한 usage를 바탕으로 계산한 값은 estimated_usd로 분리. 확정되지 않은 추정값을 실제 청구액이라 표시하지 않는다.
- 전역/사용자 횟수 및 UTC 일일 예산을 원자적으로 검사한다. 당일 비용 집계는 확정 금액 또는 보수적 예약 상한을 적용한다. 확정적으로 미과금인 경우에만 예약 금액 해제, 횟수는 되돌리지 않는다. 실패 후에도 과금될 수 있다. 실제 청구가 예약 상한을 넘으면 신규 생성 중단 및 관리자 확인. 외부 제공자 측 비용 제한도 별도 설정한다. 앱의 예산은 제공자 전체 청구액을 보장하는 hard cap이 아니다.
- mock은 명확히 구분하고 real 예산 통계에서 제외. 기존 사용량이 불명확한 과거 기록은 unknown/미집계로 표시. 기존 세션과 크레딧 사용량을 서비스 API 결제와 혼동하지 않는다.
- 운영 일시중지 시 새 예약/미실행 run 차단, 이미 외부에 전송된 요청은 완료 또는 상태 확인. 관리자 화면의 변경은 버전 충돌 검증과 감사 로그 필수.

### 9.3 관리자 대시보드 계약

가입자 수 = 선택 기간 created_at 기준 신규 계정 수; 활성 사용자는 실제 이벤트 데이터가 있는 경우에만 기간 내 로그인/서비스 활동 사용자로 정의(없으면 미집계). 생성 요청 수, 성공 수, 실패 수, unknown 수, 대기 수, 실제 호출 수를 분리한다. 실패율 = failed/(succeeded+failed), 분모 0이면 N/A. 생성 평균 시간은 성공한 작업의 finished_at-started_at. 비용은 confirmed, estimated, reserved/unknown을 분리하고 중복 합산하지 않는다. 모델별/기간별 집계, UTC 기준 날짜, 일일 남은 요청 수 및 예산. 제공자 청구 대조는 관리자 수동 확인을 기본으로 하며 근거 없이 개별 청구액 확정 금지. 관리자 화면에서 개인 사진/편지/프롬프트 전문 열람 금지.

## 10. 개인정보 / 삭제 및 데이터 내보내기

- 약관/개인정보 처리 안내와 AI 외부 전송 동의 분리. 실제 제공자, 처리 목적, 보관/삭제 정책, 선택적 AI 이용을 안내. 동의 철회는 이후 생성 차단이며 기존 캐릭터를 자동 삭제하지 않는다. 개인정보 정책 문구는 팀 및 법률 검토 후 확정.
- 개별 삭제: 소유권 확인 및 사용자 확인 → 삭제 상태 표시 → 관련 신규 작업 차단 → private Storage 파일/썸네일 제거 → DB 의존 관계 정리. 실행 중 생성과 참조된 원본은 409 및 해결 안내. 대표 캐릭터 삭제 시 대표 해제; 부모 생성 삭제 시 자식 연결을 null로 변경하고 기존 자식 결과 보존.
- 계정 삭제: 이메일 재인증 등 최근 사용자 인증 확인(기존 로그인 세션만으로 승인하지 않음) → 사용자가 삭제 범위 확인 → account_status deleting 및 삭제 job 등록 → 토큰/세션 폐기 가능한 범위에서 수행 → 실행 작업 정리 → 원본, 결과, 추억 사진, 썸네일, export 및 staging 객체 전부 제거 → 관계 데이터/동의/프로필 삭제 → Auth 사용자 제거. 오래된 JWT에도 신규 API 및 직접 읽기 차단. 계정 상태가 없어도 접근 거부.
- 파일 삭제 작업은 객체 경로를 서버 전용 manifest에 저장해 재실행 가능해야 한다. 스토리지 API로 객체를 제거하고 목록으로 잔존 확인(스토리지 DB 테이블을 직접 삭제하지 않는다). 삭제 완료 전까지 성공 응답 금지. 일시적 실패 시 retryable 상태와 운영 복구 도구 제공. 삭제 후 계정과 분리된 receipt hash로 제한된 상태 조회 가능, TTL과 rate limit 설정, 본문/이메일 미포함.
- 계정 삭제 후 통계에 필요한 최소 비식별 합계만 보관하는 방식을 기본으로 설계. 개인 식별자/프롬프트/파일 경로/provider 식별 연결 제거; 법령상 보존이 필요한 거래 자료 등은 별도 법률 검토. 백업과 외부 AI 제공자에 남을 수 있는 데이터는 즉시 완전 삭제를 약속하지 않는다.
- export는 본인 프로필/pets/photos/generations의 공개 옵션/추억/편지/동의 정보를 JSON으로 제공하고 파일별 인증 다운로드 manifest를 포함. 다른 사용자의 정보, 관리자 설정/키, 내부 로그 제외. 만료 시간 기본 24시간, 요청자 재검증, 삭제 시 export도 제거. 실제 파일 접근은 300초 URL로 갱신. 대용량 ZIP은 향후 비동기 워커에서 제공.

## 11. 프로젝트 구조 / 환경변수

```text
src/app/(auth)/login/
src/app/(app)/{page.tsx,pets,studio,create,history,generations,memories,letters,mypage,settings}/
src/app/admin/
src/app/api/{auth,me,pets,photos,styles,consents,generations,memories,letters,admin,privacy,deletion-jobs}/
src/components/{ui,layout,pets,ai,memories,letters,admin}/
src/lib/supabase/{browser,server,admin}.ts
src/lib/ai/{provider,openai,mock,prompt}.ts
src/lib/{auth,validation,storage,quota,pricing,errors,privacy}/
src/types/database.ts
supabase/migrations/
supabase/seed.sql
scripts/{reconcile,cleanup,seed-styles,bootstrap-admin}.ts
tests/{unit,integration,e2e}/
docs/IMPLEMENTATION_PLAN.md
.env.example
README.md
```

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
APP_ORIGIN=http://localhost:3000
AI_PROVIDER=mock
AI_IMAGE_MODEL=
OPENAI_API_KEY=
AI_DAILY_USER_LIMIT=5
AI_DAILY_GLOBAL_LIMIT=30
AI_DAILY_BUDGET_USD=
AI_MAX_STORAGE_BYTES=209715200
```

운영 설정 테이블이 source of truth이며 env 한도는 최초 개발 시드에만 사용. 실제 AI 모드에서는 양수 예산과 검증된 pricing version 필수. 기존 프로젝트가 legacy service_role 키를 사용하면 서버 전용 호환 처리. 키, 토큰, 원본 및 편지 데이터를 git이나 로그에 넣지 않는다. 서버 admin/AI 모듈은 server-only. 관리자 초기 지정은 명시적으로 지정한 개발용 계정 UUID를 사용하는 운영 명령으로 처리, 자동 관리자 생성 금지.

## 12. 구현 단계 및 완료 기준

| 단계 | 구현 작업 | 통과 기준 |
|---|---|---|
| 0 | 기존 저장소/DB 분석, 변경 계획, 현재 빌드 검증 | 기존 AI 플로우 및 알려진 실패 기록 |
| 1 | additive migration, Auth/profile, RLS, Storage | 두 사용자 교차 접근 차단, 기존 데이터 유지 |
| 2 | 앱 레이아웃, 홈, 반려동물 CRUD | 모바일에서 등록/수정/선택 작동 |
| 3 | AI 통합, 대표 캐릭터, 보관함 | mock 전체 경로 및 승인된 real smoke test |
| 4 | 추억 앨범, 타임라인 | 사진/글 등록, 수정, 삭제, 날짜 필터 및 재조회 |
| 5 | 편지 | 등록/조회/수정/삭제, 비공개 접근 |
| 6 | 관리자 및 예산 | 집계, 역할 검증, 예약 경합, 일시중지 |
| 7 | 개인정보/export/삭제 | 실패 재개, Storage 잔존 검사, 탈퇴 후 접근 차단 |
| 8 | 통합 테스트/접근성/문서 | lint/typecheck/test/build 통과 및 실행 가이드 |

### 인수 테스트 목록

- T01: 이메일 인증, 링크/OTP 만료, 세션 유지, 로그아웃, 인증되지 않은 API 차단.
- T02: 사용자 A/B 각각 여러 pet 생성, 타인 ID 조합 및 파일 URL 접근 실패, 직접 Data API 쓰기 실패.
- T03: 원본 사진 검증(위장 확장자, 손상 이미지, 초과 픽셀/용량, MIME 오류), 업로드 실패 보상 정리, 저장량 한도 경합.
- T04: 사진 1~3장 및 스타일 레퍼런스가 실제 provider 입력으로 전달, 결과 저장, 재접속 조회, 다운로드, 재생성 후 기존 결과 보존.
- T05: 동일 requestKey 동시 요청 2건에서 호출 1회; payload 변경 409; 다른 키 동시 예약 1건; 전역/개인/금액 제한 직전 경쟁 테스트.
- T06: 429/5xx/timeout/DB 실패/Storage 실패 주입, unknown 자동 호출 금지, reconciliation 검증, 동의 철회 및 생성 중지 경쟁.
- T07: 성공한 동일 pet 생성만 대표 설정, 다른 pet/사용자/실패 결과 거부, 대표 삭제 시 해제, 대표 지정과 삭제 동시 테스트.
- T08: 추억 사진 0~5장 및 본문 조건 검증, 수정 중 새 파일 실패해도 기존 ready 기록 유지, 앨범/타임라인 동일 데이터, 날짜 미상/동률/cursor 정상, 타인 접근 차단.
- T09: 편지 생성/수정/삭제, version 충돌 409, XSS 방어, 타인 접근 차단, 외부 AI 전송 없음.
- T10: 일반 사용자 admin UI/API 직접 접근 거부, operator/owner 권한 차이, 설정 변경 감사 기록, 모의/실제 비용 분리, unknown 비용 0으로 오표시 금지.
- T11: 파일/반려동물 삭제 및 참조 제한, 계정 삭제 도중 신규 작업 차단, 실패 주입 후 재개, Storage 잔존 없음, 과거 JWT/만료 URL 검증.
- T12: export 소유권/만료/삭제 검증, 민감 정보 제외.
- T13: 360px 모바일 가로 스크롤 없음, 키보드 및 focus, 로딩/빈/오류 상태, 이미지 대체 텍스트.
- T14: 서로 다른 털색/무늬/견종 5마리 이상에 대해 보호자 유사도/디자이너 스타일 만족도 1~5 평가(유료 테스트는 별도 승인). 목표 평균 4 이상은 가설이며 미달 시 결과 그대로 보고.
- T15: 기존 prototype 데이터가 additive migration 전후 조회 가능, 원복/복구 절차 문서화. lint/typecheck/단위·통합/e2e/production build 결과 기록.

## 13. Codex 산출물 / Definition of Done

- 실제 실행 가능한 애플리케이션, 버전 고정 의존성 및 lockfile.
- 개발용 Supabase migration, seed 데이터(권리 확보 스타일 또는 명확한 placeholder), generated DB types, RLS/grants/Storage 정책, local integration tests.
- README: 설치/실행, 개발용 Supabase 연결, Auth redirect, mock/real 전환, 관리자 등록, 예산 설정, 오류 복구, 배포 절차, 알려진 제약.
- `.env.example` (비밀값 없음), API 계약 및 오류 코드, 작업 계획/테스트 결과, 삭제 및 reconciliation 스크립트.
- API 키가 없거나 외부 서비스 연결 권한이 없으면 연결 미검증으로 보고하고 mock/local 검증을 수행. 가짜 성공/가짜 비용/실제처럼 보이는 mock 금지.
- CLI 명령은 설치 버전의 --help 및 공식 문서를 확인. 기존 CLI config 유지, 신규 생성 시 설치 버전 형식 따름. 개발 DB에서 migration 검증 및 advisor 확인 후 사용자 승인된 프로젝트에만 적용.

## 14. 공식 자료 및 설계 한계

- 사업 배경: 얼간이 스튜디오 PRISM 2026 융합창업 11월 중간보고서(2026-11-24).
- 이전 기술 명세: LAST_WALK_CODEX_SPEC.md v1.0. 기존 AI 생성 계약과 안전장치의 상세 사항을 유지한다.
- Supabase 변경사항: https://supabase.com/changelog.md
- RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Storage 접근 제어: https://supabase.com/docs/guides/storage/security/access-control
- SSR Auth: https://supabase.com/docs/guides/auth/server-side/nextjs
- OpenAI Image API: https://developers.openai.com/api/docs/guides/image-generation
- Vercel 제한: https://vercel.com/docs/functions/limitations

본 문서는 기능/구현 계약이며 실제 프로젝트의 소스 코드, DB 또는 API 연결을 확인한 결과가 아니다. 기존 명세 파일의 내용을 기준으로 통합 설계했다. 인증 방식, 웹 앱 형태, 사진만 지원하는 앨범, 생성 및 저장량 한도, 다중 반려동물 허용, 관리자 역할, 개인정보 내보내기 방식은 초기 MVP 제안값이다. SQL은 일부 핵심 예시로 실제 실행 검증되지 않았으며 전체 migration은 Codex가 기존 DB 상태에 맞춰 완성하고 로컬에서 테스트해야 한다. 개인정보 정책과 제공자 보존 조건은 상용화 전 확정한다.
