"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Archive, ArrowUpRight, BookHeart, Footprints, House, LogOut, Shield, Sparkles, UserRound } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { Profile } from "@/lib/contracts"
import { api, useData } from "./client"
import { Failure } from "./ui"

const tabs = [
  { href: "/", label: "홈", icon: House, match: (path: string) => path === "/" || path.startsWith("/pets") || path === "/onboarding" },
  { href: "/memories", label: "추억", icon: BookHeart, match: (path: string) => path.startsWith("/memories") || path.startsWith("/letters") },
  { href: "/studio", label: "AI 스튜디오", icon: Sparkles,
    match: (path: string) => path.startsWith("/studio") || path.startsWith("/create") || path.startsWith("/generations") },
  { href: "/history", label: "보관함", icon: Archive, match: (path: string) => path.startsWith("/history") },
  { href: "/mypage", label: "마이", icon: UserRound, match: (path: string) => path.startsWith("/mypage") || path.startsWith("/settings") },
]
const adminTabs = [
  { href: "/admin", label: "대시보드" },
  { href: "/admin/generations", label: "생성 기록" },
  { href: "/admin/settings", label: "운영 설정" },
]
const bare = (path: string) => path === "/login" || path === "/onboarding"

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const me = useData<Profile>("/me")
  const refreshMe = me.refresh
  const previousPath = useRef(pathname)
  const [logoutError,setLogoutError] = useState<unknown>()
  const [busy,setBusy] = useState(false)
  const admin = pathname.startsWith("/admin")
  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    refreshMe()
  },[pathname,refreshMe])

  async function signOut() {
    setBusy(true)
    setLogoutError(undefined)
    try {
      await api("/auth/logout","POST")
      me.refresh()
      router.replace("/login")
    } catch (error) {
      setLogoutError(error)
    } finally { setBusy(false) }
  }
  const signedIn = Boolean(me.data)
  const showTabs = signedIn && !admin && !bare(pathname)
  return <>
    <a href="#main" className="skip">본문으로 건너뛰기</a>
    <header className={"site-header" + (admin ? " admin-header" : "")}><div className="header-inner">
      <Link href={admin ? "/admin" : "/"} className="brand" aria-label={admin ? "LAST WALK 관리자 홈" : "LAST WALK 홈"}>
        <span className="brand-icon">{admin ? <Shield size={20} aria-hidden="true"/> : <Footprints size={21} strokeWidth={1.8} aria-hidden="true"/>}</span>
        <span>LAST WALK<span className="brand-dot">.</span>{admin && <small className="admin-badge">관리자</small>}</span>
      </Link>
      <nav aria-label={admin ? "관리자 메뉴" : "주 메뉴"} className="top-nav">
        {(admin ? adminTabs : signedIn ? tabs : []).map(tab => {
          const current = admin ? pathname === tab.href : (tab as typeof tabs[number]).match(pathname)
          return <Link key={tab.href} href={tab.href} aria-current={current ? "page" : undefined}>{tab.label}</Link>
        })}
      </nav>
      <div className="header-actions">
        {admin ? <Link href="/" className="button button-small button-quiet">서비스로</Link> :
          me.data?.adminRole && <Link href="/admin" className="button button-small button-quiet">관리자</Link>}
        {signedIn ? <button type="button" className="button button-small button-quiet" onClick={signOut} disabled={busy}>
          <LogOut size={15} aria-hidden="true"/><span>로그아웃</span>
        </button> : pathname !== "/login" && <Link href="/login" className="button button-small button-quiet">로그인 <ArrowUpRight size={15}/></Link>}
      </div>
    </div></header>
    <main id="main" tabIndex={-1} className={"main-wrap" + (showTabs ? " with-tabs" : "")}>
      {logoutError ? <Failure error={logoutError}/> : null}
      {children}
    </main>
    {showTabs && <nav className="tab-bar" aria-label="하단 메뉴">
      {tabs.map(({ href,label,icon:Icon,match }) => <Link key={href} href={href} aria-current={match(pathname) ? "page" : undefined}>
        <Icon size={21} aria-hidden="true"/><span>{label}</span>
      </Link>)}
    </nav>}
    <footer className={"footer" + (showTabs ? " with-tabs" : "")}><div><span>LAST WALK</span><span>얼간이 스튜디오</span></div></footer>
  </>
}
