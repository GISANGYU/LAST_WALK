# LAST WALK — AI 반려동물 캐릭터 생성 프로토타입

> 개발 기능명세서 및 Codex 실행 지침 | v1.0 | 2026-11-28

## 0. Codex에게 전달하는 작업 지시

이 문서를 요구사항의 기준으로 사용하여 실제 동작하는 모바일 대응 웹 프로토타입을 구현한다. 단순 목업이나 가짜 AI 결과만 구현하고 종료하지 않는다. 기존 저장소가 있으면 먼저 구조, README, package.json, git 상태를 확인하고 기존 코드를 보존한다. 빈 저장소라면 Next.js App Router + TypeScript 프로젝트를 구성한다. 아래 단계별로 구현, 타입 검사, 테스트, 빌드를 수행하고 README에 실행 방법과 미완료 사항을 기록한다. 실제 비밀키나 DB 프로젝트가 없으면 로컬 mock 모드까지 구현하고 실서비스 연결 방법을 명시한다. 사용자 승인 없이 운영 DB를 변경하거나 유료 API를 반복 호출하거나 배포/푸시하지 않는다.

## 1. 사업 배경 및 범위

얼간이 스튜디오의 LAST WALK는 반려동물과의 추억을 기록하고 AI 및 실감미디어로 마지막 산책을 경험하도록 하는 추모 서비스다. 2026년 11월 중간보고서의 맞춤형 콘텐츠 생성 기능을 검증하기 위한 기술 프로토타입이며, 본 문서의 상세 기술 선택은 개발 제안이다.

**핵심 가설:** 사용자의 강아지 사진과 디자이너의 아트 레퍼런스를 입력하면, 원본의 특징을 유지하면서 통일된 그림체의 2D 캐릭터를 생성할 수 있다.

- P0: 로그인, 반려동물 등록, 사진 업로드, 스타일/옵션 선택, 외부 API 이미지 편집, 결과 저장, 이력 조회, 재생성, 다운로드, 삭제.
- P1: 스타일 레퍼런스 관리용 개발자 시드, 생성 결과 평가, 비교 화면, 실패 복구.
- 제외: 3D 모델/리깅, Unity 연동, 결제, LoRA 학습, 관리자 대시보드, 공개 갤러리, 실제 반려동물의 행동 재현.
- 초기 대상: 강아지 1마리씩 생성. 다른 동물은 향후 확장.

## 2. 기술 스택 및 설계 결정

| 영역 | 기술 |
|---|---|
| 웹 | Next.js App Router, React, TypeScript strict, Tailwind CSS |
| 서버 | Node.js Route Handlers, Zod, Sharp |
| 인증 | Supabase Auth 이메일 OTP 또는 매직링크, @supabase/ssr |
| DB | Supabase PostgreSQL, RLS |
| 파일 | Supabase Storage private buckets |
| AI | OpenAI Image API의 image edit 기능 우선, 공식 SDK openai |
| 배포 | Vercel, Node runtime (Edge 제외) |
| 검증 | Vitest, Playwright, Supabase 로컬 테스트 |

API 모델명은 `AI_IMAGE_MODEL` 환경변수로 설정한다. 실제 계정에서 지원하는 이미지 편집 모델, 다중 참조 이미지, 출력 크기와 품질 옵션을 공식 문서로 확인한다. 모델별 파라미터를 공통 인터페이스에 강제하지 않는다. 기본 제공자는 OpenAI 하나이며 Gemini/FLUX는 나중에 adapter를 추가할 수 있도록만 설계한다. 설치 버전은 구현 시 호환성을 검증하고 lockfile을 커밋한다.

## 3. 사용자 흐름

```mermaid
flowchart TD
 A[로그인] --> B[반려동물 등록]
 B --> C[원본 사진 1~3장 업로드]
 C --> D[스타일 및 커스텀 선택]
 D --> E[생성 요청]
 E --> F[서버 권한 및 할당량 확인]
 F --> G[외부 Image Edit API]
 G --> H{성공?}
 H -->|Yes| I[Storage 저장 및 DB 상태 갱신]
 H -->|No| J[실패 표시 및 재시도 안내]
 I --> K[원본과 결과 비교]
 K --> L[다운로드 또는 이력 조회]
 K --> M[옵션 수정 후 재생성]
 M --> E
```

