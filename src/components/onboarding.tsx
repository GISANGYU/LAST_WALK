"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight, BookHeart, Lock, PawPrint, Sparkles } from "lucide-react"
import { useState } from "react"
import { api } from "./client"
import { Failure } from "./ui"

export function Onboarding() {
  const router = useRouter()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  async function finish(next: string) {
    setBusy(true)
    setError(undefined)
    try {
      await api("/me","PATCH",{ onboarded:true })
      router.replace(next)
    } catch (error) {
      setError(error)
      setBusy(false)
    }
  }
  return <div className="narrow-page onboarding">
    <section className="panel form-stack">
      <span className="icon-box"><PawPrint size={24} aria-hidden="true"/></span>
      <h1>LAST WALK에 오신 걸 환영해요</h1>
      <p className="field-help">반려동물과의 시간을 차분히 보관하는 개인 기록 공간이에요. 원할 때 원하는 만큼만 남기면 돼요.</p>
      <ul className="feature-list">
        <li><BookHeart size={20} aria-hidden="true"/><div><strong>추억 앨범과 타임라인</strong><span>사진과 글을 날짜별로 남겨요. 날짜를 몰라도 괜찮아요.</span></div></li>
        <li><Sparkles size={20} aria-hidden="true"/><div><strong>AI 캐릭터</strong><span>사진 속 외형을 참고한 2D 캐릭터 일러스트를 만들어요. 실제 반려동물과 똑같다고 보장하지는 않아요.</span></div></li>
        <li><Lock size={20} aria-hidden="true"/><div><strong>비공개 기본</strong><span>모든 기록은 내 계정에서만 보이고 공개 피드는 없어요.</span></div></li>
      </ul>
      {error ? <Failure error={error}/> : null}
      <div className="button-row">
        <button type="button" className="button" disabled={busy} onClick={() => finish("/pets/new")}>반려동물 등록하기 <ArrowRight size={18}/></button>
        <button type="button" className="button button-quiet" disabled={busy} onClick={() => finish("/")}>나중에 할게요</button>
      </div>
      <p className="field-help">안내는 <Link href="/mypage">마이</Link>에서 다시 볼 수 있어요.</p>
    </section>
  </div>
}
