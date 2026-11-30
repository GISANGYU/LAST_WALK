"use client"

import Link from "next/link"
import { ArrowRight, Check, Download, FileText, ShieldCheck, Trash2, X } from "lucide-react"
import { useState } from "react"
import { policyVersion, type ConsentRecord, type ExportJob } from "@/lib/contracts"
import { accountCopy } from "@/copy/account"
import { api, useData } from "./client"
import { Button, Card, Failure, Loading, Sheet } from "./ui"
import { BackLink, DeletionReceiptGate, longDate } from "./account-common"

const copy = accountCopy.privacy

/** /settings/privacy — 동의 상태 요약과 철회, 내 기록 관리 링크 */
export function Privacy() {
  return <DeletionReceiptGate>{() => <div className="form-page account-page">
    <BackLink href="/mypage">{copy.back}</BackLink>
    <div className="page-heading"><div><h1>{copy.title}</h1><p>{copy.lead}</p></div></div>
    <Consent/>
    <section className="section account-section" aria-labelledby="privacy-more">
      <h2 id="privacy-more" className="account-section-title">{copy.moreTitle}</h2>
      <ul className="link-list account-list">
        <li><Link href="/settings/export"><Download aria-hidden="true"/>
          <span className="account-list-text"><span>{copy.exportLink}</span><small>{copy.exportHelp}</small></span><ArrowRight aria-hidden="true"/></Link></li>
        <li><Link href="/settings/delete-account"><Trash2 aria-hidden="true"/>
          <span className="account-list-text"><span>{copy.deleteLink}</span><small>{copy.deleteHelp}</small></span><ArrowRight aria-hidden="true"/></Link></li>
        <li><Link href="/privacy-policy"><FileText aria-hidden="true"/><span className="account-list-text"><strong>{copy.policyLink}</strong></span><ArrowRight aria-hidden="true"/></Link></li>
      </ul>
    </section>
  </div>}</DeletionReceiptGate>
}

function Consent() {
  const consents = useData<ConsentRecord[]>("/consents")
  const [confirming,setConfirming] = useState(false)
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState("")
  const [error,setError] = useState<unknown>()
  const current = consents.data?.find(item => item.policyVersion === policyVersion)
  const active = Boolean(current && !current.withdrawnAt)
  async function withdraw() {
    setBusy(true)
    setError(undefined)
    try {
      await api("/consents/ai","DELETE")
      setConfirming(false)
      setNotice(copy.withdrawDone)
      consents.refresh()
    } catch (withdrawError) { setError(withdrawError) }
    finally { setBusy(false) }
  }
  const state = !current ? "none" : active ? "agreed" : "withdrawn"
  return <Card as="section" className="form-stack consent-card" aria-labelledby="consent-title">
    <div className="consent-head">
      <span className="icon-box" aria-hidden="true"><ShieldCheck/></span>
      <div>
        <h2 id="consent-title">{copy.consentTitle}</h2>
        {consents.error ? null : !consents.data ? <Loading/> : <p className={"consent-state" + (state === "agreed" ? " consent-state-agreed" : "")} role="status">
          {state === "agreed" ? copy.agreed(longDate(current!.acceptedAt)) :
            state === "withdrawn" ? copy.withdrawn(longDate(current!.withdrawnAt!)) : copy.none}
        </p>}
      </div>
    </div>
    {consents.error ? <Failure error={consents.error} retry={consents.refresh}/> : null}
    {consents.data && <p className="field-help">{state === "agreed" ? copy.agreedHelp : state === "withdrawn" ? copy.withdrawnHelp : copy.noneHelp}</p>}
    <div className="consent-lists">
      <div><h3>{copy.sentTitle}</h3><ul className="check-list">{copy.sent.map(item =>
        <li key={item}><Check aria-hidden="true"/>{item}</li>)}</ul></div>
      <div><h3>{copy.notSentTitle}</h3><ul className="check-list check-list-no">{copy.notSent.map(item =>
        <li key={item}><X aria-hidden="true"/>{item}</li>)}</ul></div>
    </div>
    <p className="field-help">{copy.provider}</p>
    <p className="inline-notice" role="status">{notice}</p>
    {active && <div className="button-row"><Button variant="secondary" onClick={() => { setError(undefined); setConfirming(true) }}>{copy.withdraw}</Button></div>}
    <Sheet open={confirming} onClose={() => { if (!busy) setConfirming(false) }} title={copy.withdrawTitle}
      footer={<div className="button-row sheet-actions">
        <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>{accountCopy.my.cancel}</Button>
        <Button variant="secondary" onClick={withdraw} disabled={busy}>{busy ? copy.withdrawing : copy.withdrawConfirm}</Button>
      </div>}>
      <ul className="bullet-list">{copy.withdrawBody.map(line => <li key={line}>{line}</li>)}</ul>
      {error ? <Failure error={error}/> : null}
    </Sheet>
  </Card>
}

