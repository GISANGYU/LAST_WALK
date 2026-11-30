"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Camera, ChevronRight, ImagePlus, Sunset, Trash2, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { seoulToday, type Pet, type Sex } from "@/lib/contracts"
import { petCopy } from "@/copy/home"
import { api, ApiError, useData, useStoredValue } from "./client"
import { MemorialSheet } from "./pet-sheets"
import { isMemorial, petPayload, selectedPetKey } from "./pet-utils"
import { Button, ButtonLink, Chip, Failure, Field, Loading, StickyActionBar, useUnsavedWarning } from "./ui"
import { compress, photoTypes as types, type Picked } from "./photo-compress"

export function PetEditor({ id }: { id?: string }) {
  return id ? <ExistingPet id={id} key={id}/> : <PetCreate/>
}

function ExistingPet({ id }: { id: string }) {
  const data = useData<Pet>("/pets/" + id)
  if (data.error) return <div className="form-page"><Failure error={data.error} retry={data.refresh}/></div>
  if (!data.data) return <Loading/>
  return <PetEdit pet={data.data} refresh={data.refresh}/>
}

/** Local photo picks (preview URLs are revoked on unmount). */
function usePicked(limit: number) {
  const [picked,setPicked] = useState<Picked[]>([])
  const previews = useRef(new Set<string>())
  useEffect(() => {
    const urls = previews.current
    return () => { for (const url of urls) URL.revokeObjectURL(url) }
  },[])
  function add(files: File[]): string | null {
    if (!files.length) return null
    if (files.length + picked.length > limit) return petCopy.edit.tooMany
    if (files.some(file => !types.includes(file.type) || file.size > 8 * 1024 * 1024)) return petCopy.edit.badFile
    setPicked(previous => [...previous,...files.map(file => {
      const url = URL.createObjectURL(file)
      previews.current.add(url)
      return { file,url }
    })])
    return null
  }
  function forget(item: Picked) {
    URL.revokeObjectURL(item.url)
    previews.current.delete(item.url)
    setPicked(previous => previous.filter(file => file.url !== item.url))
  }
  return { picked,add,forget }
}

async function uploadAll(petId: string, picked: Picked[], forget: (item: Picked) => void) {
  const prepared = await Promise.all(picked.map(async item => ({ item, blob:await compress(item.file) })))
  for (const { item,blob } of prepared) {
    const data = new FormData()
    data.set("file",blob,"photo")
    await api("/pets/" + petId + "/photos","POST",data)
    forget(item)
  }
}

function PickInput({ disabled, onFiles, label }: { disabled: boolean; onFiles: (files: File[]) => void; label: string }) {
  return <input type="file" aria-label={label} accept={types.join(",")} multiple disabled={disabled}
    onChange={event => { onFiles(Array.from(event.target.files || [])); event.target.value = "" }}/>
}

function PickedTiles({ picked, forget, busy }: { picked: Picked[]; forget: (item: Picked) => void; busy: boolean }) {
  return <>{picked.map(item => <div key={item.url} className="photo-tile">
    <Image src={item.url} fill sizes="(max-width: 600px) 33vw, 200px" unoptimized alt={item.file.name + " 미리보기"}/>
    <button className="icon-button photo-remove" type="button" aria-label={item.file.name + " 선택 취소"}
      disabled={busy} onClick={() => forget(item)}><X aria-hidden="true"/></button>
  </div>)}</>
}

/** Step 1 of registration: photos (optional, up to 3) and a name. Everything else lives in "더 알려주기". */
function PetCreate() {
  const t = petCopy.register
  const router = useRouter()
  const [, setSelected] = useStoredValue("local",selectedPetKey)
  const [name,setName] = useState("")
  const [createdId,setCreatedId] = useState<string>()
  const { picked,add,forget } = usePicked(3)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const [done,setDone] = useState(false)
  const leave = useUnsavedWarning(!done && (name.trim() !== "" || picked.length > 0))

  function choose(files: File[]) {
    setError(undefined)
    const problem = add(files)
    if (problem) setError(new Error(problem))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    setBusy(true)
    try {
      // Compress first so a bad photo fails before the pet is created.
      await Promise.all(picked.map(item => compress(item.file)))
      let id = createdId
      if (!id) {
        const record = await api<Pet>("/pets","POST",{ name })
        id = record.id
        setCreatedId(id)
      }
      await uploadAll(id,picked,forget)
      setSelected(id)
      setDone(true)
      router.replace("/pets/" + id)
    } catch (saveError) {
      setError(saveError)
      setBusy(false)
    }
  }

  return <div className="form-page pet-form">
    <Link href="/" className="back-link" onClick={event => { if (!leave()) event.preventDefault() }}>
      <ArrowLeft aria-hidden="true"/> {t.back}</Link>
    <div className="page-heading"><div><h1>{t.title}</h1><p>{t.description}</p></div></div>
    <form className="form-stack" onSubmit={save}>
      <fieldset className="field-group">
        <legend>{t.photos} <span className="optional">{t.photosHint}</span></legend>
        {picked.length === 0 ? <label className="upload-hero">
          <span className="upload-hero-icon" aria-hidden="true"><Camera/></span>
          <strong>{t.pick}</strong>
          <span>{t.photosHelp}</span>
          <PickInput disabled={busy} onFiles={choose} label={t.pickLabel}/>
        </label> : <div className="photo-grid">
          <PickedTiles picked={picked} forget={forget} busy={busy}/>
          {picked.length < 3 && <label className="upload-tile">
            <ImagePlus aria-hidden="true"/><span>{t.pickMore}</span>
            <PickInput disabled={busy} onFiles={choose} label={t.pickLabel}/>
          </label>}
        </div>}
      </fieldset>
      <Field className="pet-field" label={t.name}>
        <input name="name" value={name} required maxLength={40} placeholder={t.namePlaceholder} autoComplete="off"
          disabled={busy || Boolean(createdId)} onChange={event => setName(event.target.value)}/>
      </Field>
      {error ? <Failure error={error}/> : null}
      <StickyActionBar label="등록">
        <Button type="submit" size="large" disabled={busy || !name.trim()}>{busy ? t.submitting : t.submit}</Button>
      </StickyActionBar>
    </form>
  </div>
}

