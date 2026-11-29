"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Download, RotateCcw, Star, Trash2 } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import type { Feedback, Generation } from "@/lib/contracts"
import { api, formatDate, useData } from "./client"
import { Failure, Loading, StatusChip } from "./ui"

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

  async function remove() {
    if (item.status !== "deleting" && !window.confirm("이 생성 결과와 평가를 삭제할까요?")) return
    setError(undefined)
    setBusy(true)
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
  return <div className="result-page">
    <Link href="/history" className="back-link"><ArrowLeft size={17}/> 보관함</Link>
    <div className="page-heading"><div><h1>{item.petName} 캐릭터</h1>
      <p>{item.styleName} · {formatDate(item.createdAt)}</p></div>
      <div aria-live="polite"><StatusChip status={item.status}/></div>
    </div>
    {isActive && <Loading label={item.status === "queued" ? "생성을 준비하고 있어요" : "사진의 특징을 바탕으로 그림을 만들고 있어요"}/>}
    {item.status === "unknown" && <div className="notice" role="status">처리 결과를 확인 중이에요. 같은 요청을 자동으로 다시 보내지 않으며, 운영자 확인이 끝날 때까지 새 생성 요청을 받을 수 없어요.</div>}
    {item.isRepresentative && <div className="notice" role="status"><Star size={18} aria-hidden="true"/> 홈과 프로필에 보이는 대표 캐릭터예요.</div>}
    {item.status === "failed" && <div className="notice" role="status">{item.errorCode === "CONSENT_WITHDRAWN" ?
      "사진 처리 동의가 철회되어 생성하지 않았어요." : item.errorCode === "ACCOUNT_DELETED" ? "계정 삭제 요청으로 생성하지 않았어요." :
      "생성을 완료하지 못했어요. 설정을 확인한 후 새 요청으로 다시 시도할 수 있어요."}</div>}
    {item.status === "deleting" && <div className="notice" role="status">결과 파일과 이력을 정리하고 있어요.</div>}
    {pollError ? <Failure error={pollError}/> : null}
    {error ? <Failure error={error}/> : null}
    {item.status === "queued" && Boolean(error) && <button type="button" className="button button-soft" onClick={run}>생성 시작 다시 시도</button>}
    {(photo?.url || item.outputUrl) && <div className="comparison">
      <figure className="compare-card">
        <figcaption>원본 사진</figcaption>
        <div className="compare-image">{photo?.url && <Image src={photo.url} alt={item.petName + " 원본 사진 " + (selected+1)}
          fill sizes="(max-width: 660px) 100vw, 520px" loading="eager" unoptimized/>}</div>
        {item.photos.length > 1 && <div className="photo-switcher" aria-label="원본 사진 선택">
          {item.photos.map((entry,index) => <button key={entry.id} type="button" className="button button-small button-quiet"
            aria-pressed={index === selected} onClick={() => setSelected(index)}>사진 {index+1}</button>)}
        </div>}
      </figure>
      <figure className="compare-card">
        <figcaption>캐릭터 결과 {item.provider === "mock" && item.outputUrl && <span className="inline-mock">MOCK</span>}</figcaption>
        <div className="compare-image">{item.outputUrl ? <Image src={item.outputUrl} alt={item.petName + " 캐릭터 일러스트"}
          fill sizes="(max-width: 660px) 100vw, 520px" unoptimized/> : <span>{isActive ? "완료되면 여기에 나타나요." : "표시할 결과가 없어요."}</span>}</div>
      </figure>
    </div>}
    {item.provider === "mock" && item.outputUrl && <p className="field-help">MOCK은 등록한 사진으로 만든 로컬 테스트 이미지예요.</p>}
    <div className="button-row result-actions">
      {item.status === "succeeded" && <a className="button" href={"/api" + path + "/download"}><Download size={18}/> PNG 다운로드</a>}
      {item.status === "succeeded" && <button type="button" className="button button-soft" disabled={busy} aria-pressed={item.isRepresentative}
        onClick={toggleRepresentative}><Star size={17}/> {item.isRepresentative ? "대표 캐릭터 해제" : "대표 캐릭터로 지정"}</button>}
      {(item.status === "succeeded" || item.status === "failed") && <Link className="button button-quiet"
        href={"/create/" + item.petId + "?parent=" + item.id}><RotateCcw size={17}/> 다시 만들기</Link>}
      {!["running","unknown"].includes(item.status) && <button type="button" disabled={busy} className="button button-quiet button-danger"
        onClick={remove}><Trash2 size={17}/> {item.status === "deleting" ? "삭제 다시 시도" : "결과 삭제"}</button>}
    </div>
    {item.status === "succeeded" && <Score path={path} existing={item.feedback}/>}
  </div>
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
    setError(undefined)
    setSaved(false)
    setBusy(true)
    try {
      await api(path + "/feedback","POST",{ similarity,styleScore,note })
      setSaved(true)
    } catch (error) { setError(error) }
    finally { setBusy(false) }
  }
  return <form className="panel form-stack score" onSubmit={submit}>
    <h2>결과 평가</h2>
    <div className="field-grid">
      <label>보호자 유사도<select required value={similarity || ""} onChange={event => setSimilarity(Number(event.target.value))}>
        <option value="">점수 선택</option>{[1,2,3,4,5].map(n => <option key={n} value={n}>{n}점</option>)}</select></label>
      <label>그림체 만족도<select required value={styleScore || ""} onChange={event => setStyleScore(Number(event.target.value))}>
        <option value="">점수 선택</option>{[1,2,3,4,5].map(n => <option key={n} value={n}>{n}점</option>)}</select></label>
    </div>
    <label>메모 <span className="optional">선택</span><textarea maxLength={300} rows={2} value={note}
      onChange={event => setNote(event.target.value)}/></label>
    {error ? <Failure error={error}/> : null}
    <div className="button-row"><button className="button button-soft" disabled={busy}>평가 저장</button>
      <span className="inline-notice" role="status">{saved ? "평가를 저장했어요." : ""}</span></div>
  </form>
}
