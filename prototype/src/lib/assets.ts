/**
 * Image assets produced by the Codex image briefs (docs/CODEX_IMAGE_BRIEF.md).
 * Screens must read paths from here. While `ready` is false the file is not in public/ yet and the UI shows a
 * neutral placeholder instead of a broken image. Flip `ready` to true when the file is delivered.
 */
export type Asset = { src: string; ready: boolean; alt: string; width: number; height: number }

const asset = (src: string, alt: string, width: number, height: number, ready = false): Asset => ({ src, ready, alt, width, height })

export const styleSamples = {
  reference: asset("/images/styles/reference-photo.webp", "예시 강아지 사진", 1024, 1024, true),
  storybook: asset("/images/styles/storybook.webp", "동화책 수채화 그림체 예시", 1024, 1024, true),
  npc: asset("/images/styles/companion.webp", "따뜻한 게임 동료 그림체 예시", 1024, 1024, true),
  "soft-3d": asset("/images/styles/soft-3d.webp", "말랑한 입체 그림체 예시", 1024, 1024, true),
} as const

export const illustrations = {
  hero: asset("/images/illustrations/hero.webp", "숲길 끝에 앉아 뒤를 돌아보는 강아지 삽화", 1600, 1200, true),
  featureAlbum: asset("/images/illustrations/feature-album.webp", "펼쳐진 추억 앨범 삽화", 800, 600, true),
  featureLetter: asset("/images/illustrations/feature-letter.webp", "편지지와 목줄 삽화", 800, 600, true),
  featureCharacter: asset("/images/illustrations/feature-character.webp", "캔버스에 그려진 강아지 그림 삽화", 800, 600, true),
  onboarding1: asset("/images/illustrations/onboarding-1.webp", "앨범 위에 올린 강아지 앞발 삽화", 900, 900, true),
  onboarding2: asset("/images/illustrations/onboarding-2.webp", "붓과 물감 옆에 앉은 강아지 삽화", 900, 900, true),
  onboarding3: asset("/images/illustrations/onboarding-3.webp", "자물쇠가 달린 일기장 삽화", 900, 900, true),
  emptyPet: asset("/images/illustrations/empty-pet.webp", "빈 방석과 공 삽화", 600, 600, true),
  emptyMemory: asset("/images/illustrations/empty-memory.webp", "빈 액자가 걸린 벽 삽화", 600, 600, true),
  emptyLetter: asset("/images/illustrations/empty-letter.webp", "비어 있는 편지지 삽화", 600, 600, true),
  emptyCharacter: asset("/images/illustrations/empty-character.webp", "빈 캔버스와 붓 삽화", 600, 600, true),
  notFound: asset("/images/illustrations/not-found.webp", "갈림길에서 고개를 갸웃하는 강아지 삽화", 900, 700, true),
} as const

export const photoGuide = {
  goodFront: asset("/images/guide/good-front.webp", "좋은 예: 얼굴과 귀가 잘 보이는 정면 사진", 600, 600, true),
  goodFull: asset("/images/guide/good-full.webp", "좋은 예: 무늬가 보이는 전신 사진", 600, 600, true),
  badBlur: asset("/images/guide/bad-blur.webp", "피해 주세요: 흔들린 사진", 600, 600, true),
  badMany: asset("/images/guide/bad-many.webp", "피해 주세요: 여러 마리가 함께 나온 사진", 600, 600, true),
} as const