/** 정보·사진 관리: photos, name and details, memorial settings (sheet) and deletion. */
function PetEdit({ pet, refresh }: { pet: Pet; refresh: () => void }) {
  const t = petCopy.edit
  const d = petCopy.details
  const router = useRouter()
  const today = seoulToday()
  const [name,setName] = useState(pet.name)
  const [breed,setBreed] = useState(pet.breed || "")
  const [sex,setSex] = useState<Sex | "">(pet.sex || "")
  const [birthDate,setBirthDate] = useState(pet.birthDate || "")
  const [adoptionDate,setAdoptionDate] = useState(pet.adoptionDate || "")
  const [traits,setTraits] = useState(pet.traits || "")
  const [notes,setNotes] = useState(pet.appearanceNotes || "")
  const fields = { name,breed,sex,birthDate,adoptionDate,traits,notes }
  const [savedFields,setSavedFields] = useState(JSON.stringify(fields))
  const { picked,add,forget } = usePicked(Math.max(0,3 - pet.photos.length))
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const [notice,setNotice] = useState("")
  const [memorialOpen,setMemorialOpen] = useState(false)
  const [leaving,setLeaving] = useState(false)
  const dirty = !leaving && (savedFields !== JSON.stringify(fields) || picked.length > 0)
  const leave = useUnsavedWarning(dirty)
  const remaining = Math.max(0,3 - pet.photos.length)
  const sexes: { value: Sex | ""; label: string }[] = [
    { value:"male", label:petCopy.sex.male }, { value:"female", label:petCopy.sex.female },
    { value:"unknown", label:petCopy.sex.unknown }, { value:"", label:d.sexNone },
  ]

  function choose(files: File[]) {
    setError(undefined)
    setNotice("")
    const problem = add(files)
    if (problem) setError(new Error(problem))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    setNotice("")
    setBusy(true)
    try {
      await Promise.all(picked.map(item => compress(item.file)))
      await api<Pet>("/pets/" + pet.id,"PATCH",petPayload(pet,{ name, breed, sex:sex || null, birthDate:birthDate || null,
        adoptionDate:adoptionDate || null, traits, appearanceNotes:notes }))
      setSavedFields(JSON.stringify(fields))
      await uploadAll(pet.id,picked,forget)
      setNotice(t.saved)
    } catch (saveError) {
      setError(saveError)
    } finally {
      refresh()
      setBusy(false)
    }
  }

  async function removePhoto(id: string, deleting: boolean) {
    if (!deleting && !window.confirm(t.photoDeleteConfirm)) return
    setBusy(true)
    setError(undefined)
    setNotice("")
    try {
      try { await api("/photos/" + id + (deleting ? "?cascade=true" : ""),"DELETE") }
      catch (deleteError) {
        if (!(deleteError instanceof ApiError) || deleteError.code !== "REFERENCED") throw deleteError
        if (!window.confirm(t.photoCascadeConfirm)) return
        await api("/photos/" + id + "?cascade=true","DELETE")
      }
      setNotice(t.photoDeleted)
    } catch (deleteError) {
      setError(deleteError)
    } finally {
      refresh()
      setBusy(false)
    }
  }

  async function removePet() {
    if (!pet.deleting && !window.confirm(t.deleteConfirm)) return
    setBusy(true)
    setError(undefined)
    try {
      setLeaving(true)
      await api("/pets/" + pet.id,"DELETE")
      router.replace("/")
    } catch (deleteError) {
      setLeaving(false)
      setError(deleteError)
      refresh()
      setBusy(false)
    }
  }

  const back = <Link href={"/pets/" + pet.id} className="back-link" onClick={event => { if (!leave()) event.preventDefault() }}>
    <ArrowLeft aria-hidden="true"/> {pet.name + " 프로필"}</Link>

  if (pet.deleting) return <div className="form-page pet-form">
    {back}
    <div className="page-heading"><div><h1>{t.title(pet.name)}</h1><p>{t.deleting}</p></div></div>
    {error ? <Failure error={error}/> : null}
    <StickyActionBar label="삭제">
      <Button variant="danger-confirm" disabled={busy} onClick={removePet}>{t.deleteRetry}</Button>
    </StickyActionBar>
  </div>

  return <div className={"form-page pet-form" + (isMemorial(pet) ? " memorial-mode" : "")}>
    {back}
    <div className="page-heading"><div><h1>{t.title(pet.name)}</h1><p>{t.description}</p></div></div>
    <form className="form-stack" onSubmit={save}>
      <fieldset className="field-group">
        <legend>{petCopy.register.photos} <span className="optional">{petCopy.register.photosHint}</span></legend>
        <p className="field-help">{petCopy.register.photosHelp}</p>
        <div className="photo-grid">
          {pet.photos.map((photo,i) => <div key={photo.id} className="photo-tile">
            {photo.url ? <Image src={photo.url} fill sizes="(max-width: 600px) 33vw, 200px" unoptimized alt={pet.name + " 사진 " + (i+1)}/> :
              <span>삭제 중</span>}
            <button className="icon-button photo-remove" type="button" aria-label={(photo.deleting ? "삭제 다시 시도 " : "사진 삭제 ") + (i+1)}
              title={photo.deleting ? "삭제 다시 시도" : "사진 삭제"} disabled={busy}
              onClick={() => removePhoto(photo.id,Boolean(photo.deleting))}><Trash2 aria-hidden="true"/></button>
          </div>)}
          <PickedTiles picked={picked} forget={forget} busy={busy}/>
          {picked.length < remaining && <label className="upload-tile">
            <ImagePlus aria-hidden="true"/><span>{petCopy.register.pickMore}</span>
            <PickInput disabled={busy} onFiles={choose} label={petCopy.register.pickLabel}/>
          </label>}
        </div>
      </fieldset>
      <Field className="pet-field" label={petCopy.register.name}>
        <input name="name" value={name} required maxLength={40} disabled={busy} onChange={event => setName(event.target.value)}/>
      </Field>
      <Field className="pet-field" label={d.breed} optional>
        <input name="breed" value={breed} maxLength={80} placeholder={d.breedPlaceholder} disabled={busy}
          onChange={event => setBreed(event.target.value)}/>
      </Field>
      <fieldset className="field-group">
        <legend>{d.sex} <span className="optional">선택</span></legend>
        <div className="chip-row pet-choice-chips" role="group" aria-label={d.sex}>
          {sexes.map(option => <Chip key={option.value || "none"} selected={sex === option.value} disabled={busy}
            onClick={() => setSex(option.value)}>{option.label}</Chip>)}
        </div>
      </fieldset>
      <Field className="pet-field" label={d.birthDate} optional help={d.dateHelp}>
        <input type="date" name="birthDate" value={birthDate} min="1950-01-01" max={today} disabled={busy}
          onChange={event => setBirthDate(event.target.value)}/>
      </Field>
      <Field className="pet-field" label={d.adoptionDate} optional help={d.dateHelp}>
        <input type="date" name="adoptionDate" value={adoptionDate} min={birthDate || "1950-01-01"} max={today} disabled={busy}
          onChange={event => setAdoptionDate(event.target.value)}/>
      </Field>
      <Field className="pet-field" label={d.traits} optional help="500자까지">
        <textarea name="traits" value={traits} rows={3} maxLength={500} placeholder={d.traitsPlaceholder} disabled={busy}
          onChange={event => setTraits(event.target.value)}/>
      </Field>
      <Field className="pet-field" label={d.notes} optional help="500자까지">
        <textarea name="appearanceNotes" value={notes} rows={3} maxLength={500} placeholder={d.notesPlaceholder} disabled={busy}
          onChange={event => setNotes(event.target.value)}/>
      </Field>
      <div className="section edit-extra">
        <button type="button" className="link-button" onClick={() => setMemorialOpen(true)} disabled={busy}>
          <Sunset aria-hidden="true"/><span><strong>{t.memorialRow}</strong><small>{t.memorialRowHelp}</small></span>
          <ChevronRight aria-hidden="true" className="link-chevron"/>
        </button>
        <Button variant="danger" onClick={removePet} disabled={busy}><Trash2 aria-hidden="true"/>{t.delete}</Button>
      </div>
      {error ? <Failure error={error}/> : null}
      <StickyActionBar label="저장">
        <p className="inline-notice" role="status">{notice}</p>
        <ButtonLink variant="secondary" href={"/pets/" + pet.id} onClick={event => { if (!leave()) event.preventDefault() }}>{t.cancel}</ButtonLink>
        <Button type="submit" disabled={busy || !name.trim()}>{busy ? t.saving : t.save}</Button>
      </StickyActionBar>
    </form>
    {memorialOpen && <MemorialSheet pet={pet} onClose={() => setMemorialOpen(false)} onSaved={refresh}/>}
  </div>
}
