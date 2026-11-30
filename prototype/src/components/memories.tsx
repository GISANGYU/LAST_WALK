"use client"

import Image from "next/image"
import Link from "next/link"
import { Lock, Mail, PenLine, Plus, SlidersHorizontal, X } from "lucide-react"
import { useEffect, useState, useSyncExternalStore } from "react"
import type { Letter, LetterPage, Memory, MemoryCursor, Pet } from "@/lib/contracts"
import { illustrations } from "@/lib/assets"
import { memoriesCopy } from "@/copy/memories"
import { artOf } from "./asset-image"
import { api, formatDay, useData } from "./client"
import { Button, ButtonLink, Chip, EmptyState, Failure, Loading, Segmented, Sheet } from "./ui"

type Tab = "album" | "timeline" | "letters"
const t = memoriesCopy.list
const tabOptions = (Object.keys(t.tabs) as Tab[]).map(value => ({ value, label: t.tabs[value] }))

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

/** Keeps ?tab= and ?petId= in the address bar so returning from a detail page restores the view. */
function syncUrl(tab: Tab, petId: string) {
  const params = new URLSearchParams()
  if (tab !== "album") params.set("tab", tab)
  if (petId) params.set("petId", petId)
  const query = params.toString()
  window.history.replaceState(null, "", "/memories" + (query ? "?" + query : ""))
}

