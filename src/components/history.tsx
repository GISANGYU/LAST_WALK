"use client"

import Link from "next/link"
import { ArrowLeft, ArrowRight } from "lucide-react"
import { useState } from "react"
import { statuses,statusLabel,type HistoryPage,type Pet,type Style } from "@/lib/contracts"
import { GenerationCard } from "./dashboard"
import { useData } from "./client"
import { Empty, Failure, Loading, PetFilter } from "./ui"

type Cursor = NonNullable<HistoryPage["nextCursor"]>

export function History({ initialPetId = "" }: { initialPetId?: string }) {
  const [status,setStatus] = useState("")
  const [petId,setPetId] = useState(initialPetId)
  const pets = useData<Pet[]>("/pets")
  const [styleId,setStyle] = useState("")
  const [pages,setPages] = useState<Cursor[]>([])
  const styles = useData<Style[]>("/styles?history=true")
  const params = new URLSearchParams()
  if (status) params.set("status",status)
  if (styleId) params.set("styleId",styleId)
  if (petId) params.set("petId",petId)
  const cursor = pages.at(-1)
  if (cursor) {
    params.set("cursor",cursor.cursor)
    params.set("beforeId",cursor.beforeId)
  }
  const list = useData<HistoryPage>("/generations?" + params.toString())
  return <div className="history-page">
    <div className="page-heading"><div><h1>보관함</h1><p>만든 캐릭터와 진행 상태를 확인하고 대표 캐릭터를 고를 수 있어요. 실패한 요청은 결과로 표시하지 않아요.</p></div></div>
    <div className="history-filters">
      {pets.data && <PetFilter pets={pets.data} value={petId} onChange={value => { setPetId(value); setPages([]) }}/>}
      <label>상태<select aria-label="상태 필터" value={status} onChange={event => { setStatus(event.target.value); setPages([]) }}>
        <option value="">전체 상태</option>
        {statuses.map(value => <option key={value} value={value}>{statusLabel[value]}</option>)}
      </select></label>
      <label>그림체<select aria-label="그림체 필터" value={styleId} onChange={event => { setStyle(event.target.value); setPages([]) }}>
        <option value="">전체 그림체</option>
        {styles.data?.map(item => <option key={item.id} value={item.id}>{item.name}{item.version > 1 ? " v" + item.version : ""}</option>)}
      </select></label>
    </div>
    {styles.error && !list.error ? <Failure error={styles.error} retry={styles.refresh}/> : null}
    {list.error ? <Failure error={list.error} retry={list.refresh}/> : !list.data ? <Loading/> :
      list.data.items.length ? <div className="generation-grid">{list.data.items.map(item => <GenerationCard item={item} key={item.id}/>)}</div> :
        <Empty title={status || styleId || petId ? "선택한 조건에 맞는 결과가 없어요" : "아직 생성 이력이 없어요"}>
          {!status && !styleId && !petId && !pages.length && <Link className="text-button" href="/studio">AI 스튜디오로 가기 <ArrowRight size={17}/></Link>}
        </Empty>}
    {(pages.length > 0 || list.data?.nextCursor) && <nav className="pagination" aria-label="이력 페이지">
      <button type="button" className="button button-small button-quiet" disabled={!pages.length} onClick={() => setPages(pages.slice(0,-1))}><ArrowLeft size={16}/> 이전</button>
      <span aria-live="polite">{pages.length + 1} 페이지</span>
      <button type="button" className="button button-small button-quiet" disabled={!list.data?.nextCursor}
        onClick={() => { if (list.data?.nextCursor) setPages([...pages,list.data.nextCursor]) }}>다음 <ArrowRight size={16}/></button>
    </nav>}
  </div>
}
