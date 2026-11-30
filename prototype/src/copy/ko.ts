/**
 * 사용자 화면 문구 모음(A10). 지금은 셸·공통 컴포넌트 문구만 있습니다.
 * 새 화면 문구도 컴포넌트에 직접 쓰기보다 여기에 영역별로 추가하면 이후 다국어·문구 검수가 쉬워집니다.
 * 용어 원칙: MOCK·OpenAI·API·NPC·텍스트 기반·원본·비식별 같은 내부 용어는 쓰지 않습니다(작업 지시서 5.6).
 */
export const ko = {
  brand: { name: "LAST WALK", tagline: "함께 걸은 시간을 기록하는 곳" },
  shell: {
    skip: "본문으로 건너뛰기",
    home: "LAST WALK 홈",
    adminHome: "LAST WALK 관리자 홈",
    adminBadge: "관리자",
    backToService: "서비스로",
    login: "로그인",
    signOut: "로그아웃",
    myPage: "마이",
    mainMenu: "주 메뉴",
    adminMenu: "관리자 메뉴",
    bottomMenu: "하단 메뉴",
  },
  /** 결정 A0 승인 전: 명세 3장 탭 구성 유지, 라벨만 짧게 */
  tabs: { home: "홈", memories: "추억", studio: "스튜디오", history: "보관함", my: "마이" },
  adminTabs: { dashboard: "대시보드", generations: "생성 기록", settings: "운영 설정" },
  footer: {
    about: "서비스 소개",
    terms: "이용약관",
    privacy: "개인정보 처리방침",
    help: "도움말·문의",
    notice: "AI로 만든 캐릭터는 사진을 참고한 그림이며 실제 반려동물과 같지 않을 수 있어요.",
    copyright: "© 2026 얼간이 스튜디오 · 계원예술대학교 PRISM 2026 융합창업",
    contactLabel: "문의",
    /** TODO(A4): 팀 문의 주소로 교체 */
    contactEmail: "team@example.com",
  },
  common: {
    loading: "불러오는 중",
    retry: "다시 불러오기",
    requestId: "문의 번호",
    loginRequired: "로그인이 필요해요",
    close: "닫기",
    cancel: "취소",
    save: "저장",
    optional: "선택",
    leaveConfirm: "저장하지 않은 내용이 있어요. 이 화면을 떠날까요?",
    allPets: "전체 반려동물",
    pet: "반려동물",
  },
} as const