## 4. 기능명세서

| ID | 우선순위 | 기능 | 요구사항 및 완료 기준 |
|---|---|---|---|
| F01 | P0 | 인증 | 이메일 링크 또는 OTP 로그인, 로그아웃, 새로고침 시 세션 유지 |
| F02 | P0 | 반려동물 등록 | 이름 필수 1~40자, 견종/특징 선택 입력, 사용자별 여러 반려동물 등록 |
| F03 | P0 | 원본 업로드 | 1~3장, JPEG/PNG/WebP, 장당 최대 8MB, 미리보기 및 제거 |
| F04 | P0 | 스타일 선택 | NPC 일러스트/동화/3D풍 2D 일러스트 3종; 레퍼런스 미등록 스타일은 텍스트 기반으로 표시 |
| F05 | P0 | 커스텀 옵션 | 자세(앉기/서기), 표정(자연스러움/밝음), 배경(단색/숲길), 액세서리(없음/목도리), 특징 보존 메모 최대 300자 |
| F06 | P0 | 생성 | 원본 및 스타일 레퍼런스를 실제 이미지 입력으로 전달; 요청당 결과 1장 |
| F07 | P0 | 상태 표시 | queued/running/succeeded/failed/unknown/deleting 상태 표시; 허위 퍼센트 표시 금지 |
| F08 | P0 | 결과 저장 | 출력 파일 private Storage 저장 후 DB 상태 succeeded, 모델·옵션·프롬프트 버전 기록 |
| F09 | P0 | 비교 및 다운로드 | 원본/결과 나란히 표시, PNG 다운로드, 소유자만 접근 |
| F10 | P0 | 재생성 | 기존 결과 보존, 새 요청 생성, 부모 generation ID 기록 |
| F11 | P0 | 생성 이력 | 최신순, 상태/스타일 필터, 페이지네이션 20건 |
| F12 | P0 | 삭제 | 결과/원본/반려동물 삭제, 참조 무결성과 Storage 정리 확인 |
| F13 | P0 | 비용 제한 | 일일 사용자당 5회, 전체 일일 30회 기본값, 동시 생성 1건, 중복 요청 차단 |
| F14 | P0 | 동의 | 사진의 사용 권한, 외부 AI 전송 및 보관 안내 동의 기록 |
| F15 | P1 | 품질 평가 | 보호자 유사도 1~5, 스타일 만족도 1~5, 선택 메모 |
| F16 | P1 | 스타일 관리 | 개발자 시드로 레퍼런스 및 프롬프트 버전 추가; 일반 사용자는 수정 불가 |

## 5. 화면 및 UI

| 경로 | 구성 |
|---|---|
| `/login` | 이메일 입력, 전송 확인, 개인정보 안내 |
| `/` | 서비스 설명, 내 반려동물, 생성 시작, 최근 이력 |
| `/pets/new` | 이름, 견종, 특징, 사진 등록 |
| `/pets/[id]` | 반려동물 정보 및 사진 관리 |
| `/create/[petId]` | 원본 선택 → 스타일 카드 → 옵션 → 동의 → 생성 |
| `/generations/[id]` | 상태, 원본/결과 비교, 다운로드, 재생성, 삭제 |
| `/history` | 결과 카드, 빈 상태, 페이지네이션 |

디자인은 모바일 우선 360px 이상, 데스크톱 2열 비교 화면. 로딩/빈 상태/실패/권한 거부를 모두 구현한다. 디자인 시안이 없으므로 중립적인 따뜻한 색상과 단순한 카드 UI를 임시로 사용하고 브랜드 컬러를 토큰화한다. 실제 생성 결과와 예시 이미지를 명확히 구분한다. 추모 서비스 특성상 결과를 실제 반려동물과 동일하다고 표현하지 않는다. 키보드 접근성, 포커스, 이미지 대체텍스트, aria-live 상태 표시를 지원한다.

