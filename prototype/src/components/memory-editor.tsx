"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, Camera, Lock, Save, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { seoulToday, type Memory, type MemoryMedia, type Pet } from "@/lib/contracts"
import { illustrations } from "@/lib/assets"
import { memoriesCopy } from "@/copy/memories"
import { artOf } from "./asset-image"
import { api, useData } from "./client"
import { compress, photoTypes } from "./photo-compress"
import { Button, ButtonLink, Chip, EmptyState, Failure, Field, Loading, StickyActionBar, useUnsavedWarning } from "./ui"

type Item = { key: string; mediaId?: string; url: string; file?: File; failed?: boolean }
const maxPhotos = 5
const t = memoriesCopy.editor

export function MemoryEditor({ id, petId }: { id?: string; petId?: string }) {
  const pets = useData<Pet[]>("/pets")
  const existing = useData<Memory>(id ? "/memories/" + id : null)
  if (pets.error) return <div className="form-page"><Failure error={pets.error} retry={pets.refresh}/></div>
  if (id && existing.error) return <div className="form-page"><Failure error={existing.error} retry={existing.refresh}/></div>
  if (!pets.data || (id && !existing.data)) return <Loading/>
  const available = pets.data.filter(pet => !pet.deleting)
  if (!available.length) return <div className="form-page"><EmptyState title={t.noPet} description={t.noPetText} art={artOf(illustrations.emptyPet)}
    action={<ButtonLink href="/pets/new">{t.addPet}</ButtonLink>}/></div>
  const fromPet = available.some(pet => pet.id === petId)
  return <Form pets={available} memory={id ? existing.data : undefined} fixedPet={fromPet}
    initialPet={fromPet ? petId! : available[0].id} key={id || "new"}/>
}

