"use client"

import { ArrowLeft, ArrowRight, SlidersHorizontal, Sparkles } from "lucide-react"
import { useState } from "react"
import { statuses, type HistoryPage, type Pet, type Status, type Style } from "@/lib/contracts"
import { illustrations } from "@/lib/assets"
import { ch, characterStatusLabel, styleDisplayName } from "@/copy/character"
import { useData } from "./client"
import { artOf } from "./asset-image"
import { CharacterCard } from "./character-ui"
import { Button, ButtonLink, Chip, EmptyState, Failure, Loading, Sheet } from "./ui"

type Cursor = NonNullable<HistoryPage["nextCursor"]>

export function History({ initialPetId = "" }: { initialPetId?: string }) {
  const [status,setStatus] = useState<Status | "">("")
  const [petId,setPetId] = useState(initialPetId)
  const [styleId,setStyle] = useState("")
  const [pages,setPages] = useState<Cursor[]>([])
  const [sheet,setSheet] = useState(false)
  const pets = useData<Pet[]>("/pets")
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
  const listPath = "/generations?" + params.toString()
  const list = useData<HistoryPage>(listPath)
  // Which statuses exist (first page for this pet), so "in progress / failed" options only appear when relevant.
  const basePath = "/generations?" + (petId ? new URLSearchParams({ petId }).toString() : "")
  const base = useData<HistoryPage>(basePath === listPath ? null : basePath)
  const baseItems = (basePath === listPath ? list.data : base.data)?.items
  const present = new Set(baseItems?.map(item => item.status))
  const statusOptions = statuses.filter(value => value === "succeeded" || present.has(value) || value === status)

  const visiblePets = pets.data?.filter(pet => !pet.deleting) || []
  const activeCount = (status ? 1 : 0) + (styleId ? 1 : 0)
  const reset = () => { setStatus(""); setStyle(""); setPages([]) }
  const styleName = (id: string) => { const s = styles.data?.find(item => item.id === id); return s ? styleDisplayName(s) : "" }
  const summary = [status && characterStatusLabel[status],styleId && styleName(styleId)].filter(Boolean).join(" · ")

  return <div className="ch-history">
    <div className="page-heading"><div><h1>{ch.history.title}</h1><p>{ch.history.intro}</p></div></div>
    <div className="ch-toolbar">
      {visiblePets.length >= 2 && <div className="chip-scroll ch-pet-chips" role="group" aria-label={ch.history.petsLabel}>
        <Chip selected={!petId} onClick={() => { setPetId(""); setPages([]) }}>{ch.history.allPets}</Chip>
        {visiblePets.map(pet => <Chip key={pet.id} selected={petId === pet.id} onClick={() => { setPetId(pet.id); setPages([]) }}>{pet.name}</Chip>)}
      </div>}
      <div className="ch-filter-line">
        <Chip selected={activeCount > 0} aria-haspopup="dialog" onClick={() => setSheet(true)}
          aria-label={activeCount ? ch.history.filterCount(activeCount) : ch.history.filter}>
          <SlidersHorizontal aria-hidden="true"/> {ch.history.filter}{activeCount ? " " + activeCount : ""}</Chip>
        {summary && <span className="ch-filter-summary">{summary}</span>}
        {activeCount > 0 && <Button variant="ghost" size="small" onClick={reset}>{ch.history.reset}</Button>}
      </div>
    </div>

    {styles.error && !list.error ? <Failure error={styles.error} retry={styles.refresh}/> : null}
    {list.error ? <Failure error={list.error} retry={list.refresh}/> : !list.data ? <Loading/> :
      list.data.items.length ? <div className="ch-grid">{list.data.items.map(item => <CharacterCard item={item} key={item.id}/>)}</div> :
        activeCount ? <EmptyState title={ch.history.noMatch}
          action={<Button variant="secondary" onClick={reset}>{ch.history.clear}</Button>}/> :
          <EmptyState title={ch.history.emptyTitle} description={ch.history.emptyText} art={artOf(illustrations.emptyCharacter)}
            action={<ButtonLink href={petId ? "/create/" + petId : "/studio"}><Sparkles aria-hidden="true"/> {ch.history.emptyAction}</ButtonLink>}/>}

    {(pages.length > 0 || list.data?.nextCursor) && <nav className="pagination" aria-label={ch.history.pageLabel}>
      <Button variant="secondary" size="small" disabled={!pages.length} onClick={() => setPages(pages.slice(0,-1))}><ArrowLeft aria-hidden="true"/> {ch.history.prev}</Button>
      <span aria-live="polite">{ch.history.page(pages.length + 1)}</span>
      <Button variant="secondary" size="small" disabled={!list.data?.nextCursor}
        onClick={() => { if (list.data?.nextCursor) setPages([...pages,list.data.nextCursor]) }}>{ch.history.next} <ArrowRight aria-hidden="true"/></Button>
    </nav>}

    <Sheet open={sheet} onClose={() => setSheet(false)} title={ch.history.filterTitle}
      footer={<div className="button-row ch-sheet-footer">
        <Button variant="ghost" onClick={reset} disabled={!activeCount}>{ch.history.reset}</Button>
        <Button onClick={() => setSheet(false)}>{ch.history.done}</Button>
      </div>}>
      <div className="form-stack">
        <div className="ch-filter-group" role="group" aria-labelledby="filter-status">
          <h3 id="filter-status">{ch.history.status}</h3>
          <div className="chip-row">
            <Chip selected={!status} onClick={() => { setStatus(""); setPages([]) }}>{ch.history.all}</Chip>
            {statusOptions.map(value => <Chip key={value} selected={status === value}
              onClick={() => { setStatus(value); setPages([]) }}>{characterStatusLabel[value]}</Chip>)}
          </div>
        </div>
        <div className="ch-filter-group" role="group" aria-labelledby="filter-style">
          <h3 id="filter-style">{ch.history.style}</h3>
          <div className="chip-row">
            <Chip selected={!styleId} onClick={() => { setStyle(""); setPages([]) }}>{ch.history.all}</Chip>
            {styles.data?.map(item => <Chip key={item.id} selected={styleId === item.id}
              onClick={() => { setStyle(item.id); setPages([]) }}>{styleDisplayName(item)}</Chip>)}
          </div>
        </div>
      </div>
    </Sheet>
  </div>
}
