"use client"

import Image from "next/image"
import Link from "next/link"
import { Lock, Mail, Plus } from "lucide-react"
import { useEffect, useState } from "react"
import type { Letter, LetterPage, Memory, MemoryCursor, Pet } from "@/lib/contracts"
import { api, formatDay, useData } from "./client"
import { Empty, Failure, Loading, PetFilter } from "./ui"

type Tab = "album" | "timeline" | "letters"
const tabLabels: Record<Tab, string> = { album: "앨범", timeline: "타임라인", letters: "편지" }

/** Accumulates cursor pages; the list resets whenever the query changes. */
function usePaged<T, C>(base: string | null, cursorParams: (cursor: C) => Record<string, string>) {
  const [state,setState] = useState<{ base: string | null; items: T[]; next: C | null; error?: unknown; loading: boolean }>(
    { base, items: [], next: null, loading: true })
  const [revision,setRevision] = useState(0)
  useEffect(() => {
    if (!base) return
    const controller = new AbortController()
    api<{ items: T[]; nextCursor: C | null }>(base,"GET",undefined,controller.signal).then(
      page => setState({ base, items: page.items, next: page.nextCursor, loading: false }),
      error => { if (!controller.signal.aborted) setState({ base, items: [], next: null, error, loading: false }) })
    return () => controller.abort()
  },[base,revision])
  async function more() {
    if (!state.next || !base) return
    setState(current => ({ ...current, loading: true }))
    try {
      const page = await api<{ items: T[]; nextCursor: C | null }>(base + "&" + new URLSearchParams(cursorParams(state.next)))
      setState(current => ({ ...current, items: [...current.items, ...page.items], next: page.nextCursor, loading: false }))
    } catch (error) { setState(current => ({ ...current, error, loading: false })) }
  }
  const current = state.base === base ? state : { base, items: [], next: null, loading: true, error: undefined }
  return { ...current, more, retry: () => setRevision(value => value + 1) }
}

export function Memories({ initialTab, initialPetId }: { initialTab: Tab; initialPetId: string }) {
  const [tab,setTab] = useState<Tab>(initialTab)
  const [petId,setPetId] = useState(initialPetId)
  const [year,setYear] = useState("")
  const pets = useData<Pet[]>("/pets")
  const years = useData<(number | null)[]>("/memories/years" + (petId ? "?petId=" + petId : ""))
  const petQuery = petId ? "&petId=" + petId : ""
  const memories = usePaged<Memory, MemoryCursor>(tab === "letters" ? null : "/memories?view=" + tab + petQuery + (year ? "&year=" + year : ""),
    cursor => ({ cursorId: cursor.cursorId, cursorNull: String(cursor.cursorNull), ...(cursor.cursorDate ? { cursorDate: cursor.cursorDate } : {}) }))
  const letters = usePaged<Letter, NonNullable<LetterPage["nextCursor"]>>(tab === "letters" ? "/letters?" + petQuery.slice(1) : null,
    cursor => cursor)
  const newQuery = petId ? "?petId=" + petId : ""

  return <div className="history-page">
    <div className="page-heading"><div><h1>추억</h1>
      <p className="privacy-line"><Lock size={14} aria-hidden="true"/> 모든 기록은 비공개이며 내 계정에서만 보여요.</p></div>
      {tab === "letters" ? <Link className="button" href={"/letters/new" + newQuery}><Mail size={17}/> 편지 쓰기</Link> :
        <Link className="button" href={"/memories/new" + newQuery}><Plus size={17}/> 추억 추가</Link>}
    </div>
    <div className="tabs" role="tablist" aria-label="추억 보기 방식">
      {(Object.keys(tabLabels) as Tab[]).map(value => <button key={value} type="button" role="tab" aria-selected={tab === value}
        className="tab" onClick={() => setTab(value)}>{tabLabels[value]}</button>)}
    </div>
    <div className="history-filters">
      {pets.data && <PetFilter pets={pets.data} value={petId} onChange={value => { setPetId(value); setYear("") }}/>}
      {tab !== "letters" && <label>연도<select aria-label="연도 선택" value={year} onChange={event => setYear(event.target.value)}>
        <option value="">전체 연도</option>
        {years.data?.map(value => value === null ? <option key="undated" value="undated">날짜 미상</option> :
          <option key={value} value={String(value)}>{value}년</option>)}
      </select></label>}
    </div>
    <div role="tabpanel" aria-label={tabLabels[tab]}>
      {tab === "letters" ? <LetterList {...letters} newQuery={newQuery}/> :
        memories.error ? <Failure error={memories.error} retry={memories.retry}/> :
        memories.loading && !memories.items.length ? <Loading/> :
        !memories.items.length ? <Empty title={year || petId ? "조건에 맞는 추억이 없어요" : "아직 남긴 추억이 없어요"}>
          <Link className="text-button" href={"/memories/new" + newQuery}>추억 남기기</Link></Empty> :
        tab === "album" ? <Album items={memories.items}/> : <Timeline items={memories.items}/>}
      {tab !== "letters" && memories.next && <div className="pagination">
        <button type="button" className="button button-small button-quiet" disabled={memories.loading} onClick={memories.more}>더 보기</button></div>}
    </div>
  </div>
}

