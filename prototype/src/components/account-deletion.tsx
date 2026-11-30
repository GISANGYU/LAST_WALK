"use client"

import Link from "next/link"
import { ArrowLeft, ArrowRight, Check, Minus } from "lucide-react"
import { useState } from "react"
import { deleteConfirmation } from "@/lib/contracts"
import { accountCopy } from "@/copy/account"
import { ApiError, api } from "./client"
import { Button, Card, Failure } from "./ui"
import { BackLink, DeletionReceiptGate } from "./account-common"

const copy = accountCopy.deletion

/** /settings/delete-account — 1 알아두기 → 2 본인 확인 코드 → 3 "계정 삭제" 입력 후 삭제 */
export function DeleteAccount() {
  return <DeletionReceiptGate>{start => <DeleteFlow onStarted={start}/>}</DeletionReceiptGate>
}

function DeleteFlow({ onStarted }: { onStarted: (receipt: string) => void }) {
  const [step,setStep] = useState<1 | 2 | 3>(1)
  const [requested,setRequested] = useState(false)
  const [demoCode,setDemoCode] = useState<string | null>(null)
  const [code,setCode] = useState("")
  const [confirmation,setConfirmation] = useState("")
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const codeValid = /^[0-9]{6,10}$/.test(code)

  async function requestCode() {
    setBusy(true)
    setError(undefined)
    try {
      const result = await api<{ sent: boolean; demoCode: string | null }>("/privacy/reauth","POST")
      setDemoCode(result.demoCode)
      setRequested(true)
    } catch (requestError) { setError(requestError) }
    finally { setBusy(false) }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (confirmation !== deleteConfirmation) return
    setBusy(true)
    setError(undefined)
    try {
      const result = await api<{ receipt: string }>("/privacy/delete-account","POST",{ confirmation, code })
      onStarted(result.receipt)
    } catch (deleteError) {
      setError(deleteError)
      setBusy(false)
    }
  }
  function go(next: 1 | 2 | 3) {
    setError(undefined)
    setStep(next)
    requestAnimationFrame(() => document.getElementById("delete-step-title")?.focus())
  }
  const codeProblem = error instanceof ApiError && error.status < 500 && error.code === "INVALID_CODE"

  return <div className="form-page account-page">
    <BackLink href="/settings/privacy">{copy.back}</BackLink>
    <div className="page-heading"><div><h1>{copy.title}</h1><p>{copy.lead}</p></div></div>
    <ol className="account-steps" aria-label={copy.stepOf(step,3)}>
      {copy.steps.map((label,index) => <li key={label} aria-current={step === index + 1 ? "step" : undefined}
        className={step > index + 1 ? "is-done" : undefined}>
        <span className="account-step-dot" aria-hidden="true">{step > index + 1 ? <Check/> : index + 1}</span>{label}</li>)}
    </ol>

    {step === 1 && <section className="form-stack" aria-labelledby="delete-step-title">
      <h2 id="delete-step-title" tabIndex={-1} className="sr-only">{copy.steps[0]}</h2>
      <div className="delete-lists">
        <Card as="section" aria-labelledby="removed-title">
          <h3 id="removed-title">{copy.removedTitle}</h3>
          <ul className="check-list check-list-danger">{copy.removed.map(item => <li key={item}><Minus aria-hidden="true"/>{item}</li>)}</ul>
        </Card>
        <Card as="section" tone="sunken" aria-labelledby="kept-title">
          <h3 id="kept-title">{copy.keptTitle}</h3>
          <ul className="bullet-list">{copy.kept.map(item => <li key={item}>{item}</li>)}</ul>
        </Card>
      </div>
      <p className="field-help">{copy.signOutNote}</p>
      <p className="field-help">{copy.exportFirst} <Link href="/settings/export">{copy.exportFirstLink}</Link></p>
      <div className="button-row step-actions"><Button variant="secondary" onClick={() => go(2)}>{copy.next} <ArrowRight aria-hidden="true"/></Button></div>
    </section>}

    {step === 2 && <Card as="section" className="form-stack" aria-labelledby="delete-step-title">
      <h2 id="delete-step-title" tabIndex={-1}>{copy.steps[1]}</h2>
      <p>{copy.codeLead}</p>
      {requested && <div className="notice" role="status">{demoCode ?
        <p>{copy.demoCode}: <strong className="demo-code">{demoCode}</strong><span className="block field-help">{copy.demoCodeNote}</span></p> :
        <p>{copy.mailSent}</p>}</div>}
      {requested && <label>{copy.codeLabel}<input inputMode="numeric" autoComplete="one-time-code" value={code}
        onChange={event => setCode(event.target.value.trim())} pattern="[0-9]{6,10}" aria-describedby="code-help" disabled={busy}/>
        <span id="code-help" className="field-help block">{copy.codeHelp}</span></label>}
      {error ? <Failure error={error}/> : null}
      <div className="button-row step-actions">
        <Button variant="ghost" onClick={() => go(1)} disabled={busy}><ArrowLeft aria-hidden="true"/>{copy.prev}</Button>
        <Button variant={requested ? "ghost" : "secondary"} onClick={requestCode} disabled={busy}>
          {busy ? copy.requesting : requested ? copy.resend : copy.requestCode}</Button>
        {requested && <Button variant="secondary" onClick={() => go(3)} disabled={!codeValid}>{copy.next} <ArrowRight aria-hidden="true"/></Button>}
      </div>
    </Card>}

    {step === 3 && <Card as="form" className="form-stack" onSubmit={submit} aria-labelledby="delete-step-title">
      <h2 id="delete-step-title" tabIndex={-1}>{copy.steps[2]}</h2>
      <p className="field-help">{copy.signOutNote}</p>
      <label>{copy.confirmLabel(deleteConfirmation)}<input value={confirmation} autoComplete="off"
        onChange={event => setConfirmation(event.target.value)} required disabled={busy} aria-describedby="confirm-help"/>
        <span id="confirm-help" className="field-help block">{confirmation === deleteConfirmation ? copy.confirmHelp : copy.confirmReason(deleteConfirmation)}</span></label>
      {error ? <Failure error={error}/> : null}
      {codeProblem && <Button variant="ghost" onClick={() => { setCode(""); go(2) }}>{copy.backToCode}</Button>}
      <div className="button-row step-actions">
        <Button variant="ghost" onClick={() => go(2)} disabled={busy}><ArrowLeft aria-hidden="true"/>{copy.prev}</Button>
        <Button type="submit" variant="danger-confirm" disabled={busy || confirmation !== deleteConfirmation}>
          {busy ? copy.submitting : copy.submit}</Button>
      </div>
    </Card>}
  </div>
}