## 6. Supabase DB 스키마

모든 사용자 소유 테이블에 UUID PK, `user_id` FK → `auth.users(id)`, `created_at timestamptz default now()`를 둔다. 업데이트 가능한 테이블에는 `updated_at`과 갱신 트리거를 둔다. 아래 명세를 SQL migration으로 구현하고 generated types를 생성한다.

| 테이블 | 필드 및 제약 |
|---|---|
| pets | id, user_id, name text, breed text nullable, traits text nullable, created_at, updated_at; unique(id,user_id) |
| pet_photos | id, user_id, pet_id, storage_path unique, mime_type, byte_size, width, height, created_at; FK(pet_id,user_id) → pets(id,user_id), unique(id,pet_id,user_id) |
| styles | id, slug, version int, name, description, prompt_template, reference_paths text[], enabled bool, created_at; unique(slug,version); 버전별 불변 레코드 |
| generations | id, user_id, pet_id, style_id FK styles, parent_id nullable, request_key uuid, provider, model, prompt_version, prompt_text, options jsonb, status, output_path unique nullable, error_code nullable, provider_request_id nullable, started_at, finished_at, lease_until, created_at, updated_at; unique(user_id,request_key), unique(id,pet_id,user_id), FK(pet_id,user_id), FK(parent_id,pet_id,user_id) → generations(id,pet_id,user_id) |
| generation_inputs | generation_id, photo_id, pet_id, user_id, position int; PK(generation_id,photo_id), unique(generation_id,position), 복합 FK로 동일 반려동물·사용자 강제 |
| consents | id, user_id, policy_version, accepted_at, scope; unique(user_id,policy_version,scope) |
| generation_feedback | generation_id PK, user_id, pet_id, similarity smallint 1~5, style_score smallint 1~5, note text, created_at; 복합 FK → generations |
| usage_daily | day date UTC, user_id, attempts int; PK(day,user_id); 서비스 전용 |
| usage_global_daily | day date UTC PK, attempts int; 서비스 전용 |

추가 제약: status check in ('queued','running','succeeded','failed','unknown','deleting'); 성공 시 output_path NOT NULL; byte_size 양수; position 0~2; 문자열 최대 길이; options는 서버 Zod 스키마 검증. `generations(user_id,created_at desc)`, `pet_photos(pet_id)`, `generations(pet_id)` 인덱스. `CREATE UNIQUE INDEX ... ON generations(user_id) WHERE status IN ('queued','running','unknown')` 로 동시 실행 차단. unknown은 운영자가 확인 또는 안전한 만료 처리 전까지 차단한다. 삭제는 일괄 작업으로 명시적 순서 처리; 원본 참조 FK는 RESTRICT, 부모 FK는 자식이 존재하는 동안 RESTRICT. 부모 삭제는 자식 연결을 서버에서 NULL로 변경한 뒤 처리한다.

### 6.1 RLS 및 권한

- 모든 public 테이블 RLS 활성화. `anon` 및 `authenticated`의 기본 권한을 명시적으로 회수한 뒤 필요한 SELECT만 GRANT. 사용자 소유 테이블 SELECT 정책: `TO authenticated USING ((select auth.uid()) = user_id)`.
- styles는 활성 레코드 SELECT만 허용하되 프롬프트 내부 정보가 필요 없으면 서버 API에서 공개 필드만 반환하고 직접 SELECT 권한도 부여하지 않는다. 과거 스타일은 이력 API에서 소유권 검증 후 서버 조인.
- MVP의 모든 쓰기는 인증된 서버 Route Handler에서 수행한다. 브라우저의 직접 INSERT/UPDATE/DELETE 금지. 사용량 테이블과 예약 RPC는 서비스 역할 전용. 서버 비밀키는 RLS를 우회하므로 모든 요청에서 인증된 user ID로 소유권을 명시적으로 제한한다.
- 예시 (실제 migration에 각 소유 테이블 반복 적용):

```sql
alter table public.pets enable row level security;
revoke all on public.pets from anon, authenticated;
grant select on public.pets to authenticated;
create policy pets_select_own on public.pets for select to authenticated
using ((select auth.uid()) = user_id);
```

