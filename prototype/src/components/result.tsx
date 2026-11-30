"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Columns2, Download, Ellipsis, LoaderCircle, RotateCcw, Star, Trash2 } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import type { Feedback, Generation } from "@/lib/contracts"
import { ch, styleDisplayName } from "@/copy/character"
import { api, formatDate, useData } from "./client"
import { CharacterStatus, ScoreGroup } from "./character-ui"
import { Badge, Button, ButtonLink, buttonClass, Failure, Loading, Sheet } from "./ui"

const active = (item: Generation) => item.status === "queued" || item.status === "running"

export function Result({ id }: { id: string }) {
  const data = useData<Generation>("/generations/" + id)
  if (data.error) return <Failure error={data.error} retry={data.refresh}/>
  if (!data.data) return <Loading/>
  return <ResultView initial={data.data} key={data.data.id}/>
}

function ResultView({ initial }: { initial: Generation }) {
  const router = useRouter()
  const [item,setItem] = useState(initial)
  const [selected,setSelected] = useState(0)
  const [error,setError] = useState<unknown>()
  const [pollError,setPollError] = useState<unknown>()
  const [busy,setBusy] = useState(false)
  const [compare,setCompare] = useState(false)
  const [more,setMore] = useState(false)
  const [confirming,setConfirming] = useState(false)
  const started = useRef(false)
  const executing = useRef(false)
  const path = "/generations/" + item.id
  const isActive = active(item)
  const run = useCallback(async () => {
    if (executing.current) return
    executing.current = true
    setError(undefined)
    try {
      await api(path + "/run","POST")
    } catch (error) { setError(error) }
    finally {
      executing.current = false
      try { setItem(await api<Generation>(path)) } catch (error) { setPollError(error) }
    }
  },[path])

  useEffect(() => {
    if (started.current || initial.status !== "queued") return
    started.current = true
    void run()
  },[initial.status,run])

  useEffect(() => {
    if (!isActive) return
    const controller = new AbortController()
    let poll: ReturnType<typeof setTimeout>
    async function refresh() {
      try {
        const next = await api<Generation>(path,"GET",undefined,controller.signal)
        if (!controller.signal.aborted) {
          setItem(next)
          setPollError(undefined)
          if (active(next)) poll = setTimeout(refresh,2500)
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setPollError(error)
          poll = setTimeout(refresh,2500)
        }
      }
    }
    poll = setTimeout(refresh,2500)
    return () => { controller.abort(); clearTimeout(poll) }
  },[isActive,path])

  async function toggleRepresentative() {
    setError(undefined)
    setBusy(true)
    try {
      await api("/pets/" + item.petId + "/representative","PUT",{ generationId:item.isRepresentative ? null : item.id })
      setItem(await api<Generation>(path))
    } catch (error) { setError(error) }
    finally { setBusy(false) }
  }

  /** Deletion is confirmed inside the overflow sheet (or retried directly while already deleting). */
  async function remove() {
    setError(undefined)
    setBusy(true)
    setMore(false)
    try {
      await api(path,"DELETE")
      router.replace("/history")
    } catch (error) {
      setError(error)
      try { setItem(await api<Generation>(path)) } catch (refreshError) { setPollError(refreshError) }
      setBusy(false)
    }
  }

  const photo = item.photos[selected] || item.photos[0]
  const succeeded = item.status === "succeeded"
  const preview = item.provider === "mock" && Boolean(item.outputUrl)
  const canDelete = !["running","unknown"].includes(item.status)
  const canAgain = succeeded || item.status === "failed"
  const again = <ButtonLink variant={item.status === "failed" ? "primary" : "secondary"} href={"/create/" + item.petId + "?parent=" + item.id}>
    <RotateCcw aria-hidden="true"/> {ch.result.again}</ButtonLink>

  return <div className="ch-result">
    <Link href="/history" className="back-link"><ArrowLeft aria-hidden="true"/> {ch.result.back}</Link>
    <div className="ch-result-heading">
      <div><h1>{ch.result.title(item.petName)}</h1>
        <p>{styleDisplayName({ name:item.styleName })} · {formatDate(item.createdAt)}</p></div>
      <div aria-live="polite"><CharacterStatus status={item.status}/></div>
    </div>

    {isActive ? <Waiting item={item}/> : (item.outputUrl || photo?.url) ? <div className={"ch-stage" + (compare ? " is-comparing" : "")}>
      <figure className="ch-result-figure">
        {compare && <figcaption>{ch.result.resultCaption}</figcaption>}
        <div className="ch-result-image">
          {item.outputUrl ? <Image src={item.outputUrl} alt={ch.result.alt(item.petName)} fill priority
            sizes="(max-width: 730px) 100vw, 560px" unoptimized/> : <span>{ch.result.empty}</span>}
          {item.isRepresentative && <Badge tone="accent" className="ch-result-rep"><Star aria-hidden="true"/> {ch.result.representative}</Badge>}
          {preview && <Badge tone="overlay" className="ch-result-preview">{ch.result.preview}</Badge>}
        </div>
      </figure>
      {compare && photo?.url && <figure className="ch-result-figure">
        <figcaption>{ch.result.originalCaption}</figcaption>
        <div className="ch-result-image"><Image src={photo.url} alt={ch.result.originalAlt(item.petName,selected + 1)}
          fill sizes="(max-width: 730px) 50vw, 560px" unoptimized/></div>
        {item.photos.length > 1 && <div className="ch-photo-switch" role="group" aria-label={ch.result.photoSwitch}>
          {item.photos.map((entry,index) => <button key={entry.id} type="button" className="chip" aria-pressed={index === selected}
            onClick={() => setSelected(index)}>{ch.result.photoN(index + 1)}</button>)}
        </div>}
      </figure>}
    </div> : null}

    {!isActive && photo?.url && item.outputUrl && <div className="ch-compare-row">
      {!compare && <span className="ch-compare-thumb"><Image src={photo.url} fill unoptimized sizes="48px" alt=""/></span>}
      <Button variant="ghost" size="small" aria-pressed={compare} onClick={() => setCompare(!compare)}>
        <Columns2 aria-hidden="true"/> {compare ? ch.result.compareClose : ch.result.compare}</Button>
    </div>}

    <div className="ch-notices">
      {item.status === "unknown" && <div className="notice notice-warning" role="status">{ch.result.unknown}</div>}
      {item.isRepresentative && <div className="notice" role="status"><Star aria-hidden="true"/> {ch.result.representativeNotice}</div>}
      {item.status === "failed" && <div className="notice notice-warning" role="status">{item.errorCode === "CONSENT_WITHDRAWN" ?
        ch.result.failedConsent : item.errorCode === "ACCOUNT_DELETED" ? ch.result.failedAccount : ch.result.failed}</div>}
      {item.status === "deleting" && <div className="notice" role="status">{ch.result.deleting}</div>}
      {pollError ? <Failure error={pollError}/> : null}
      {error ? <Failure error={error}/> : null}
      {item.status === "queued" && Boolean(error) && <Button variant="tonal" onClick={run}>{ch.waiting.retry}</Button>}
    </div>

    {(succeeded || canAgain || canDelete) && <div className="ch-actions">
      {succeeded && (item.isRepresentative ?
        <Button variant="secondary" disabled={busy} aria-pressed={true} onClick={toggleRepresentative}><Star aria-hidden="true"/> {ch.result.unsetRepresentative}</Button> :
        <Button disabled={busy} onClick={toggleRepresentative} className="ch-action-main"><Star aria-hidden="true"/> {ch.result.makeRepresentative}</Button>)}
      <div className="ch-actions-row">
        {succeeded && <a className={buttonClass({ variant:"secondary" })} href={"/api" + path + "/download"} download aria-label={ch.result.saveLabel}>
          <Download aria-hidden="true"/> {ch.result.save}</a>}
        {canAgain && again}
        {canDelete && <button type="button" className="icon-button ch-more" aria-label={ch.result.more} aria-haspopup="dialog" disabled={busy}
          onClick={() => { setConfirming(item.status === "deleting"); setMore(true) }}><Ellipsis aria-hidden="true"/></button>}
      </div>
    </div>}
    {preview && <p className="field-help ch-preview-note">{ch.result.previewNote}</p>}

    {succeeded && <Score path={path} existing={item.feedback}/>}

    <Sheet open={more} onClose={() => { setMore(false); setConfirming(false) }} title={ch.result.moreTitle}>
      {confirming ? <div className="form-stack">
        {item.status !== "deleting" && <p>{ch.result.removeConfirm}</p>}
        <div className="button-row">
          <Button variant="danger-confirm" disabled={busy} onClick={remove}><Trash2 aria-hidden="true"/> {item.status === "deleting" ? ch.result.removeRetry : ch.result.removeYes}</Button>
          <Button variant="secondary" onClick={() => { setMore(false); setConfirming(false) }}>취소</Button>
        </div>
      </div> : <ul className="link-list">
        <li><button type="button" className="link-button ch-danger-link" onClick={() => setConfirming(true)}>
          <Trash2 aria-hidden="true"/> {ch.result.remove}</button></li>
      </ul>}
    </Sheet>
  </div>
}

