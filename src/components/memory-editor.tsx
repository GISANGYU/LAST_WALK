"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowDown, ArrowLeft, ArrowUp, Camera, Lock, Save, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { seoulToday, type Memory, type MemoryMedia, type Pet } from "@/lib/contracts"
import { api, useData } from "./client"
import { compress, photoTypes } from "./photo-compress"
import { Empty, Failure, Loading, PetFilter, useUnsavedWarning } from "./ui"

type Item = { key: string; mediaId?: string; url: string; file?: File; failed?: boolean }
const maxPhotos = 5

export function MemoryEditor({ id, petId }: { id?: string; petId?: string }) {
  const pets = useData<Pet[]>("/pets")
  const existing = useData<Memory>(id ? "/memories/" + id : null)
  if (pets.error) return <Failure error={pets.error} retry={pets.refresh}/>
  if (id && existing.error) return <Failure error={existing.error} retry={existing.refresh}/>
  if (!pets.data || (id && !existing.data)) return <Loading/>
  const available = pets.data.filter(pet => !pet.deleting)
  if (!available.length) return <Empty title="먼저 반려동물을 등록해 주세요"><Link className="button button-soft" href="/pets/new">반려동물 등록</Link></Empty>
  return <Form pets={available} memory={id ? existing.data : undefined}
    initialPet={available.some(pet => pet.id === petId) ? petId! : available[0].id} key={id || "new"}/>
}