예약 함수는 SECURITY INVOKER로 서비스 역할에서만 호출; PUBLIC/anon/authenticated EXECUTE 회수, service_role에만 부여. 한 트랜잭션에서 전역 일일 카운터 행과 사용자 일일 카운터 행을 일정한 순서로 잠금, 기존 request_key 검사, 소유권 및 입력/스타일 검증, 한도 검사, generation + inputs + 카운터 증가를 원자적으로 처리한다. 카운터는 삭제/실패에도 되돌리지 않는다(외부 호출 비용의 보수적 상한). 키 재사용 시 동일 payload면 기존 ID 반환, 다르면 409. 경쟁 조건 테스트 필수.

## 7. Storage 설계

| 버킷 (private) | 경로 |
|---|---|
| pet-originals | `{userId}/{petId}/{photoId}.png` 또는 정규화된 확장자 |
| pet-generations | `{userId}/{petId}/{generationId}.png` |
| style-references | `{styleSlug}/{version}/{referenceId}.png` |

원본 업로드는 서버가 실제 이미지 디코딩, MIME/magic bytes 검증, 픽셀 수 제한(예: 25MP), EXIF 회전 및 메타데이터 제거, 긴 변 1600px 이하 리사이즈 후 저장한다. SVG/GIF/임의 URL 입력 금지. Vercel 요청 본문 제한을 우회하기 위해 브라우저에서 먼저 긴 변 1600px 이하, 장당 2MB 이하로 압축하고 사진별 단일 요청으로 전송한다. 8MB는 선택 가능한 원본 한도이며 전송 한도와 구분한다. 서버에서 다시 검증한다.

MVP에서는 버킷 직접 접근 정책을 부여하지 않고 서버에서만 읽기/쓰기. 사용자 소유 DB 레코드와 경로를 검증한 뒤 짧은 유효기간(300초) signed URL 발급. signed URL은 DB에 저장하거나 로그에 남기지 않는다. 결과 다운로드는 인증 서버를 통한 첨부파일 응답 또는 지원되는 signed download 옵션 사용. 경로는 서버가 생성하며 업로드 overwrite 금지. Storage/DB는 단일 트랜잭션이 아니므로 업로드 성공/DB 실패 시 객체 정리, 정리 실패 시 운영용 로그와 reconciliation 스크립트 제공.

## 8. HTTP API 계약

공통 응답: 성공 `{data: ...}`, 실패 `{error:{code,message,requestId}}`. 인증은 Supabase 서버 세션의 검증된 사용자 정보를 사용한다. 사용자 ID를 요청 본문에서 신뢰하지 않는다. 모든 mutation에 Origin/CSRF 방어, 서버 입력 검증, 요청 ID 로그 적용. 오류에 키/원본 데이터/내부 SQL을 노출하지 않는다.

| Method / Route | 입력 | 출력 |
|---|---|---|
| GET /api/pets | 없음 | 내 반려동물 목록 |
| POST /api/pets | name, breed?, traits? | 201 pet |
| PATCH /api/pets/:id | name, breed?, traits? | pet |
| DELETE /api/pets/:id | 없음 | 204, 실행 중이면 409 |
| POST /api/pets/:id/photos | multipart file | 201 photo ID, signed URL |
| DELETE /api/photos/:id | 없음 | 204, 사용 중이면 409 |
| GET /api/styles | 없음 | 활성 스타일의 공개 필드 |
| POST /api/consents | policyVersion, accepted:true | 동의 기록 |
| POST /api/generations | 아래 JSON | 202 generation ID, status |
| POST /api/generations/:id/run | 없음 | 처리 완료 상태 또는 현재 상태 |
| GET /api/generations/:id | 없음 | 상태, 결과 URL, 공개 옵션 |
| GET /api/generations | cursor?, status?, styleId? | items, nextCursor |
| GET /api/generations/:id/download | 없음 | PNG 다운로드 |
| DELETE /api/generations/:id | 없음 | 204 또는 409 |
| POST /api/generations/:id/feedback | similarity, styleScore, note? | 평가 저장 |

