"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, Footprints, MailCheck } from "lucide-react"
import { useEffect, useState } from "react"
import { login as copy } from "@/copy/public"
import { api, useData } from "./client"
import { Badge, Button, Failure, Field, Loading } from "./ui"

const resendCooldown = 60

/**
 * 로그인(S01). 모드는 GET /api/auth/mode로 정해집니다.
 * - 로컬 체험(demo): 이메일 없이 바로 세션을 만듭니다.
 * - 실서버: 이메일 → 인증 메일(링크 또는 6자리 코드) → POST /api/auth/verify.
 */
export function Login({ invalidLink }: { invalidLink: boolean }) {
  const mode = useData<{ demo: boolean; provider: string }>("/auth/mode")
  return <div className="narrow-page auth">
    <Link href="/" className="back-link"><ArrowLeft aria-hidden="true"/>{copy.back}</Link>
    <section className="panel auth-panel" aria-labelledby="auth-title">
      <span className="auth-mark" aria-hidden="true"><Footprints/></span>
      <h1 id="auth-title">{copy.title}</h1>
      <p className="auth-subtitle">{copy.subtitle}</p>
      {invalidLink && <Failure error={new Error(copy.invalidLink)}/>}
      {mode.error ? <Failure error={mode.error} retry={mode.refresh}/> : !mode.data ? <Loading/> :
        mode.data.demo ? <DemoLogin/> : <EmailLogin/>}
    </section>
    <p className="auth-consent">
      {copy.consentBefore}<Link href="/terms">{copy.terms}</Link>{copy.consentMiddle}
      <Link href="/privacy-policy">{copy.privacy}</Link>{copy.consentAfter}
    </p>
  </div>
}

function DemoLogin() {
  const router = useRouter()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  async function start(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    setBusy(true)
    try {
      await api<{ sent: boolean }>("/auth/login","POST",{})
      router.replace("/")
    } catch (startError) {
      setError(startError)
      setBusy(false)
    }
  }
  return <form onSubmit={start} className="form-stack">
    <p className="auth-demo"><Badge tone="accent">{copy.demoBadge}</Badge><span>{copy.demoNotice}</span></p>
    {error ? <Failure error={error}/> : null}
    <Button type="submit" size="large" block disabled={busy}>{busy ? copy.busy : copy.demoStart} <ArrowRight aria-hidden="true"/></Button>
  </form>
}

function EmailLogin() {
  const router = useRouter()
  const [email,setEmail] = useState("")
  const [sentTo,setSentTo] = useState<string>()
  const [code,setCode] = useState("")
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const [cooldown,setCooldown] = useState(0)
  const [resent,setResent] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown(value => value - 1), 1000)
    return () => window.clearTimeout(timer)
  },[cooldown])

  async function send(address: string) {
    setError(undefined)
    setBusy(true)
    try {
      const result = await api<{ sent: boolean }>("/auth/login","POST",{ email:address })
      if (!result.sent) { router.replace("/"); return }
      setSentTo(address)
      setCooldown(resendCooldown)
      return true
    } catch (sendError) {
      setError(sendError)
    } finally { setBusy(false) }
  }
  async function submitEmail(event: React.FormEvent) {
    event.preventDefault()
    await send(email.trim())
  }
  async function resend() {
    if (!sentTo || cooldown > 0) return
    setResent(false)
    if (await send(sentTo)) setResent(true)
  }
  async function verify(event: React.FormEvent) {
    event.preventDefault()
    if (!sentTo) return
    setError(undefined)
    setResent(false)
    setBusy(true)
    try {
      await api("/auth/verify","POST",{ email:sentTo, token:code.trim() })
      router.replace("/")
      router.refresh()
    } catch (verifyError) {
      setError(verifyError)
      setBusy(false)
    }
  }
  function changeEmail() {
    setSentTo(undefined)
    setCode("")
    setError(undefined)
    setResent(false)
    setCooldown(0)
  }

  if (!sentTo) return <form onSubmit={submitEmail} className="form-stack">
    <Field label={copy.emailLabel}>
      <input type="email" name="email" autoComplete="email" required maxLength={254} inputMode="email"
        placeholder={copy.emailPlaceholder} value={email} onChange={event => setEmail(event.target.value)}/>
    </Field>
    {error ? <Failure error={error}/> : null}
    <Button type="submit" size="large" block disabled={busy}>{busy ? copy.busy : copy.send} <ArrowRight aria-hidden="true"/></Button>
  </form>

  return <div className="form-stack">
    <div className="auth-sent" role="status">
      <MailCheck aria-hidden="true"/>
      <div>
        <strong>{copy.sentTitle}</strong>
        <p><span className="sr-only">{copy.sentTo} </span><span className="auth-address">{sentTo}</span></p>
        <p>{copy.sentHelp}</p>
      </div>
    </div>
    <form onSubmit={verify} className="form-stack">
      <Field label={copy.codeLabel} help={copy.spamHint}>
        <input name="token" inputMode="numeric" autoComplete="one-time-code" required autoFocus
          pattern="[0-9]{6,10}" minLength={6} maxLength={10} className="auth-code"
          value={code} onChange={event => setCode(event.target.value.replace(/\D/g,""))}/>
      </Field>
      {error ? <Failure error={error}/> : null}
      <Button type="submit" size="large" block disabled={busy || code.length < 6}>{busy ? copy.busy : copy.verify}</Button>
    </form>
    <div className="auth-secondary">
      <Button variant="ghost" onClick={resend} disabled={busy || cooldown > 0}>
        {cooldown > 0 ? copy.resendWait(cooldown) : copy.resend}
      </Button>
      <Button variant="ghost" onClick={changeEmail} disabled={busy}>{copy.changeEmail}</Button>
    </div>
    <p className="inline-notice" aria-live="polite">{resent ? copy.resent : ""}</p>
  </div>
}
