# LAST WALK

얼간이 스튜디오의 PRISM 2026 11월 중간보고서를 바탕으로 만든 반려동물 추억 기록·AI 캐릭터 모바일 웹 MVP입니다. 보호자는 반려동물 프로필과 사진을 등록하고, 추억(앨범·타임라인)과 비공개 편지를 남기고, 사진을 참고한 2D 캐릭터를 만들어 대표 캐릭터로 지정할 수 있습니다. 운영자는 별도 관리자 화면에서 생성량·비용·한도를 관리합니다.

- 기능·완료 기준: [MVP 기능명세 v2.0](LAST_WALK_MVP_CODEX_SPEC.md) (이전 [AI 프로토타입 명세](LAST_WALK_CODEX_SPEC.md)의 호환 계약 유지)
- 구현 계획·단계별 결과·남은 검증: [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)

## 화면

하단 탭(모바일) / 상단 메뉴(데스크톱): **홈 · 추억 · AI 스튜디오 · 보관함 · 마이**. 관리자 화면은 `/admin` 아래 별도 레이아웃입니다.

| 경로 | 내용 |
|---|---|
| `/login`, `/onboarding` | 로그인(로컬 체험 / 이메일 링크·OTP), 신규 계정 안내(건너뛰기·마이에서 다시 보기) |
| `/` | 반려동물 선택, 대표 캐릭터, 최근 추억·캐릭터, AI 생성/추억/편지 바로가기 |
| `/pets/new`, `/pets/[id]`, `/pets/[id]/edit` | 프로필(생일·가족이 된 날·성별·상태·기억하는 날·외형/성격 메모), 사진 관리, 삭제 |
| `/studio`, `/create/[petId]`, `/generations/[id]` | 사진→그림체→설정→동의→생성, 결과 비교·다운로드·재생성·평가·대표 지정 |
| `/history` | 보관함: 반려동물·그림체·상태 필터, 대표 배지 |
| `/memories`, `/memories/new`, `/memories/[id]`, `/memories/[id]/edit` | 앨범·타임라인·편지 탭(같은 추억 데이터), 연도/날짜 미상 필터, 사진 0~5장 |
| `/letters/new`, `/letters/[id]` | 비공개 편지 작성·수정·삭제 (AI 답장·전송 없음) |
| `/mypage`, `/settings/privacy` | 계정·저장 공간, AI 동의 확인/철회, JSON 내보내기, 재인증 후 계정 삭제 |
| `/admin`, `/admin/generations`, `/admin/settings` | 기간별 지표·비용(확정/추정/예약 분리), 생성 기록 처리, 한도·예산·일시중지 |

## 로컬 체험

Node.js 24 이상과 pnpm 11.25.0에서 실행합니다.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