function Form({ pets, memory, initialPet }: { pets: Pet[]; memory?: Memory; initialPet: string }) {
  const router = useRouter()
  const [memoryId,setMemoryId] = useState(memory?.id)
  const [version,setVersion] = useState(memory?.version || 1)
  const [petId,setPetId] = useState(memory?.petId || initialPet)
  const [title,setTitle] = useState(memory?.title || "")
  const [body,setBody] = useState(memory?.body || "")
  const [unknownDate,setUnknownDate] = useState(memory ? !memory.eventDate : false)
  const [eventDate,setEventDate] = useState(memory?.eventDate || seoulToday())
  const [items,setItems] = useState<Item[]>(memory?.media.map((media: MemoryMedia) => ({ key:media.id, mediaId:media.id, url:media.thumbUrl })) || [])
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const [done,setDone] = useState(false)
  const objectUrls = useRef(new Set<string>())
  const [initial] = useState(() => JSON.stringify({ title, body, unknownDate, eventDate, petId, media:items.map(item => item.key) }))
  const dirty = !done && initial !== JSON.stringify({ title, body, unknownDate, eventDate, petId, media:items.map(item => item.key) })
  const leave = useUnsavedWarning(dirty)
  useEffect(() => {
    const urls = objectUrls.current
    return () => { for (const url of urls) URL.revokeObjectURL(url) }
  },[])

  function choose(files: File[]) {
    setError(undefined)
    if (items.length + files.length > maxPhotos) return setError(new Error("사진은 추억 하나에 5장까지 담을 수 있어요."))
    if (files.some(file => !photoTypes.includes(file.type) || file.size > 8 * 1024 * 1024)) {
      return setError(new Error("8MB 이하의 JPEG, PNG 또는 WebP 사진을 선택해 주세요."))
    }
    setItems([...items,...files.map(file => {
      const url = URL.createObjectURL(file)
      objectUrls.current.add(url)
      return { key:url, url, file }
    })])
  }
  function move(index: number, offset: number) {
    const next = [...items]
    const [item] = next.splice(index,1)
    next.splice(index + offset,0,item)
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
    if (!body.trim() && !items.length) return setError(new Error("본문이나 사진 중 하나는 꼭 남겨 주세요."))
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
      for (const [index,item] of uploaded.entries()) {
        if (item.mediaId) continue
        try {
          const data = new FormData()
          data.set("file",await compress(item.file!),"photo")
          const media = await api<MemoryMedia>("/memories/" + target + "/media","POST",data)
          uploaded[index] = { ...item, mediaId:media.id, failed:false }
        } catch (uploadError) {
          uploaded[index] = { ...item, failed:true }
          setItems(uploaded)
          throw uploadError
        }
      }
      setItems(uploaded)
      const saved = await api<Memory>("/memories/" + target,"PATCH",{ version:currentVersion, title, body, eventDate:date,
        mediaIds:uploaded.map(item => item.mediaId!) })
      setVersion(saved.version)
      setDone(true)
      router.replace("/memories/" + saved.id)
    } catch (saveError) {
      setError(saveError)
      setBusy(false)
    }
  }

  const back = memory ? "/memories/" + memory.id : "/memories"
  return <div className="form-page">
    <Link href={back} className="back-link" onClick={event => { if (!leave()) event.preventDefault() }}><ArrowLeft size={17}/> {memory ? "추억으로" : "추억"}</Link>
    <div className="page-heading"><div><h1>{memory ? "추억 수정" : "추억 남기기"}</h1>
      <p className="privacy-line"><Lock size={14} aria-hidden="true"/> 비공개로 저장되며 AI 생성에 사용되지 않아요.</p></div></div>
    <form className="panel form-stack" onSubmit={save}>
      {memory ? <p className="field-help">{memory.petName}의 추억</p> :
        <PetFilter pets={pets} value={petId} onChange={setPetId} label="함께한 반려동물" all={null}/>}
      <label>제목<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={80} disabled={busy}
        placeholder="예: 처음 함께 간 공원"/></label>
      <div className="field-grid">
        <label>날짜<input type="date" value={eventDate} max={seoulToday()} min="1950-01-01" disabled={busy || unknownDate}
          required={!unknownDate} onChange={event => setEventDate(event.target.value)}/></label>
        <label className="checkbox-label align-end"><input type="checkbox" checked={unknownDate} disabled={busy}
          onChange={event => setUnknownDate(event.target.checked)}/> 날짜를 정확히 몰라요</label>
      </div>
      <label>내용 <span className="optional">선택 · 3000자</span><textarea rows={6} maxLength={3000} value={body} disabled={busy}
        onChange={event => setBody(event.target.value)}/></label>
      <fieldset className="field-group"><legend>사진 <span className="optional">0~5장 · 순서대로 보여요</span></legend>
        <div className="photo-grid">
          {items.map((item,index) => <div key={item.key} className={"photo-tile" + (item.failed ? " upload-failed" : "")}>
            <Image src={item.url} fill unoptimized sizes="(max-width: 600px) 33vw, 200px" alt={"추억 사진 " + (index+1) + (item.failed ? " 업로드 실패" : "")}/>
            <div className="tile-actions">
              <button type="button" className="icon-button" aria-label={"사진 " + (index+1) + " 앞으로"} disabled={busy || index === 0}
                onClick={() => move(index,-1)}><ArrowUp size={15}/></button>
              <button type="button" className="icon-button" aria-label={"사진 " + (index+1) + " 뒤로"} disabled={busy || index === items.length - 1}
                onClick={() => move(index,1)}><ArrowDown size={15}/></button>
              <button type="button" className="icon-button" aria-label={"사진 " + (index+1) + " 빼기"} disabled={busy}
                onClick={() => drop(item)}><X size={15}/></button>
            </div>
          </div>)}
          {items.length < maxPhotos && <label className="upload-tile"><Camera size={23} aria-hidden="true"/><span>사진 추가</span>
            <input type="file" aria-label="추억 사진 선택" accept={photoTypes.join(",")} multiple disabled={busy}
              onChange={event => { choose(Array.from(event.target.files || [])); event.target.value = "" }}/></label>}
        </div>
        {items.some(item => item.failed) && <p className="field-help">표시된 사진을 올리지 못했어요. 다시 저장하거나 사진을 빼 주세요. 기존 기록은 그대로 유지돼요.</p>}
      </fieldset>
      {error ? <Failure error={error}/> : null}
      <div className="button-row"><button className="button" disabled={busy}><Save size={17}/> {busy ? "저장 중…" : "추억 저장"}</button></div>
    </form>
  </div>
}