function Form({ pets, memory, initialPet, fixedPet }: { pets: Pet[]; memory?: Memory; initialPet: string; fixedPet: boolean }) {
  const router = useRouter()
  const [memoryId,setMemoryId] = useState(memory?.id)
  const [version,setVersion] = useState(memory?.version || 1)
  const [petId,setPetId] = useState(memory?.petId || initialPet)
  const [title,setTitle] = useState(memory?.title || "")
  const [body,setBody] = useState(memory?.body || "")
  const [unknownDate,setUnknownDate] = useState(memory ? !memory.eventDate : false)
  const [eventDate,setEventDate] = useState(memory?.eventDate || "")
  const [items,setItems] = useState<Item[]>(memory?.media.map((media: MemoryMedia) => ({ key:media.id, mediaId:media.id, url:media.thumbUrl })) || [])
  const [busy,setBusy] = useState(false)
  const [progress,setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error,setError] = useState<unknown>()
  const [dateError,setDateError] = useState(false)
  const [done,setDone] = useState(false)
  const [dragging,setDragging] = useState<number | null>(null)
  const objectUrls = useRef(new Set<string>())
  const dateInput = useRef<HTMLInputElement>(null)
  const [initial] = useState(() => JSON.stringify({ title, body, unknownDate, eventDate, petId, media:items.map(item => item.key) }))
  const dirty = !done && initial !== JSON.stringify({ title, body, unknownDate, eventDate, petId, media:items.map(item => item.key) })
  const leave = useUnsavedWarning(dirty)
  useEffect(() => {
    const urls = objectUrls.current
    return () => { for (const url of urls) URL.revokeObjectURL(url) }
  },[])

  function choose(files: File[]) {
    setError(undefined)
    if (items.length + files.length > maxPhotos) return setError(new Error(t.tooMany))
    if (files.some(file => !photoTypes.includes(file.type) || file.size > 8 * 1024 * 1024)) return setError(new Error(t.badFile))
    setItems([...items,...files.map(file => {
      const url = URL.createObjectURL(file)
      objectUrls.current.add(url)
      return { key:url, url, file }
    })])
  }
  function reorder(from: number, to: number) {
    if (from === to || to < 0 || to >= items.length) return
    const next = [...items]
    const [item] = next.splice(from,1)
    next.splice(to,0,item)
    setItems(next)
  }
  async function drop(item: Item) {
    setItems(current => current.filter(entry => entry.key !== item.key))
    // Uploaded but never finalized photos can be released right away; ready photos are removed on save.
    if (item.file && item.mediaId && memoryId) await api("/memories/" + memoryId + "/media/" + item.mediaId,"DELETE").catch(() => undefined)
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    if (!unknownDate && !eventDate) { setDateError(true); dateInput.current?.focus(); return }
    setDateError(false)
    if (!body.trim() && !items.length) return setError(new Error(t.needContent))
    setBusy(true)
    const date = unknownDate ? null : eventDate
    try {
      let target = memoryId
      let currentVersion = version
      if (!target) {
        const draft = await api<Memory>("/memories","POST",{ petId, title, body, eventDate:date })
        target = draft.id
        currentVersion = draft.version
        setMemoryId(draft.id)
        setVersion(draft.version)
      }
      const uploaded = [...items]
      const pending = uploaded.filter(item => !item.mediaId).length
      let finished = 0
      if (pending) setProgress({ done:0, total:pending })
      for (const [index,item] of uploaded.entries()) {
        if (item.mediaId) continue
        try {
          const data = new FormData()
          data.set("file",await compress(item.file!),"photo")
          const media = await api<MemoryMedia>("/memories/" + target + "/media","POST",data)
          uploaded[index] = { ...item, mediaId:media.id, failed:false }
          setProgress({ done:++finished, total:pending })
        } catch (uploadError) {
          uploaded[index] = { ...item, failed:true }
          setItems(uploaded)
          throw uploadError
        }
      }
      setItems(uploaded)
      setProgress(null)
      const saved = await api<Memory>("/memories/" + target,"PATCH",{ version:currentVersion, title, body, eventDate:date,
        mediaIds:uploaded.map(item => item.mediaId!) })
      setVersion(saved.version)
      setDone(true)
      router.replace("/memories/" + saved.id)
    } catch (saveError) {
      setError(saveError)
      setProgress(null)
      setBusy(false)
    }
  }

  const back = memory ? "/memories/" + memory.id : "/memories" + (fixedPet ? "?petId=" + initialPet : "")
  const petName = memory?.petName || pets.find(pet => pet.id === petId)?.name || ""
  const showPetPicker = !memory && !fixedPet && pets.length > 1
  return <div className="form-page memory-editor">
    <Link href={back} className="back-link" onClick={event => { if (!leave()) event.preventDefault() }}>
      <ArrowLeft aria-hidden="true"/> {memory ? t.backToMemory : t.back}</Link>
    <div className="editor-heading">
      <h1>{memory ? t.editTitle : t.newTitle}</h1>
      {!showPetPicker && petName && <p className="editor-pet">{t.petOf(petName)}</p>}
      <p className="privacy-line"><Lock aria-hidden="true"/> {t.privacy}</p>
    </div>
    <form className="form-stack" onSubmit={save} noValidate>
      {showPetPicker && <fieldset className="field-group"><legend>{t.pet}</legend>
        <div className="chip-row">{pets.map(pet => <Chip key={pet.id} selected={petId === pet.id} disabled={busy}
          onClick={() => setPetId(pet.id)}>{pet.name}</Chip>)}</div></fieldset>}

      <fieldset className="field-group editor-photos"><legend>{t.photos} <span className="optional">{items.length}/{maxPhotos}</span></legend>
        <p className="field-help">{t.photosHelp}</p>
        <ol className="editor-photo-grid">
          {items.map((item,index) => <li key={item.key} className={"editor-photo" + (item.failed ? " upload-failed" : "") + (dragging === index ? " is-dragging" : "")}
            draggable={!busy} onDragStart={event => { setDragging(index); event.dataTransfer.effectAllowed = "move" }}
            onDragEnd={() => setDragging(null)} onDragOver={event => { if (dragging !== null) event.preventDefault() }}
            onDrop={event => { event.preventDefault(); if (dragging !== null) reorder(dragging,index); setDragging(null) }}>
            <Image src={item.url} fill unoptimized sizes="(max-width: 480px) 50vw, 240px" alt={t.photoAlt(index + 1, item.failed)}/>
            <span className="photo-index" aria-hidden="true">{index === 0 ? t.cover : index + 1}</span>
            <span className="photo-controls">
              <button type="button" aria-label={t.moveBefore(index + 1)} disabled={busy || index === 0}
                onClick={() => reorder(index,index - 1)}><ArrowLeft aria-hidden="true"/></button>
              <button type="button" aria-label={t.moveAfter(index + 1)} disabled={busy || index === items.length - 1}
                onClick={() => reorder(index,index + 1)}><ArrowRight aria-hidden="true"/></button>
              <button type="button" aria-label={t.removePhoto(index + 1)} disabled={busy}
                onClick={() => drop(item)}><X aria-hidden="true"/></button>
            </span>
          </li>)}
          {items.length < maxPhotos && <li className="editor-photo editor-photo-add"><label className="upload-tile">
            <Camera aria-hidden="true"/><span>{t.addPhoto}</span>
            <input type="file" aria-label={t.pickPhoto} accept={photoTypes.join(",")} multiple disabled={busy}
              onChange={event => { choose(Array.from(event.target.files || [])); event.target.value = "" }}/></label></li>}
        </ol>
        {items.some(item => item.failed) && <p className="field-error" role="alert">{t.failedPhotos}</p>}
      </fieldset>

      <Field label={t.titleLabel}>
        <input value={title} onChange={event => setTitle(event.target.value)} required maxLength={80} disabled={busy} placeholder={t.titlePlaceholder}/>
      </Field>

      <div className="date-row">
        <Field label={t.dateLabel} help={unknownDate || dateError ? undefined : t.dateHelp} error={dateError && !unknownDate && !eventDate ? t.dateRequired : undefined}>
          <input ref={dateInput} type="date" value={unknownDate ? "" : eventDate} max={seoulToday()} min="1950-01-01" disabled={busy || unknownDate}
            required={!unknownDate} onChange={event => { setEventDate(event.target.value); setDateError(false) }}/>
        </Field>
        <label className="toggle-label"><input type="checkbox" role="switch" checked={unknownDate} disabled={busy}
          onChange={event => { setUnknownDate(event.target.checked); setDateError(false) }}/> {t.unknownDate}</label>
      </div>

      <Field label={t.bodyLabel} optional help={t.bodyHelp}>
        <textarea rows={7} maxLength={3000} value={body} disabled={busy} placeholder={t.bodyPlaceholder}
          onChange={event => setBody(event.target.value)}/>
      </Field>

      {error ? <Failure error={error}/> : null}
      <StickyActionBar reason={progress ? t.uploading(progress.done, progress.total) : undefined}>
        <ButtonLink variant="secondary" href={back} onClick={event => { if (busy || !leave()) event.preventDefault() }}>{t.cancel}</ButtonLink>
        <Button type="submit" disabled={busy}><Save aria-hidden="true"/> {busy ? t.saving : t.save}</Button>
      </StickyActionBar>
    </form>
  </div>
}