export function Memories({ initialTab, initialPetId }: { initialTab: Tab; initialPetId: string }) {
  const [tab,setTab] = useState<Tab>(initialTab)
  const [petId,setPetId] = useState(initialPetId)
  const [year,setYear] = useState("")
  const [filterOpen,setFilterOpen] = useState(false)
  const pets = useData<Pet[]>("/pets")
  const years = useData<(number | null)[]>("/memories/years" + (petId ? "?petId=" + petId : ""))
  const petQuery = petId ? "&petId=" + petId : ""
  const memories = usePaged<Memory, MemoryCursor>(tab === "letters" ? null : "/memories?view=" + tab + petQuery + (year ? "&year=" + year : ""),
    cursor => ({ cursorId: cursor.cursorId, cursorNull: String(cursor.cursorNull), ...(cursor.cursorDate ? { cursorDate: cursor.cursorDate } : {}) }))
  const letters = usePaged<Letter, NonNullable<LetterPage["nextCursor"]>>(tab === "letters" ? "/letters?" + petQuery.slice(1) : null,
    cursor => cursor)
  const newQuery = petId ? "?petId=" + petId : ""
  const livePets = (pets.data || []).filter(pet => !pet.deleting)
  const petName = livePets.find(pet => pet.id === petId)?.name
  const yearFilter = tab !== "letters" && year
  const filtered = Boolean(petId || yearFilter)
  const yearOptions = years.data || []
  const canFilter = livePets.length > 1 || (tab !== "letters" && yearOptions.length > 1) || filtered
  const showPetName = !petId && livePets.length > 1

  function changeTab(value: Tab) { setTab(value); syncUrl(value, petId) }
  function changePet(value: string) { setPetId(value); setYear(""); syncUrl(tab, value) }
  function clearFilters() { changePet("") }

  const list = tab === "letters" ? letters : memories
  const empty = !list.error && !list.loading && !list.items.length
  const yearText = year === "undated" ? t.undated : year ? t.yearLabel(Number(year)) : ""

  return <div className="memories-page">
    <div className="memories-heading">
      <h1>{t.title}</h1>
      <p className="privacy-line"><Lock aria-hidden="true"/> {t.privacy}</p>
    </div>
    <div className="memories-toolbar">
      <Segmented mode="tabs" label={t.tabsLabel} options={tabOptions} value={tab} onChange={changeTab}/>
      {canFilter && <button type="button" className={"icon-button filter-button" + (filtered ? " is-active" : "")} aria-haspopup="dialog"
        aria-label={t.filter + (filtered ? " (" + [petName, yearFilter && yearText].filter(Boolean).length + "개 적용됨)" : "")}
        onClick={() => setFilterOpen(true)}><SlidersHorizontal aria-hidden="true"/></button>}
    </div>
    {filtered && <div className="chip-row active-filters" role="group" aria-label={t.activeFilters}>
      {petId && <Chip onClick={() => changePet("")} aria-label={t.removeFilter(petName || t.filterPet)}>{petName || t.filterPet} <X aria-hidden="true"/></Chip>}
      {yearFilter && <Chip onClick={() => setYear("")} aria-label={t.removeFilter(yearText)}>{yearText} <X aria-hidden="true"/></Chip>}
    </div>}

    <div role="tabpanel" aria-label={t.tabs[tab]} className="memories-panel">
      {list.error ? <Failure error={list.error} retry={list.retry}/> :
        list.loading && !list.items.length ? <Loading/> :
        empty ? (filtered ? <EmptyState title={t.filteredEmpty} description={t.filteredEmptyText}
          action={<Button variant="secondary" onClick={clearFilters}>{t.clearFilters}</Button>}/> :
          tab === "letters" ? <EmptyState title={t.emptyLetterTitle} description={t.emptyLetterText} art={artOf(illustrations.emptyLetter)}
            icon={<Mail size={24}/>} action={<ButtonLink href={"/letters/new" + newQuery}><PenLine aria-hidden="true"/> {t.addLetter}</ButtonLink>}/> :
          <EmptyState title={t.emptyMemoryTitle} description={t.emptyMemoryText} art={artOf(illustrations.emptyMemory)}
            action={<ButtonLink href={"/memories/new" + newQuery}><Plus aria-hidden="true"/> {t.addMemory}</ButtonLink>}/>) :
        tab === "letters" ? <LetterList items={letters.items}/> :
        tab === "album" ? <Album items={memories.items} showPetName={showPetName}/> : <Timeline items={memories.items} showPetName={showPetName}/>}
      {!list.error && list.next ? <div className="pagination">
        <Button variant="secondary" size="small" disabled={list.loading} onClick={list.more}>{list.loading ? t.loadingMore : t.more}</Button>
      </div> : null}
    </div>

    {!(empty && !filtered) && <Link className="fab" href={(tab === "letters" ? "/letters/new" : "/memories/new") + newQuery}
      aria-label={tab === "letters" ? t.addLetter : t.addMemory}>
      {tab === "letters" ? <PenLine aria-hidden="true"/> : <Plus aria-hidden="true"/>}
      <span className="fab-label" aria-hidden="true">{tab === "letters" ? t.addLetter : t.addMemory}</span>
    </Link>}

    <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title={t.filterTitle}
      footer={<div className="button-row sheet-actions">
        <Button variant="ghost" disabled={!filtered} onClick={clearFilters}>{t.clearFilters}</Button>
        <Button onClick={() => setFilterOpen(false)}>{t.done}</Button>
      </div>}>
      <div className="filter-groups">
        {livePets.length > 0 && <fieldset className="filter-group"><legend>{t.filterPet}</legend>
          <div className="chip-row">
            <Chip selected={!petId} onClick={() => changePet("")}>{t.allPets}</Chip>
            {livePets.map(pet => <Chip key={pet.id} selected={petId === pet.id} onClick={() => changePet(pet.id)}>{pet.name}</Chip>)}
          </div></fieldset>}
        {tab !== "letters" && yearOptions.length > 0 && <fieldset className="filter-group"><legend>{t.filterYear}</legend>
          <div className="chip-row">
            <Chip selected={!year} onClick={() => setYear("")}>{t.allYears}</Chip>
            {yearOptions.map(value => {
              const key = value === null ? "undated" : String(value)
              return <Chip key={key} selected={year === key} onClick={() => setYear(key)}>{value === null ? t.undated : t.yearLabel(value)}</Chip>
            })}
          </div></fieldset>}
      </div>
    </Sheet>
  </div>
}

/** Column count follows the viewport: 2 on phones and tablets, 3 on wide screens. */
function useColumns() {
  return useSyncExternalStore(subscribe => {
    const query = window.matchMedia("(min-width: 900px)")
    query.addEventListener("change", subscribe)
    return () => query.removeEventListener("change", subscribe)
  }, () => window.matchMedia("(min-width: 900px)").matches ? 3 : 2, () => 2)
}

/** Photo height relative to width, clamped so one tall photo cannot dominate a column. */
const photoRatio = (item: Memory) => {
  const media = item.media[0]
  if (!media?.width || !media.height) return 1
  return Math.min(4 / 3, Math.max(3 / 4, media.height / media.width))
}