function Album({ items }: { items: Memory[] }) {
  return <div className="memory-grid">{items.map(item => <Link key={item.id} href={"/memories/" + item.id} className="memory-card">
    <div className="memory-thumb">{item.media[0] ? <Image src={item.media[0].thumbUrl} fill unoptimized sizes="(max-width: 600px) 50vw, 260px"
      alt={item.title + " 사진"}/> : <p className="memory-excerpt">{item.body.slice(0,80)}</p>}
      {item.media.length > 1 && <span className="count-chip">{item.media.length}장</span>}</div>
    <div className="memory-card-body"><h3>{item.title}</h3><p>{item.petName} · {formatDay(item.eventDate)}</p></div>
  </Link>)}</div>
}

function Timeline({ items }: { items: Memory[] }) {
  const dated = items.filter(item => item.eventDate)
  const undated = items.filter(item => !item.eventDate)
  const row = (item: Memory) => <li key={item.id}><Link href={"/memories/" + item.id} className="timeline-item">
    <time dateTime={item.eventDate || undefined}>{item.eventDate ? formatDay(item.eventDate) : "날짜 미상"}</time>
    <div><h3>{item.title}</h3><p>{item.petName}{item.media.length ? " · 사진 " + item.media.length + "장" : ""}</p>
      {item.body && <p className="timeline-body">{item.body.slice(0,120)}</p>}</div>
    {item.media[0] && <span className="timeline-thumb"><Image src={item.media[0].thumbUrl} fill unoptimized sizes="72px" alt=""/></span>}
  </Link></li>
  return <>
    {dated.length > 0 && <ol className="timeline">{dated.map(row)}</ol>}
    {undated.length > 0 && <section className="dashboard-section"><h2 className="timeline-section">날짜 미상</h2><ol className="timeline">{undated.map(row)}</ol></section>}
  </>
}

function LetterList({ items, error, loading, next, more, retry, newQuery }: {
  items: Letter[]; error?: unknown; loading: boolean; next: unknown; more: () => void; retry: () => void; newQuery: string;
}) {
  if (error) return <Failure error={error} retry={retry}/>
  if (loading && !items.length) return <Loading/>
  if (!items.length) return <Empty title="아직 쓴 편지가 없어요"><p>편지는 나만 볼 수 있고, AI가 답장하지 않아요.</p>
    <Link className="text-button" href={"/letters/new" + newQuery}>편지 쓰기</Link></Empty>
  return <>
    <ul className="letter-list">{items.map(item => <li key={item.id}><Link href={"/letters/" + item.id} className="letter-item">
      <Mail size={19} aria-hidden="true"/><div><h3>{item.title}</h3><p>{item.petName}에게 · {formatDay(item.writtenOn)}</p></div>
    </Link></li>)}</ul>
    {Boolean(next) && <div className="pagination"><button type="button" className="button button-small button-quiet" disabled={loading} onClick={more}>더 보기</button></div>}
  </>
}