[로컬 스튜디오](http://localhost:3000)에서 **로그인 → 로컬 체험 시작 → 시작 안내 → 반려동물 등록 → 추억 남기기 / 캐릭터 만들기**를 진행합니다. 키나 Docker 없이 시작할 수 있습니다. 다른 포트를 쓰면 `APP_ORIGIN`을 브라우저 주소와 맞춥니다.

로컬 체험은 이 프로젝트의 SQL 마이그레이션을 파일명 순서로 PGlite에 적용하고(적용 이력은 `local_demo.migrations`), 사진과 결과를 로컬 데이터 폴더에 저장합니다.

- **로컬 데이터 위치**: 기본값은 프로젝트 밖인 `%LOCALAPPDATA%\last-walk\<프로젝트 경로 해시>` (macOS/Linux: `$XDG_DATA_HOME` 또는 `~/.local/share/last-walk/...`)입니다. 개발 서버가 감시하는 프로젝트 폴더에 DB 파일 쓰기가 섞이지 않도록 밖에 둡니다. 바꾸려면 `LAST_WALK_LOCAL_DIR`을 프로젝트 **밖**의 경로로 지정합니다.
- 이전 프로토타입의 v1 로컬 DB에서도 초기 파일을 재실행하지 않고 이후 마이그레이션만 적용합니다. 기존 사용자는 시작 안내를 이미 본 것으로 처리됩니다.
- 사진은 외부로 전송되지 않습니다. **MOCK** 결과는 원본 사진을 편집한 테스트용 PNG이며 화면과 PNG에 MOCK이 표시되고, 비용 통계에서 제외됩니다. 홈의 숲길 삽화는 예시입니다.
- 로컬 체험의 계정 삭제 재인증 코드는 화면에 표시됩니다(실제 서비스에서는 이메일 발송).

## 개발용 Supabase 연결

1. Docker 또는 Podman 환경에서 `pnpm exec supabase start`를 실행합니다. 처음 시작할 때 마이그레이션 2개와 스타일 시드 3종이 설치됩니다. 데이터를 다시 초기화해야 하면 대상이 로컬인지 확인하고 `pnpm exec supabase db reset --help`에 따라 실행합니다.
2. `.env.example`을 `.env.local`로 복사하고 API URL, Publishable Key, Secret Key를 설정합니다. 이전 스택의 키를 쓰는 경우 서버 전용 `SUPABASE_SERVICE_ROLE_KEY`를 대체값으로 쓸 수 있습니다. 브라우저 공개 접두어에는 Publishable Key만 둡니다.
3. 처음에는 `AI_PROVIDER=mock`으로 Auth·RLS·Storage를 검증합니다. Site URL과 리디렉션 허용 목록에 `APP_ORIGIN`과 `/auth/callback`을 넣습니다. 기본 매직링크의 PKCE 코드와 `token_hash`를 처리하며, 이메일 템플릿에 `{{ .Token }}`을 넣으면 `POST /api/auth/verify`로 6자리 OTP 로그인도 됩니다. 계정 삭제 재인증은 같은 이메일 OTP를 사용하므로 템플릿에 코드가 포함되어야 합니다.
4. 호스팅 개발 프로젝트는 프로젝트 참조와 마이그레이션 목록을 확인하고 적용합니다. 스타일 시드는 `supabase/seed.sql`로 등록합니다. 이 워크스페이스에서는 호스팅 프로젝트에 연결하거나 적용하지 않았습니다.

모든 테이블은 RLS가 켜져 있고 브라우저 직접 쓰기 권한이 없습니다. 기존 테이블의 직접 읽기는 본인 + 활성 계정일 때만 허용되며, 새 테이블(추억·편지·운영·개인정보)은 직접 읽기 권한도 없습니다. 모든 데이터 접근은 인증된 서버 API → `service_role` 전용 RPC(`last_walk`, `last_walk_memory`, `last_walk_admin`, `last_walk_privacy`)로 이루어지고, RPC가 매 호출마다 `profiles.account_status='active'`를 확인합니다. 원본·결과·추억 사진·썸네일·내보내기는 비공개 버킷에 저장되며 소유권 검증 후 300초 서명 URL로만 열립니다.

## 관리자 지정·운영 설정·비용

```sh
pnpm admin:grant <user-uuid> owner        # 또는 operator, 비활성화는 --disable
pnpm seed:pricing <pricing.json>          # 형식: docs/pricing.example.json
```

- 관리자는 명시적으로 지정한 계정만 가능하며 자동 생성·자기 승격은 없습니다. operator는 조회와 생성 기록 처리, owner는 운영 설정 변경까지 가능합니다. 모든 변경은 감사 기록에 남습니다.
- 한도·예산·일시중지의 원본은 `ai_settings` 테이블입니다. `AI_DAILY_USER_LIMIT`, `AI_DAILY_GLOBAL_LIMIT`, `AI_DAILY_BUDGET_USD`는 설정이 한 번도 변경되지 않았을 때 최초 값으로만 쓰입니다. 이후에는 `/admin/settings`에서 버전 충돌 검사와 함께 변경합니다.
- **실제(real) 생성은 가격표와 양수 일일 예산이 모두 있어야 예약됩니다.** 가격표는 OpenAI 공식 가격 페이지에서 확인한 값을 출처 URL·확인일과 함께 등록합니다. `maxRequestUsd`는 설정한 크기·품질과 최대 입력 장수 기준의 보수적 상한입니다. 이 저장소에는 확인되지 않은 단가를 넣지 않았습니다.
- 예약 시 UTC 일일 예산을 원자적으로 검사합니다(확정 금액, 그 외에는 예약 상한으로 계산). 제공자가 사용량을 반환하면 `estimated`, 운영자가 청구서와 대조하면 `confirmed`로 기록합니다. 추정값을 청구액으로 표시하지 않습니다. 금액이 예약 상한을 넘으면 운영자가 확인할 때까지 신규 생성이 중단됩니다. 앱 예산은 제공자 전체 청구의 hard cap이 아니므로 OpenAI 대시보드에서도 한도를 설정합니다.
- 프로토타입 시절 생성 기록은 `가격 미확인`으로 남고 0원으로 집계되지 않습니다.

## OpenAI 이미지 편집 연결

개발용 Supabase 연결 후 `AI_PROVIDER=openai`, `OPENAI_API_KEY`, 계정에서 허용된 `AI_IMAGE_MODEL`을 설정하고, 가격표·예산을 등록합니다. 다중 이미지 입력을 지원하는 GPT Image 모델을 선택합니다(이 프로젝트의 SDK와 문서에 `gpt-image-2.6-sunburst`가 있으나 실제 계정의 지원 여부는 별도 확인 필요). [OpenAI 이미지 생성 및 편집 가이드](https://developers.openai.com/api/docs/guides/image-generation)

선택한 강아지 사진 1~3장과 스타일 레퍼런스 0~2장만 바이너리로 전송합니다. 편지·추억·이메일은 전송하지 않습니다. 기본 출력은 1024×1024 PNG 한 장, 중간 품질이며, 자동 재시도는 하지 않습니다. 실행 직전에 계정 상태·반려동물·동의·운영 일시중지를 다시 확인하고, 동의가 철회된 대기 작업은 제공자 호출 없이 실패(미과금)로 끝납니다. 비용 승인 후 실제 생성 요청을 1회 검증합니다. [OpenAI API 데이터 정책](https://platform.openai.com/docs/guides/your-data)

## 스타일 등록

텍스트 스타일 시드는 버전 `1`입니다. 디자이너 이미지가 준비되면 다음 JSON으로 `pnpm seed:styles <스타일.json>`을 실행합니다. 기존 버전은 바꿀 수 없고 새 버전을 등록합니다.

```json
{
  "slug": "storybook",
  "version": 2,
  "name": "동화",
  "description": "팀 레퍼런스를 사용한 수채화 그림체",
  "promptTemplate": "Soft watercolor washes on textured paper with a clear silhouette.",
  "references": ["references/style.png"]
}
```

## 오류 복구·정리

로컬 모드의 CLI는 PGlite를 단독으로 열기 때문에 **개발 서버를 끈 뒤** 실행합니다. 기본은 조회만 하고 `--apply`를 붙여야 변경합니다.

- `pnpm reconcile [--apply]`: 임대가 만료된 실행에서 결과 PNG를 검증해 성공으로 확정하거나 확인 필요로 바꿉니다. 제공자 기록 확인 후 `--resolve-failed <생성 ID>`로 실패를 확정합니다. 관리자 화면 `/admin/generations`에서도 사유를 남기고 같은 처리를 할 수 있습니다. 어느 경로도 제공자를 다시 호출하지 않습니다.
- `pnpm reconcile --orphan <객체 경로>`: `photo_cleanup_required` 로그의 원본 객체를 1시간 뒤 참조 여부를 확인하고 정리합니다.
- `pnpm cleanup [--apply]`: 24시간 동안 확정되지 않은 추억 사진 업로드, 교체·삭제된 추억 사진, 중단된 추억 삭제, 만료된 내보내기 파일을 정리하고, 실패하거나 멈춘 계정 삭제 작업을 재개합니다.
- 기본 한도는 UTC 기준 사용자당 5회, 전체 30회이며 실패·삭제한 시도도 포함됩니다. 동일 요청 키 + 동일 payload는 기존 작업을, 다른 payload는 409를 반환합니다. 사용자당 동시 생성은 1건입니다.
- 계정 삭제: 재인증 → 계정 `deleting` 전환(이후 모든 API·직접 읽기·새 서명 URL 차단) → 세션 철회 → 대기 작업 취소 → 실행 중 생성 종료 대기 → Storage 객체 삭제와 사용자 경로 잔존 확인 → DB 정리(비식별 비용 합계만 유지) → Auth 사용자 삭제 순으로 진행합니다. 각 단계는 재실행할 수 있으며, 사용자는 계정과 분리된 수신증으로 7일간 상태를 조회하고 재시도할 수 있습니다. 이미 발급된 서명 URL은 최대 300초 유효할 수 있고, 백업·외부 제공자 보존 데이터는 즉시 완전 삭제를 약속하지 않습니다.

## 검증

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install chromium   # 또는 설치된 Chrome: PLAYWRIGHT_CHANNEL=chrome
pnpm test:e2e
pnpm build
```

Playwright는 포트 3100의 개발 서버를 직접 띄우고, 테스트 데이터와 결과물을 OS 임시 폴더에 둡니다. 서버 종료가 제한되는 Windows 환경에서는 별도 터미널에서 `APP_ORIGIN=http://localhost:3100`과 프로젝트 밖의 `LAST_WALK_LOCAL_DIR`로 `pnpm dev --port 3100`을 실행하고 `PLAYWRIGHT_EXTERNAL_SERVER=1`로 접속합니다.

`pnpm types:local`은 실제 마이그레이션을 PGlite에 적용해 [DB 타입](src/types/database.ts)을 다시 생성합니다. `pnpm test:db-locks`는 비어 있는 로컬 PostgreSQL 인스턴스(`LAST_WALK_TEST_DATABASE_URL`)에서 독립 세션 경쟁 조건을 검사합니다.

2026-11-29 로컬 결과: lint·타입 검사 통과, 단위·통합 테스트 39건 통과, 360px Chrome e2e 2건 통과(연속 2회), 프로덕션 빌드 통과. 세부 내역과 미검증 항목은 [구현 계획](docs/IMPLEMENTATION_PLAN.md)에 있습니다.

### 개발 서버가 계속 새로고침될 때

브라우저 콘솔에 `[Fast Refresh] rebuilding`이 반복되고 페이지가 끝없이 다시 열리면 Turbopack 개발 캐시가 꼬인 상태입니다(HMR 웹소켓에 `HMR hash mismatch`). 개발 서버를 끄고 `.next` 폴더를 지운 뒤 다시 `pnpm dev`를 실행합니다. 재발을 막기 위해 `next.config.ts`에서 영구 개발 캐시(`turbopackFileSystemCacheForDev`)를 꺼 두었습니다. 같은 폴더에서 개발 서버를 두 개 이상 동시에 띄우지 마세요.

## 배포

Vercel에는 Node.js 24, Supabase 개발 프로젝트 URL과 키, OpenAI 키·모델, 배포 주소의 `APP_ORIGIN`을 설정하고, 가격표·예산과 owner 계정을 등록합니다. 프로덕션은 Mock 모드와 필수 키 누락 요청을 거절합니다. 생성 핸들러 최대 실행 시간은 300초, SDK 타임아웃은 235초입니다. 이 저동시성 MVP는 브라우저가 실행 요청을 시작하며 화면 이탈 후 처리를 보장하지 않습니다. 상용 운영에서는 내구성 있는 작업 큐와 워커로 생성·계정 삭제를 옮깁니다. [Vercel Functions 실행 한도](https://vercel.com/docs/functions/limitations)

### 외부 연결이 필요한 남은 검증

- Docker/Podman이 없어 Supabase 전체 스택(실제 이메일 OTP/매직링크, PostgREST RLS, Storage 서명 URL·목록, `auth.admin.signOut`·`deleteUser`)을 실행 검증하지 못했습니다. RLS·업무 SQL은 PGlite에서 검증했습니다.
- 로컬 PostgreSQL이 없어 `pnpm test:db-locks`(독립 세션 경쟁)를 이번 변경 후 다시 실행하지 못했습니다. 스크립트는 새 설정 기반 한도에 맞게 갱신했습니다.
- 실제 OpenAI 유료 호출, 실제 단가 등록, 팀 스타일 레퍼런스, 강아지 5마리 이상의 유사도·스타일 평가(T14)는 진행하지 않았습니다.
- 개인정보 처리 안내 문구는 팀과 법률 검토가 필요합니다.
