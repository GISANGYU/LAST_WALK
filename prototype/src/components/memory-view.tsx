"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ChevronLeft, ChevronRight, Lock, X } from "lucide-react"
import { useRef, useState } from "react"
import type { Memory, MemoryPage } from "@/lib/contracts"
import { memoriesCopy } from "@/copy/memories"
import { api, formatDay, useData } from "./client"
import { OverflowActions } from "./memory-actions"
import { Failure, Loading } from "./ui"

const t = memoriesCopy.view

export function MemoryView({ id }: { id: string }) {
  const router = useRouter()
  const data = useData<Memory>("/memories/" + id)
  const refreshed = useRef(false)
  if (data.error) return <div className="form-page"><Failure error={data.error} retry={data.refresh}/></div>
  if (!data.data) return <Loading/>
  const memory = data.data
  // Signed URLs expire after 300 seconds; reload the record once when an image fails.
  const expired = () => { if (!refreshed.current) { refreshed.current = true; data.refresh() } }
  async function remove() {
    await api("/memories/" + id,"DELETE")
    router.replace("/memories")
  }
  return <div className="form-page memory-detail">
    <div className="detail-bar">
      <Link href="/memories" className="back-link"><ArrowLeft aria-hidden="true"/> {t.back}</Link>
      <OverflowActions label={t.more} title={t.actions} editHref={"/memories/" + id + "/edit"} editLabel={t.edit}
        deleteLabel={t.delete} confirmText={t.deleteConfirm} confirmLabel={t.deleteYes} cancelLabel={t.cancel} onDelete={remove}/>
    </div>
    <article className="memory-article">
      {memory.media.length > 0 && <Carousel memory={memory} onExpired={expired}/>}
      <header className="memory-header">
        <h1>{memory.title}</h1>
        <p className="memory-meta"><time dateTime={memory.eventDate || undefined}>{formatDay(memory.eventDate)}</time> · {memory.petName}</p>
      </header>
      {memory.body && <p className="pre-wrap memory-body">{memory.body}</p>}
      <p className="privacy-line"><Lock aria-hidden="true"/> {t.privacy}</p>
    </article>
    <Neighbours memory={memory}/>
  </div>
}

function Carousel({ memory, onExpired }: { memory: Memory; onExpired: () => void }) {
  const [index,setIndex] = useState(0)
  const [open,setOpen] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const total = memory.media.length
  function go(next: number) {
    const target = Math.max(0, Math.min(total - 1, next))
    setIndex(target)
    const el = track.current
    if (el) el.scrollTo({ left: target * el.clientWidth, behavior: "smooth" })
  }
  function onScroll() {
    const el = track.current
    if (!el || !el.clientWidth) return
    const current = Math.round(el.scrollLeft / el.clientWidth)
    if (current !== index) setIndex(current)
  }
  function onKey(event: React.KeyboardEvent) {
    if (event.key === "ArrowLeft") { event.preventDefault(); go(index - 1) }
    if (event.key === "ArrowRight") { event.preventDefault(); go(index + 1) }
  }
  function show(at: number) {
    setIndex(at)
    setOpen(true)
    dialog.current?.showModal()
  }
  const current = memory.media[index]
  return <section className="carousel" aria-roledescription="carousel" aria-label={t.photos} onKeyDown={onKey}>
    <div className="carousel-viewport">
      <div className="carousel-track" ref={track} onScroll={onScroll}>
        {memory.media.map((media, at) => <button key={media.id} type="button" className="carousel-slide"
          aria-label={t.photoOpen(at + 1)} tabIndex={at === index ? 0 : -1} onClick={() => show(at)}
          aria-roledescription="slide">
          <Image src={media.url} fill unoptimized sizes="(max-width: 760px) 100vw, 720px" priority={at === 0}
            alt={t.photoAlt(memory.title, at + 1)} onError={onExpired}/>
        </button>)}
      </div>
      {total > 1 && <>
        <button type="button" className="icon-button carousel-nav carousel-prev" aria-label={t.prevPhoto} disabled={index === 0}
          onClick={() => go(index - 1)}><ChevronLeft aria-hidden="true"/></button>
        <button type="button" className="icon-button carousel-nav carousel-next" aria-label={t.nextPhoto} disabled={index === total - 1}
          onClick={() => go(index + 1)}><ChevronRight aria-hidden="true"/></button>
        <span className="badge badge-overlay carousel-counter" aria-live="polite">{t.counter(index + 1, total)}</span>
      </>}
    </div>
    {total > 1 && <ul className="carousel-thumbs">{memory.media.map((media, at) => <li key={media.id}>
      <button type="button" className="carousel-thumb" aria-label={t.photoThumb(at + 1)} aria-current={at === index ? "true" : undefined}
        onClick={() => go(at)}><Image src={media.thumbUrl} fill unoptimized sizes="64px" alt="" onError={onExpired}/></button>
    </li>)}</ul>}
    <dialog ref={dialog} className="lightbox" onClose={() => setOpen(false)} aria-label={t.lightbox}
      onKeyDown={event => { event.stopPropagation(); onKey(event) }}>
      {open && current && <figure>
        <div className="lightbox-image"><Image src={current.url} fill unoptimized sizes="100vw" alt={t.photoAlt(memory.title, index + 1)} onError={onExpired}/></div>
        <figcaption>{t.counter(index + 1, total)}</figcaption>
      </figure>}
      {total > 1 && <div className="lightbox-nav">
        <button type="button" className="icon-button" aria-label={t.prevPhoto} disabled={index === 0} onClick={() => go(index - 1)}><ChevronLeft aria-hidden="true"/></button>
        <button type="button" className="icon-button" aria-label={t.nextPhoto} disabled={index === total - 1} onClick={() => go(index + 1)}><ChevronRight aria-hidden="true"/></button>
      </div>}
      <form method="dialog"><button className="icon-button lightbox-close" aria-label={t.close}><X aria-hidden="true"/></button></form>
    </dialog>
  </section>
}

/** Previous/next within the same pet, using the existing list API (first 50 records, date order). */
function Neighbours({ memory }: { memory: Memory }) {
  const list = useData<MemoryPage>("/memories?petId=" + memory.petId + "&limit=50")
  const items = list.data?.items || []
  const at = items.findIndex(item => item.id === memory.id)
  if (at < 0) return null
  const prev = items[at - 1]
  const next = items[at + 1]
  if (!prev && !next) return null
  return <nav className="memory-neighbours" aria-label={t.neighbours}>
    {prev ? <Link href={"/memories/" + prev.id} className="neighbour neighbour-prev">
      <span className="neighbour-label"><ChevronLeft aria-hidden="true"/> {t.prevMemory}</span><span className="neighbour-title">{prev.title}</span>
    </Link> : <span/>}
    {next ? <Link href={"/memories/" + next.id} className="neighbour neighbour-next">
      <span className="neighbour-label">{t.nextMemory} <ChevronRight aria-hidden="true"/></span><span className="neighbour-title">{next.title}</span>
    </Link> : <span/>}
  </nav>
}
