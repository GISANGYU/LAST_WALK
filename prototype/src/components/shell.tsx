"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Archive, ArrowLeft, BookHeart, Footprints, House, LogOut, Shield, Sparkles, UserRound } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { Profile } from "@/lib/contracts"
import { ko } from "@/copy/ko"
import { api, useData } from "./client"
import { Button, Failure } from "./ui"
import { PetSwitcher } from "./pet-switcher"

/* 결정 A0 승인 전: 명세 3장의 5개 탭을 유지하고 라벨만 짧게 다듬습니다. */
const tabs = [
  { href: "/", label: ko.tabs.home, icon: House, match: (path: string) => path === "/" || path.startsWith("/pets") || path === "/onboarding" },
  { href: "/memories", label: ko.tabs.memories, icon: BookHeart, match: (path: string) => path.startsWith("/memories") || path.startsWith("/letters") },
  { href: "/studio", label: ko.tabs.studio, icon: Sparkles,
    match: (path: string) => path.startsWith("/studio") || path.startsWith("/create") || path.startsWith("/generations") },
  { href: "/history", label: ko.tabs.history, icon: Archive, match: (path: string) => path.startsWith("/history") },
  { href: "/mypage", label: ko.tabs.my, icon: UserRound, match: (path: string) => path.startsWith("/mypage") || path.startsWith("/settings") },
]
const adminTabs = [
  { href: "/admin", label: ko.adminTabs.dashboard },
  { href: "/admin/generations", label: ko.adminTabs.generations },
  { href: "/admin/settings", label: ko.adminTabs.settings },
]
const footerLinks = [
  { href: "/about", label: ko.footer.about },
  { href: "/terms", label: ko.footer.terms },
  { href: "/privacy-policy", label: ko.footer.privacy, strong: true },
  { href: "/help", label: ko.footer.help },
]

const bare = (path: string) => path === "/login" || path === "/onboarding"
/** 입력 화면: 하단 탭을 숨기고 StickyActionBar 자리를 비웁니다. */
export const isInputScreen = (path: string) =>
  path === "/pets/new" || path === "/memories/new" || path === "/letters/new" ||
  path.startsWith("/create/") || /\/edit\/?$/.test(path)

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  if (pathname === "/walk/wall") return <main className="wall-shell">{children}</main>
  return <AppShell pathname={pathname}>{children}</AppShell>
}

function AppShell({ children, pathname }: { children: React.ReactNode; pathname: string }) {
  const me = useData<Profile>("/me")
  const refreshMe = me.refresh
  const previousPath = useRef(pathname)
  const admin = pathname.startsWith("/admin")
  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    refreshMe()
  },[pathname,refreshMe])

  const signedIn = Boolean(me.data)
  const input = isInputScreen(pathname)
  const walk = pathname === "/walk"
  const appFrame = !admin && (signedIn || walk || bare(pathname))
  const showTabs = signedIn && !admin && !bare(pathname) && !input && !walk
  const spacing = showTabs ? " with-tabs" : input ? " with-action-bar" : ""
  return <div className={admin ? "admin-theme" : appFrame ? "app-frame" : undefined}>
    <a href="#main" className="skip">{ko.shell.skip}</a>
    <header className="site-header"><div className="header-inner">
      {walk ? <Link href="/" className="icon-button" aria-label="홈으로"><ArrowLeft aria-hidden="true"/></Link> : <Link href={admin ? "/admin" : "/"} className="brand" aria-label={admin ? ko.shell.adminHome : ko.shell.home}>
        <span className="brand-icon">{admin ? <Shield aria-hidden="true"/> : <Footprints aria-hidden="true"/>}</span>
        <span>LAST WALK<span className="brand-dot">.</span>{admin && <small className="admin-badge">{ko.shell.adminBadge}</small>}</span>
      </Link>}
      {walk && <span className="app-bar-title">미디어월 체험</span>}
      {admin && <nav aria-label={ko.shell.adminMenu} className="top-nav">
        {adminTabs.map(tab => {
          const current = pathname === tab.href
          return <Link key={tab.href} href={tab.href} aria-current={current ? "page" : undefined}>{tab.label}</Link>
        })}
      </nav>}
      <div className="header-actions">
        {admin ? <Link href="/" className="button button-small button-quiet">{ko.shell.backToService}</Link> :
          walk ? null :
          signedIn ? <PetSwitcher/> :
          pathname !== "/login" && <Link href="/login" className="header-login">{ko.shell.login}</Link>}
      </div>
    </div></header>
    <main id="main" tabIndex={-1} className={"main-wrap" + spacing}>{children}</main>
    {showTabs && <nav className="tab-bar" aria-label={ko.shell.bottomMenu}>
      {tabs.map(({ href,label,icon:Icon,match }) => <Link key={href} href={href} aria-current={match(pathname) ? "page" : undefined}>
        <Icon aria-hidden="true"/><span>{label}</span>
      </Link>)}
    </nav>}
    {!admin && !signedIn && !walk && <Footer className={spacing}/>}
  </div>
}

function Footer({ className }: { className: string }) {
  return <footer className={"footer" + className}><div className="footer-inner">
    <p className="footer-brand"><strong>{ko.brand.name}</strong><span>{ko.brand.tagline}</span></p>
    <nav aria-label="서비스 정보"><ul className="footer-links">
      {footerLinks.map(link => <li key={link.href}>
        <Link href={link.href} className={link.strong ? "footer-strong" : undefined}>{link.label}</Link></li>)}
      <li><a href={"mailto:" + ko.footer.contactEmail}>{ko.footer.contactLabel} {ko.footer.contactEmail}</a></li>
    </ul></nav>
    <p className="footer-note">{ko.footer.notice}</p>
    <p className="footer-copy">{ko.footer.copyright}</p>
  </div></footer>
}

/** 로그아웃 — 헤더에서 빼고 마이 하단에 둡니다(작업 지시서 4.2). */
export function SignOutButton() {
  const router = useRouter()
  const [error,setError] = useState<unknown>()
  const [busy,setBusy] = useState(false)
  async function signOut() {
    setBusy(true)
    setError(undefined)
    try {
      await api("/auth/logout","POST")
      router.replace("/login")
      router.refresh()
    } catch (signOutError) {
      setError(signOutError)
    } finally { setBusy(false) }
  }
  return <>
    {error ? <Failure error={error}/> : null}
    <Button variant="ghost" onClick={signOut} disabled={busy}><LogOut aria-hidden="true"/>{ko.shell.signOut}</Button>
  </>
}
