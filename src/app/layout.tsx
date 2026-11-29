import type { Metadata } from "next"
import { Shell } from "@/components/shell"
import "./globals.css"

export const metadata: Metadata = {
  title: { default: "LAST WALK · 반려동물 캐릭터 스튜디오", template: "%s · LAST WALK" },
  description: "함께한 기억을 한 장의 캐릭터 일러스트로 남겨보세요.",
  referrer: "no-referrer",
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko" data-scroll-behavior="smooth"><body><Shell>{children}</Shell></body></html>
}
