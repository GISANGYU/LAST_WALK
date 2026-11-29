"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, Mail, PawPrint } from "lucide-react"
import { useState } from "react"
import { api, useData } from "./client"
import { Failure, Loading } from "./ui"

export function Login({ invalidLink }: { invalidLink: boolean }) {
  const router = useRouter()
  const mode = useData<{ demo:boolean; provider:string }>("/auth/mode")
  const [email,setEmail] = useState("")
  const [sent,setSent] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    setBusy(true)
    try {
      const result = await api<{ sent:boolean }>("/auth/login","POST",{ email })
      if (result.sent) setSent(true)
      else router.replace("/")
    } catch (error) {
      setError(error)
    } finally { setBusy(false) }
  }
  return <div className="narrow-page"><Link href="/" className="back-link"><ArrowLeft size={17}/> 스튜디오</Link>
    <section className="panel login-panel">
      <span className="icon-box"><PawPrint size={24} aria-hidden="true"/></span>
      <h1>스튜디오 로그인</h1>
      <p>반려동물 사진과 생성 결과는 내 계정에서 관리할 수 있어요.</p>
      {invalidLink && <Failure error={new Error("로그인 링크가 만료되었거나 이미 사용됐어요.")}/>}
      {mode.error ? <Failure error={mode.error} retry={mode.refresh}/> : !mode.data ? <Loading/> : sent ?
        <div className="notice" role="status"><Mail size={20}/> {email}로 보낸 로그인 링크를 열어 주세요.</div> :
        <form onSubmit={submit} className="form-stack">
          {mode.data.demo ? <p className="notice">로컬 체험에서는 이메일을 입력할 필요가 없고 사진이 외부로 전송되지 않아요.</p> :
            <label>이메일<input type="email" name="email" autoComplete="email" required maxLength={254}
              placeholder="name@example.com" value={email} onChange={event => setEmail(event.target.value)}/></label>}
          {error ? <Failure error={error}/> : null}
          <button className="button" disabled={busy}>{busy ? "처리 중…" : mode.data.demo ? "로컬 체험 시작" : "로그인 링크 받기"} <ArrowRight size={18}/></button>
        </form>}
    </section>
  </div>
}
