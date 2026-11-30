"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Lock, Send } from "lucide-react"
import { useRef, useState } from "react"
import { seoulToday, type Letter, type Pet } from "@/lib/contracts"
import { illustrations } from "@/lib/assets"
import { memoriesCopy } from "@/copy/memories"
import { artOf } from "./asset-image"
import { ApiError, api, formatDay, useData } from "./client"
import { OverflowActions } from "./memory-actions"
import { Button, ButtonLink, Chip, EmptyState, Failure, Field, Loading, StickyActionBar, useUnsavedWarning } from "./ui"

const t = memoriesCopy.letter

/** First non-empty line of the body, trimmed to 20 characters — used when the title is left blank. */
export function autoTitle(body: string) {
  const line = body.split(/\r?\n/).map(value => value.trim()).find(Boolean) || ""
  return Array.from(line).slice(0, 20).join("").trim()
}

export function LetterPage({ id, petId, edit }: { id?: string; petId?: string; edit?: boolean }) {
  const pets = useData<Pet[]>(id ? null : "/pets")
  const letter = useData<Letter>(id ? "/letters/" + id : null)
  if (letter.error) return <div className="form-page"><Failure error={letter.error} retry={letter.refresh}/></div>
  if (pets.error) return <div className="form-page"><Failure error={pets.error} retry={pets.refresh}/></div>
  if (id) {
    if (!letter.data) return <Loading/>
    return edit ? <LetterForm letter={letter.data} reload={letter.refresh} key={letter.data.version}/> : <LetterView letter={letter.data}/>
  }
  if (!pets.data) return <Loading/>
  const available = pets.data.filter(pet => !pet.deleting)
  if (!available.length) return <div className="form-page"><EmptyState title={t.noPet} description={t.noPetText} art={artOf(illustrations.emptyPet)}
    action={<ButtonLink href="/pets/new">{t.addPet}</ButtonLink>}/></div>
  const fromPet = available.some(pet => pet.id === petId)
  return <LetterForm pets={available} fixedPet={fromPet} initialPet={fromPet ? petId! : available[0].id}/>
}

function LetterView({ letter }: { letter: Letter }) {
  const router = useRouter()
  async function remove() {
    await api("/letters/" + letter.id,"DELETE")
    router.replace("/memories?tab=letters")
  }
  return <div className="form-page letter-detail">
    <div className="detail-bar">
      <Link href="/memories?tab=letters" className="back-link"><ArrowLeft aria-hidden="true"/> {t.back}</Link>
      <OverflowActions label={t.more} title={t.actions} editHref={"/letters/" + letter.id + "/edit"} editLabel={t.edit}
        deleteLabel={t.delete} confirmText={t.deleteConfirm} confirmLabel={t.deleteYes} cancelLabel={t.cancel} onDelete={remove}/>
    </div>
    <article className="letter-paper">
      <p className="letter-to">{t.toName(letter.petName)}</p>
      <h1>{letter.title}</h1>
      <p className="pre-wrap letter-body">{letter.body}</p>
      <p className="letter-date"><time dateTime={letter.writtenOn}>{formatDay(letter.writtenOn)}</time></p>
    </article>
    <p className="privacy-line letter-privacy"><Lock aria-hidden="true"/> {t.viewPrivacy}</p>
  </div>
}

function LetterForm({ pets, initialPet, fixedPet, letter, reload }: {
  pets?: Pet[]; initialPet?: string; fixedPet?: boolean; letter?: Letter; reload?: () => void
}) {
  const router = useRouter()
  const [petId,setPetId] = useState(letter?.petId || initialPet || "")
  const [title,setTitle] = useState(letter?.title || "")
  const [body,setBody] = useState(letter?.body || "")
  const [writtenOn,setWrittenOn] = useState(letter?.writtenOn || seoulToday())
  const [busy,setBusy] = useState(false)
  const [done,setDone] = useState(false)
  const [error,setError] = useState<unknown>()
  const [bodyError,setBodyError] = useState(false)
  const bodyInput = useRef<HTMLTextAreaElement>(null)
  const dirty = !done && (title !== (letter?.title || "") || body !== (letter?.body || "") ||
    writtenOn !== (letter?.writtenOn || seoulToday()) || petId !== (letter?.petId || initialPet || ""))
  const leave = useUnsavedWarning(dirty)
  const suggested = autoTitle(body)
  const back = letter ? "/letters/" + letter.id : "/memories?tab=letters" + (fixedPet ? "&petId=" + initialPet : "")
  async function save(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    if (!body.trim()) { setBodyError(true); bodyInput.current?.focus(); return }
    setBodyError(false)
    const finalTitle = title.trim() || suggested
    setBusy(true)
    try {
      const saved = letter ? await api<Letter>("/letters/" + letter.id,"PATCH",{ version:letter.version, title:finalTitle, body, writtenOn })
        : await api<Letter>("/letters","POST",{ petId, title:finalTitle, body, writtenOn })
      setDone(true)
      router.replace("/letters/" + saved.id)
    } catch (saveError) {
      setError(saveError)
      setBusy(false)
    }
  }
  const petName = letter?.petName || pets?.find(pet => pet.id === petId)?.name || ""
  const showPicker = !letter && !fixedPet && (pets?.length || 0) > 1
  const conflict = error instanceof ApiError && error.status === 409
  return <div className="form-page letter-editor">
    <Link href={back} className="back-link" onClick={event => { if (!leave()) event.preventDefault() }}>
      <ArrowLeft aria-hidden="true"/> {letter ? t.backToLetter : t.back}</Link>
    <div className="editor-heading">
      <h1>{letter ? t.editTitle : t.newTitle}</h1>
      <p className="privacy-line"><Lock aria-hidden="true"/> {t.privacy}</p>
    </div>
    <form className="letter-paper letter-form form-stack" onSubmit={save} noValidate>
      {showPicker ? <fieldset className="field-group"><legend>{t.to}</legend>
        <div className="chip-row">{pets!.map(pet => <Chip key={pet.id} selected={petId === pet.id} disabled={busy}
          onClick={() => setPetId(pet.id)}>{t.toName(pet.name)}</Chip>)}</div></fieldset> :
        <p className="letter-to">{t.toName(petName)}</p>}
      <Field label={t.bodyLabel} help={t.bodyHelp} error={bodyError && !body.trim() ? t.needBody : undefined} className="letter-body-field">
        <textarea ref={bodyInput} rows={12} maxLength={5000} value={body} required disabled={busy} placeholder={t.bodyPlaceholder}
          onChange={event => setBody(event.target.value)}/>
      </Field>
      <Field label={t.titleLabel} optional help={t.titleHelp}>
        <input value={title} onChange={event => setTitle(event.target.value)} maxLength={80} disabled={busy}
          placeholder={suggested || undefined}/>
      </Field>
      <Field label={t.dateLabel}>
        <input type="date" value={writtenOn} max={seoulToday()} min="1950-01-01" required disabled={busy}
          onChange={event => setWrittenOn(event.target.value)}/>
      </Field>
      {error ? <Failure error={error} retry={conflict && reload ? reload : undefined}/> : null}
      <StickyActionBar>
        <ButtonLink variant="secondary" href={back} onClick={event => { if (busy || !leave()) event.preventDefault() }}>{t.cancel}</ButtonLink>
        <Button type="submit" disabled={busy}><Send aria-hidden="true"/> {busy ? t.saving : t.save}</Button>
      </StickyActionBar>
    </form>
  </div>
}