/** Masonry-like album: each card goes to the currently shortest column (estimated heights). */
function Album({ items, showPetName }: { items: Memory[]; showPetName: boolean }) {
  const columns = useColumns()
  const stacks: { height: number; items: Memory[] }[] = Array.from({ length: columns }, () => ({ height: 0, items: [] }))
  for (const item of items) {
    const target = stacks.reduce((low, stack) => stack.height < low.height ? stack : low, stacks[0])
    target.items.push(item)
    target.height += item.media[0] ? photoRatio(item) + .3 : .4 + Math.min(item.body.length, 140) / 300
  }
  return <ul className="album" style={{ gridTemplateColumns: "repeat(" + columns + ", minmax(0, 1fr))" }}>
    {stacks.map((stack, index) => <li key={index} className="album-column"><ul>
      {stack.items.map(item => <li key={item.id}><AlbumCard item={item} showPetName={showPetName}/></li>)}
    </ul></li>)}
  </ul>
}

function AlbumCard({ item, showPetName }: { item: Memory; showPetName: boolean }) {
  const meta = <p className="album-meta">{showPetName && <>{item.petName} · </>}<time dateTime={item.eventDate || undefined}>{formatDay(item.eventDate)}</time></p>
  const cover = item.media[0]
  if (!cover) return <Link href={"/memories/" + item.id} className="album-card album-quote">
    <span className="quote-mark" aria-hidden="true">“</span>
    <h3>{item.title}</h3>
    {item.body && <p className="quote-body">{item.body.slice(0, 140)}</p>}
    {meta}
  </Link>
  return <Link href={"/memories/" + item.id} className="album-card">
    <span className="album-photo" style={{ aspectRatio: "1 / " + photoRatio(item) }}>
      <Image src={cover.thumbUrl} fill unoptimized sizes="(max-width: 900px) 50vw, 360px" alt={t.photoAlt(item.title)}/>
      {item.media.length > 1 && <span className="count-chip">{t.photoCount(item.media.length)}</span>}
    </span>
    <span className="album-caption"><h3>{item.title}</h3>{meta}</span>
  </Link>
}

function Timeline({ items, showPetName }: { items: Memory[]; showPetName: boolean }) {
  const groups: { key: string; label: string; items: Memory[] }[] = []
  for (const item of items) {
    const key = item.eventDate ? item.eventDate.slice(0, 4) : "undated"
    let group = groups.find(entry => entry.key === key)
    if (!group) groups.push(group = { key, label: key === "undated" ? t.undated : t.yearLabel(Number(key)), items: [] })
    group.items.push(item)
  }
  return <div className="timeline-groups">{groups.map(group => <section key={group.key} className="timeline-group" aria-labelledby={"year-" + group.key}>
    <h2 id={"year-" + group.key} className="timeline-year">{group.label}</h2>
    <ol className="timeline">{group.items.map(item => <li key={item.id}><Link href={"/memories/" + item.id} className="timeline-item">
      <div className="timeline-text">
        {item.eventDate && <time dateTime={item.eventDate}>{formatDay(item.eventDate)}</time>}
        <h3>{item.title}</h3>
        {item.body && <p className="timeline-body">{item.body.slice(0, 120)}</p>}
        {(showPetName || item.media.length > 1) && <p className="timeline-meta">
          {[showPetName && item.petName, item.media.length > 1 && "사진 " + t.photoCount(item.media.length)].filter(Boolean).join(" · ")}</p>}
      </div>
      {item.media[0] && <span className="timeline-thumb"><Image src={item.media[0].thumbUrl} fill unoptimized sizes="88px" alt=""/></span>}
    </Link></li>)}</ol>
  </section>)}</div>
}

function LetterList({ items }: { items: Letter[] }) {
  return <ul className="letter-list">{items.map(item => <li key={item.id}><Link href={"/letters/" + item.id} className="letter-card">
    <p className="letter-card-to">{t.letterTo(item.petName)}</p>
    <h3>{item.title}</h3>
    <p className="letter-card-body">{item.body.slice(0, 160)}</p>
    <p className="letter-card-date"><time dateTime={item.writtenOn}>{formatDay(item.writtenOn)}</time></p>
  </Link></li>)}</ul>
}
