# LAST WALK · 웹 프로토타입

현장 미디어월에서 반려동물과 마지막 산책을 마무리하는 서비스의 웹앱입니다. 로컬 체험은 개발용 데이터베이스와 샘플 이미지를 사용합니다.

## 실행

Node.js 24 이상, pnpm 11.25.0에서 `prototype/` 디렉터리로 이동해 실행합니다.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

- [앱 홈](http://localhost:3000/)에서 **미디어월 체험 미리보기**를 누릅니다.
- [산책 화면](http://localhost:3000/walk)에서 **미디어월 창 열기**를 눌러 같은 브라우저에 두 번째 창을 띄웁니다.
- 앱에서 **입장 체험 → 산책 시작 → 마지막 인사로 → 산책 마무리**를 누르면 미디어월 창에도 같은 장면이 표시됩니다.
- [로그인 화면](http://localhost:3000/login)의 **체험 시작하기**에서 반려동물 등록, 추억·편지, 캐릭터 보관함을 둘러볼 수 있습니다.

실제 미디어월 설치, 현장 QR 연동 및 보행 감지는 현장 검증 범위입니다. 기본 개발 모드에서는 외부 서비스 키 없이 로컬 기능을 확인할 수 있습니다.

## 검사

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm audit:design
```

Chrome을 사용해 E2E를 실행할 때는 `PLAYWRIGHT_CHANNEL=chrome`을 설정합니다. Windows에서 기본 Turbopack 빌드가 작업자 실행 오류로 중단되면 `pnpm build --webpack`으로 빌드를 확인할 수 있습니다.
