"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Lock, Pencil, Trash2, X } from "lucide-react"
import { useRef, useState } from "react"
import type { Memory } from "@/lib/contracts"
import { api, formatDay, useData } from "./client"
import { Failure, Loading } from "./ui"

export function MemoryView({ id }: { id: string }) {
  const router = useRouter()
  const data = useData<Memory>("/memories/" + id)
  const [open,setOpen] = useState<number | null>(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const refreshed = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  if (data.error) return <div className="form-page"><Failure error={data.error} retry={data.refresh}/></div>
  if (!data.data) return <Loading/>
  const memory = data.data
  // Signed URLs expire after 300 seconds; reload the record once when an image fails.
  const expired = () => { if (!refreshed.current) { refreshed.current = true; data.refresh() } }
  function show(index: number) {
    setOpen(index)
    dialog.current?.showModal()
  }
  async function remove() {
    if (!window.confirm("이 추억과 사진을 삭제할까요? 삭제한 기록은 되돌릴 수 없어요.")) return
    setBusy(true)
    setError(undefined)
    try {
      await api("/memories/" + id,"DELETE")
      router.replace("/memories")
    } catch (removeError) {
      setError(removeError)
      setBusy(false)
    }
  }
  const current = open === null ? null : memory.media[open]
  return <div className="form-page">
    <Link href="/memories" className="back-link"><ArrowLeft size={17}/> 추억</Link>
    <article className="memory-article">
      <header className="page-heading"><div>
        <p className="studio-label">{memory.petName} · {formatDay(memory.eventDate)}</p>
        <h1>{memory.title}</h1>
        <p className="privacy-line"><Lock size={14} aria-hidden="true"/> 나만 볼 수 있는 기록</p>
      </div></header>
      {memory.media.length > 0 && <div className="memory-photos">{memory.media.map((media,index) =>
        <button key={media.id} type="button" className="memory-photo" onClick={() => show(index)} aria-label={"사진 " + (index+1) + " 크게 보기"}>
          <Image src={media.thumbUrl} fill unoptimized sizes="(max-width: 600px) 50vw, 260px" alt={memory.title + " 사진 " + (index+1)} onError={expired}/>
        </button>)}</div>}
      {memory.body && <p className="pre-wrap memory-body">{memory.body}</p>}
    </article>
    {error ? <Failure error={error}/> : null}
    <div className="button-row result-actions">
      <Link className="button button-quiet" href={"/memories/" + id + "/edit"}><Pencil size={16}/> 수정</Link>
      <button type="button" className="button button-quiet button-danger" disabled={busy} onClick={remove}><Trash2 size={16}/> 삭제</button>
    </div>
    <dialog ref={dialog} className="lightbox" onClose={() => setOpen(null)} aria-label="사진 크게 보기">
      {current && <figure>
        <div className="lightbox-image"><Image src={current.url} fill unoptimized sizes="100vw" alt={memory.title + " 사진 " + ((open ?? 0)+1) + " 원본"} onError={expired}/></div>
        <figcaption>{(open ?? 0) + 1} / {memory.media.length}</figcaption>
      </figure>}
      <form method="dialog"><button className="icon-button lightbox-close" aria-label="닫기"><X size={18}/></button></form>
    </dialog>
  </div>
}
