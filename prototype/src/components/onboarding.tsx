"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight } from "lucide-react"
import { useState } from "react"
import { illustrations } from "@/lib/assets"
import { onboarding as copy } from "@/copy/public"
import { AssetImage } from "./asset-image"
import { api } from "./client"
import { Button, Failure } from "./ui"

const art = {
  record: illustrations.onboarding1,
  character: illustrations.onboarding2,
  private: illustrations.onboarding3,
} as const

/** 시작 안내(S02): 기록 / 캐릭터 / 비공개 3단계. 마지막 단계에서 등록 또는 둘러보기. */
export function Onboarding() {
  const router = useRouter()
  const [step,setStep] = useState(0)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const total = copy.steps.length
  const last = step === total - 1
  const current = copy.steps[step]

  async function finish(next: string) {
    setBusy(true)
    setError(undefined)
    try {
      await api("/me","PATCH",{ onboarded:true })
      router.replace(next)
    } catch (finishError) {
      setError(finishError)
      setBusy(false)
    }
  }
  const go = (index: number) => setStep(Math.max(0, Math.min(total - 1, index)))
  function onKeyDown(event: React.KeyboardEvent) {
    if (event.target instanceof HTMLInputElement) return
    if (event.key === "ArrowRight") { event.preventDefault(); go(step + 1) }
    if (event.key === "ArrowLeft") { event.preventDefault(); go(step - 1) }
  }

  return <div className="narrow-page ob">
    <h1 className="ob-title">{copy.title}</h1>
    <section className="ob-card" aria-roledescription="carousel" aria-label={copy.stepsLabel} onKeyDown={onKeyDown}>
      <div className="ob-slide" aria-live="polite">
        <AssetImage asset={art[current.key]} sizes="(max-width: 520px) 80vw, 360px" className="ob-art"/>
        <p className="ob-progress">{copy.progress(step + 1, total)}</p>
        <h2 className="serif">{current.title}</h2>
        <p className="ob-lines">{current.lines.map(line => <span key={line}>{line}</span>)}</p>
      </div>

      <div className="ob-dots" role="group" aria-label={copy.stepsLabel}>
        {copy.steps.map((item, index) => <button key={item.key} type="button" className="ob-dot"
          aria-label={copy.goTo(index + 1)} aria-current={index === step ? "step" : undefined} onClick={() => go(index)}>
          <span aria-hidden="true"/>
        </button>)}
      </div>

      {error ? <Failure error={error}/> : null}

      <div className="ob-actions">
        {last ? <>
          <Button size="large" block disabled={busy} onClick={() => finish("/pets/new")}>{copy.register} <ArrowRight aria-hidden="true"/></Button>
          <div className="ob-nav">
            <Button variant="ghost" disabled={busy} onClick={() => go(step - 1)}><ArrowLeft aria-hidden="true"/>{copy.prev}</Button>
            <button type="button" className="text-button" disabled={busy} onClick={() => finish("/")}>{copy.browse}</button>
          </div>
        </> : <>
          <Button size="large" block onClick={() => go(step + 1)}>{copy.next} <ArrowRight aria-hidden="true"/></Button>
          <div className="ob-nav">
            {step > 0 ? <Button variant="ghost" onClick={() => go(step - 1)}><ArrowLeft aria-hidden="true"/>{copy.prev}</Button> : <span/>}
            <button type="button" className="text-button ob-skip" disabled={busy} onClick={() => finish("/")}>{copy.skip}</button>
          </div>
        </>}
      </div>
    </section>
    <p className="ob-replay">{copy.replayBefore}<Link href="/mypage">{copy.replayLink}</Link>{copy.replayAfter}</p>
  </div>
}