/* ── /settings/export ─────────────────────────────────────── */

const exportCopy = accountCopy.export

export function ExportRecords() {
  const list = useData<ExportJob[]>("/privacy/exports")
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState("")
  const [error,setError] = useState<unknown>()
  async function create() {
    setBusy(true)
    setError(undefined)
    setNotice("")
    try {
      await api("/privacy/export","POST")
      setNotice(exportCopy.created)
      list.refresh()
    } catch (createError) { setError(createError) }
    finally { setBusy(false) }
  }
  async function download(id: string) {
    setError(undefined)
    try {
      const job = await api<{ manifestUrl: string | null }>("/privacy/exports/" + id)
      if (job.manifestUrl) window.location.assign(job.manifestUrl)
    } catch (downloadError) { setError(downloadError) }
  }
  return <DeletionReceiptGate>{() => <div className="form-page account-page">
    <BackLink href="/settings/privacy">{exportCopy.back}</BackLink>
    <div className="page-heading"><div><h1>{exportCopy.title}</h1><p>{exportCopy.lead}</p></div></div>
    <Card as="section" className="form-stack" aria-labelledby="export-includes">
      <h2 id="export-includes" className="account-section-title">{exportCopy.includesTitle}</h2>
      <p>{exportCopy.includes}</p>
      <ul className="bullet-list field-help">{exportCopy.notes.map(note => <li key={note}>{note}</li>)}</ul>
      {error ? <Failure error={error}/> : null}
      <div className="button-row">
        <Button onClick={create} disabled={busy}><Download aria-hidden="true"/>{busy ? exportCopy.creating : exportCopy.create}</Button>
        <span className="inline-notice" role="status">{notice}</span>
      </div>
    </Card>
    <section className="section account-section" aria-labelledby="export-list">
      <h2 id="export-list" className="account-section-title">{exportCopy.listTitle}</h2>
      {list.error ? <Failure error={list.error} retry={list.refresh}/> : !list.data ? <Loading/> : list.data.length ?
        <ul className="link-list export-list">{list.data.map(job => {
          const expired = new Date(job.expiresAt).getTime() <= Date.now()
          const ready = job.status === "succeeded" && !expired
          const state = ready ? exportCopy.ready : job.status === "succeeded" || job.status === "expired" ? exportCopy.expired :
            job.status === "failed" ? exportCopy.failed : exportCopy.pending
          const created = longDate(job.createdAt)
          return <li key={job.id}>
            <span className="account-list-text"><span>{created}</span>
              <small>{state}{ready ? " · " + exportCopy.expires(longDate(job.expiresAt) + " " + time(job.expiresAt)) : ""}</small></span>
            {ready && <Button variant="secondary" onClick={() => download(job.id)} aria-label={exportCopy.downloadLabel(created)}>
              <Download aria-hidden="true"/>{exportCopy.download}</Button>}
          </li>
        })}</ul> : <p className="field-help">{exportCopy.empty}</p>}
    </section>
  </div>}</DeletionReceiptGate>
}

const time = (value: string) => new Intl.DateTimeFormat("ko-KR",{ timeStyle:"short",timeZone:"Asia/Seoul" }).format(new Date(value))