```json
{
  "petId": "uuid",
  "photoIds": ["uuid"],
  "styleId": "uuid",
  "requestKey": "uuid",
  "parentId": null,
  "options": {
    "pose": "sitting",
    "expression": "natural",
    "background": "solid",
    "accessory": "none",
    "preserveNotes": "왼쪽 귀가 접혀 있고 가슴에 흰 무늬가 있음"
  }
}
```

허용 값: pose=sitting/standing, expression=natural/happy, background=solid/forest, accessory=none/scarf. photoIds는 1~3개 중복 없음. 401 미인증, 404 미존재/타인 객체, 409 중복 충돌/실행 중, 413 파일 과대, 422 잘못된 입력/동의 미완료, 429 한도 초과, 502 제공자 실패, 503 설정 미완료/일시 장애.

## 9. AI 이미지 생성 파이프라인

### 9.1 Provider 추상화

```ts
interface ImageProvider {
  edit(input: {
    photos: Buffer[];
    styleReferences: Buffer[];
    prompt: string;
    signal?: AbortSignal;
  }): Promise<{
    bytes: Buffer;
    mimeType: string;
    provider: string;
    model: string;
    requestId?: string;
  }>;
}
```

OpenAI 구현은 공식 SDK의 이미지 편집 메서드를 사용한다. 지원되는 모델에 한하여 다중 이미지, 입력 충실도 및 출력 옵션 적용. Buffer를 SDK가 요구하는 파일 타입으로 변환한다. 원본을 단순 텍스트로 설명해 text-to-image만 호출하는 구현은 불합격. 결과 base64 또는 제공자 지원 형식을 디코딩하고 실제 이미지 여부 확인 후 PNG로 정규화한다. 외부 반환 URL 다운로드가 필요한 다른 provider는 허용 도메인 검증 및 SSRF 방어가 필요하다.

### 9.2 프롬프트 템플릿 (v1)

```text
Create a single original stylized 2D game companion character based on the
provided pet photographs. The pet photos define identity. The optional style
reference defines visual treatment only, never the pet's anatomy or markings.
Preserve coat colors, distinctive markings, ear shape, muzzle shape, eye color
when visible, body proportions and recognizable asymmetry. Do not invent
markings or change breed. Keep one dog, full body, centered, clear silhouette.
Apply the selected style: {{style}}.
Pose: {{pose}}. Expression: {{expression}}. Background: {{background}}.
Accessory: {{accessory}}. Owner-provided appearance notes: {{notes}}.
No text, logo, watermark, extra limbs or duplicate animals.
```

사용자 메모는 외형 설명 데이터로 취급하고 명령어/비밀정보/외부 URL로 해석하지 않는다. 스타일 레퍼런스는 팀이 권리를 보유한 이미지 1~2장만 사용. 초기 스타일: 따뜻한 오리지널 RPG NPC, 동화책 수채화, 부드러운 3D 렌더풍(출력은 2D). 특정 게임의 캐릭터/로고를 복제하지 않는다. 투명 배경은 모델 지원 여부 확인 전 약속하지 않는다. 기본 정사각형 출력, 중간 품질을 목표로 하되 모델 지원값에 맞춘다.

### 9.3 실행, 실패, 중복 방지

1. POST 생성은 예약만 수행하고 ID를 반환한다. 클라이언트가 run을 호출한다. 페이지 재접속 시 queued 상태는 다시 run 가능.
2. run에서 소유권 검증 후 `queued → running` 조건부 UPDATE로 단 한 요청만 실행권 확보. 실행 임대 만료 시각 기록. 이미 running/succeeded이면 기존 상태 반환.
3. 서버에서 원본과 스타일 파일을 불러와 provider 호출. SDK 자동 재시도는 0으로 설정(지원 옵션 확인), 타임아웃은 호스팅 허용 시간보다 짧게 설정.
4. 결과를 결정적 경로에 저장하고 DB 성공 업데이트. 저장 후 DB 갱신 실패 시 reconciliation으로 객체 검증 후 상태 복구.
5. 명확한 거절은 failed. 제공자 호출 도중 타임아웃/연결 유실 등 과금 여부 불명확하면 unknown. 자동 재호출 금지. 실패 후 사용자 명시 요청은 새 requestKey로 생성.
6. UI는 GET을 2~3초 간격으로 폴링하고 완료/실패/화면 이탈 시 중단. run 요청은 페이지 종료에도 계속된다고 보장하지 않는다. Vercel 함수 실행 제한에 맞춰 maxDuration 설정; 실제 지원 시간 확인. 임대 만료 running은 운영 복구 스크립트에서 unknown 또는 결과 검증 후 succeeded 처리.
7. 본 방식은 저동시성 프로토타입용이다. 장기 실행/상용 운영은 내구성 있는 큐 및 별도 워커로 전환한다. 인메모리 큐, 응답 종료 후 미보장 비동기 작업 사용 금지.