function Waiting({ item }: { item: Generation }) {
  const current = item.status === "queued" ? 0 : 1
  return <section className="ch-waiting" aria-labelledby="waiting-heading">
    <span className="ch-waiting-icon" aria-hidden="true"><LoaderCircle className="spin"/></span>
    <h2 id="waiting-heading" role="status">{item.status === "queued" ? ch.waiting.queued : ch.waiting.running}</h2>
    <ol className="ch-stages" aria-label={ch.waiting.stagesLabel}>
      {ch.waiting.stages.map((name,index) => <li key={name} className={index < current ? "done" : index === current ? "current" : undefined}
        aria-current={index === current ? "step" : undefined}>{name}</li>)}
    </ol>
    <p>{ch.waiting.time}</p>
  </section>
}

function Score({ path,existing }: { path:string; existing:Feedback | null }) {
  const [similarity,setSimilarity] = useState(existing?.similarity || 0)
  const [styleScore,setStyleScore] = useState(existing?.styleScore || 0)
  const [note,setNote] = useState(existing?.note || "")
  const [saved,setSaved] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!similarity || !styleScore) return
    setError(undefined)
    setSaved(false)
    setBusy(true)
    try {
      await api(path + "/feedback","POST",{ similarity,styleScore,note })
      setSaved(true)
    } catch (error) { setError(error) }
    finally { setBusy(false) }
  }
  const ready = Boolean(similarity && styleScore)
  return <form className="ch-feedback" onSubmit={submit} aria-labelledby="feedback-heading">
    <h2 id="feedback-heading">{ch.feedback.heading}</h2>
    <p className="field-help">{ch.feedback.help}</p>
    <ScoreGroup legend={ch.feedback.similarity} labels={ch.feedback.similarityLabels} value={similarity} disabled={busy}
      onChange={value => { setSimilarity(value); setSaved(false) }}/>
    <ScoreGroup legend={ch.feedback.style} labels={ch.feedback.styleLabels} value={styleScore} disabled={busy}
      onChange={value => { setStyleScore(value); setSaved(false) }}/>
    <details className="ch-memo" open={Boolean(existing?.note) || undefined}>
      <summary>{ch.feedback.note} <span className="optional">선택</span></summary>
      <textarea aria-label={ch.feedback.note} maxLength={300} rows={2} value={note} onChange={event => { setNote(event.target.value); setSaved(false) }}/>
    </details>
    {error ? <Failure error={error}/> : null}
    <div className="button-row">
      <Button type="submit" variant="tonal" disabled={busy || !ready}>{ch.feedback.save}</Button>
      {!ready && <span className="disabled-reason">{ch.feedback.reason}</span>}
      <span className="inline-notice" role="status">{saved ? ch.feedback.saved : ""}</span>
    </div>
  </form>
}
