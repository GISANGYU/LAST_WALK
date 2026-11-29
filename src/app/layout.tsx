import type { Metadata, Viewport } from "next"
import { Gowun_Batang, Noto_Sans_KR } from "next/font/google"
import { Shell } from "@/components/shell"
import "./globals.css"

/*
 * 웹폰트는 next/font가 빌드 때 받아 같은 도메인에서 제공합니다(사용자 브라우저는 Google에 요청하지 않음).
 * 한글은 unicode-range 조각으로 필요한 글자만 내려받고, 라틴 조각만 preload 합니다.
 * Pretendard로 바꿀 때는 next/font/local + src/app/fonts/(OFL 라이선스 동봉)로 교체하고 변수 이름만 유지하세요.
 */
const sans = Noto_Sans_KR({
  subsets: ["latin"], weight: "variable", display: "swap", variable: "--font-sans-loaded",
})
const serif = Gowun_Batang({
  subsets: ["latin"], weight: ["400","700"], display: "swap", variable: "--font-serif-loaded", preload: false,
})

export const metadata: Metadata = {
  title: { default: "LAST WALK · 함께 걸은 시간을 기록하는 곳", template: "%s · LAST WALK" },
  description: "반려동물과 함께한 시간을 추억·편지·캐릭터 일러스트로 조용히 남겨 두는 곳이에요.",
  referrer: "no-referrer",
}

export const viewport: Viewport = { themeColor: "#faf7f1" } // design-audit-ignore: meta 값은 CSS 변수를 쓸 수 없어 --color-bg와 같은 값을 직접 씀

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko" data-scroll-behavior="smooth" className={sans.variable + " " + serif.variable}>
    <body><Shell>{children}</Shell></body>
  </html>
}