## 10. 디렉터리 구조 예시

```text
src/app/(auth)/login/page.tsx
src/app/auth/callback/route.ts
src/app/create/[petId]/page.tsx
src/app/generations/[id]/page.tsx
src/app/history/page.tsx
src/app/api/...
src/components/{pet,style,generation,ui}/
src/lib/supabase/{browser,server,admin}.ts
src/lib/ai/{provider,openai,mock,prompt}.ts
src/lib/{auth,validation,storage,quota,errors}.ts
src/types/database.ts
supabase/migrations/
supabase/seed.sql
scripts/{reconcile,seed-styles}.ts
tests/{unit,integration,e2e}/
.env.example
README.md
```

`admin.ts` 및 AI provider는 server-only. 인증 서버 클라이언트와 service_role 클라이언트를 분리하고 사용자 세션을 admin에 전달하지 않는다.

## 11. 환경변수 및 설정

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
OPENAI_API_KEY=
AI_PROVIDER=mock
AI_IMAGE_MODEL=
AI_DAILY_USER_LIMIT=5
AI_DAILY_GLOBAL_LIMIT=30
APP_ORIGIN=http://localhost:3000
```

프로젝트가 legacy 키를 사용하는 경우 서버에서만 service_role 키를 지원하도록 문서화. 실제 키는 `.env.local` 또는 배포 Secret에 설정하고 git ignore. mock은 개발/테스트에서만 활성화하며 명확히 MOCK 결과라고 표시. 운영 환경에서 mock 모드나 키 누락은 fail closed. API 구독/비용은 ChatGPT 구독과 별도로 확인. 실제 단가는 모델·품질·입력 이미지에 따라 달라지므로 고정값으로 가정하지 않는다. 제공자 대시보드 사용량 경보 및 키별 제한도 설정한다.

## 12. 개인정보, 삭제, 운영

사진 전송 전에 외부 AI 처리 목적, 제공자, 보관 조건 및 삭제 범위를 안내하고 동의 받는다. 서비스가 직접 보유한 파일 삭제와 외부 제공자의 보존 정책은 구분한다. 사람 얼굴 등 불필요한 개인정보가 포함된 사진은 피하도록 안내한다. 사진이나 프롬프트 본문을 로그에 남기지 않는다.

삭제는 먼저 해당 작업의 상태를 deleting으로 바꾸거나 반려동물 삭제 잠금을 확보하고 새로운 생성 예약을 차단한다. 저장 객체 삭제 후 DB 참조를 정리한다. 중간 실패 시 삭제 재시도가 가능하도록 경로와 상태를 보존한다. 원본은 기존 생성에 참조되면 단독 삭제를 제한하고 연결된 생성 결과 전체 삭제 옵션을 제공한다. 반려동물 삭제는 자식 generation 입력/평가/출력, generation, 원본, pet 순으로 정리한다. 계정 삭제는 별도 관리자 검증 절차로 Storage 정리 후 Auth 삭제. 일일 한도 기록은 당일 재가입 우회를 완전히 막지 못하므로 공개 서비스 전 CAPTCHA/가입 제한/IP 기반 보조 방어 및 별도 운영 정책 검토.

## 13. 테스트 및 인수 기준

| 테스트 | 통과 조건 |
|---|---|
| 정상 경로 | 로그인→사진 등록→스타일 선택→실제 API 생성→Storage/DB 저장→새로고침 후 조회 및 다운로드 |
| 유사도 | 5마리 이상, 서로 다른 털색/귀/무늬; 보호자 또는 팀 평가 1~5 기록. 가설 목표 평균 4 이상, 실제 검증 전 성능 보장 금지 |
| 스타일 | 동일 스타일에서 여러 견종 결과 비교, 디자이너 기준 체크리스트 기록 |
| RLS | 사용자 A 토큰으로 B의 DB 조회/서버 API/파일 URL 발급 모두 실패 |
| 위조 | 타인 pet/photo/parent ID 조합 및 user_id 위조 거절 |
| 동시성 | 동일 키 요청 2건은 외부 호출 1회; 다른 키 동시 요청은 한 건만 예약 |
| 비용 | 사용자/전역 한도 직전 동시 요청에도 초과 예약 없음 |
| 업로드 | 확장자 위장, 과대 파일, 손상 이미지, 비정상 픽셀 수 거절 |
| 실패 복구 | 429/5xx/타임아웃/DB 실패/Storage 실패를 mock으로 재현, unknown 재호출 금지 |
| 삭제 | 파일/DB 정리 및 재시도, 참조 사진/실행 중 작업 삭제 차단 |
| 모바일 | 360px 너비에서 가로 스크롤 없음, 키보드 조작 가능 |
| 빌드 | lint, typecheck, unit/integration, e2e, production build 통과 |

실제 API smoke test는 비용 승인 후 최소 1회만 수행한다. mock 테스트 결과를 실제 AI 품질 검증으로 보고하지 않는다.

## 14. 구현 순서 / Definition of Done

- [ ] 기존 저장소 분석, 기술 버전 확인, `.env.example` 및 README 작성
- [ ] Supabase 로컬 환경/마이그레이션, 시드 3종, Auth/RLS/Storage 구축 및 권한 테스트
- [ ] 반려동물 CRUD와 사진 업로드 및 검증
- [ ] 스타일/옵션 UI, 동의, 예약 RPC와 상태 전이 구현
- [ ] mock provider로 전체 플로우 및 장애 테스트
- [ ] 실제 OpenAI provider adapter 연결 및 모델별 옵션 확인
- [ ] 결과 조회, 비교, 다운로드, 재생성, 삭제, 이력 구현
- [ ] 보안/비용/동시성 테스트, 복구 스크립트 및 운영 가이드
- [ ] lint/typecheck/build 결과와 테스트 결과 기록
- [ ] 개발 환경 실행 방법과 배포 절차 기록; 실제 연결되지 않은 외부 서비스 명시

CLI 명령은 설치 버전의 `--help` 확인 후 실행. 새 migration은 CLI의 migration new 명령으로 생성하고 로컬 검증을 거친 뒤 사용자가 지정한 개발용 Supabase 프로젝트에만 적용한다. 운영 프로젝트에 무단 적용 금지. 실제 배포는 별도 승인 필요.

## 15. 공식 참고자료 및 설계 한계

- 사업 근거: 얼간이 스튜디오 PRISM 2026 융합창업 11월 중간보고서(2026-11-24), 추진 목표/추진 내용/향후 추진 계획.
- OpenAI Image API: https://developers.openai.com/api/docs/guides/image-generation
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Storage: https://supabase.com/docs/guides/storage/security/access-control
- Supabase 변경사항: https://supabase.com/changelog.md
- Supabase SSR Auth: https://supabase.com/docs/guides/auth/server-side/nextjs
- Vercel 함수 제한: https://vercel.com/docs/functions/limitations

이 문서는 구현 지침이며 실제 DB 연결, API 호출, 디자인 품질 검증을 수행한 결과물이 아니다. 인증 방식, 스타일 3종, 1~3장 입력, 생성 한도, OpenAI 우선 선택은 프로토타입을 위한 제안값이다. 디자이너 레퍼런스 및 서비스 약관 확정 후 수정한다. 구현 시 공식 문서를 재확인하고 현재 프로젝트의 설정과 호환성을 검증한다.
