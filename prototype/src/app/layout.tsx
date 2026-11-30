import type { Metadata, Viewport } from "next"
import { Shell } from "@/components/shell"
import "./globals.css"

export const metadata: Metadata = {
  title: { default: "LAST WALK · 반려동물과의 마지막 산책", template: "%s · LAST WALK" },
  description: "미디어월 앞을 걸으며 반려동물과의 마지막 산책을 마무리하고, 앱에서 그날의 기억을 간직해요.",
  referrer: "no-referrer",
}

export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" } // design-audit-ignore: 앱 표면색과 같은 값

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko" data-scroll-behavior="smooth">
    <body><Shell>{children}</Shell></body>
  </html>
}
