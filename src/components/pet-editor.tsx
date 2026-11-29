"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, Camera, Plus, Trash2, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { seoulToday, type LifeStatus, type Pet, type Sex } from "@/lib/contracts"
import { api, ApiError, useData } from "./client"
import { Failure, Loading, useUnsavedWarning } from "./ui"
import { compress, photoTypes as types, type Picked } from "./photo-compress"

export function PetEditor({ id }: { id?: string }) {
  return id ? <ExistingPet id={id} key={id}/> : <PetForm/>
}

function ExistingPet({ id }: { id: string }) {
  const data = useData<Pet>("/pets/" + id)
  if (data.error) return <div className="form-page"><Failure error={data.error} retry={data.refresh}/></div>
  if (!data.data) return <Loading/>
  return <PetForm pet={data.data} refresh={data.refresh}/>
}

function PetForm({ pet, refresh }: { pet?: Pet; refresh?: () => void }) {
  const router = useRouter()
  const [createdId,setCreatedId] = useState<string>()
  const id = pet?.id || createdId
  const [name,setName] = useState(pet?.name || "")
  const [breed,setBreed] = useState(pet?.breed || "")
  const [traits,setTraits] = useState(pet?.traits || "")
  const [birthDate,setBirthDate] = useState(pet?.birthDate || "")
  const [adoptionDate,setAdoptionDate] = useState(pet?.adoptionDate || "")
  const [lifeStatus,setLifeStatus] = useState<LifeStatus>(pet?.lifeStatus || "undisclosed")
  const [memorialDate,setMemorialDate] = useState(pet?.memorialDate || "")
  const [sex,setSex] = useState<Sex | "">(pet?.sex || "")
  const [appearanceNotes,setAppearanceNotes] = useState(pet?.appearanceNotes || "")
  const fields = { name,breed,traits,birthDate,adoptionDate,lifeStatus,
    memorialDate:lifeStatus === "deceased" ? memorialDate : "",sex,appearanceNotes }
  const [savedFields,setSavedFields] = useState(JSON.stringify(fields))
  const [selected,setSelected] = useState<Picked[]>([])
  const previews = useRef(new Set<string>())
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const [notice,setNotice] = useState("")
  const [saved,setSaved] = useState(false)
  const dirty = !saved && (savedFields !== JSON.stringify(fields) || selected.length > 0)
  const leave = useUnsavedWarning(dirty)
  const today = seoulToday()
  const [uploaded,setUploaded] = useState(0)
  const remaining = Math.max(0,3 - (pet?.photos.length ?? uploaded))
  const retryPetDelete = pet?.deleting
  useEffect(() => {
    const urls = previews.current
    return () => { for (const url of urls) URL.revokeObjectURL(url) }
  },[])

  function choose(files: File[]) {
    if (!files.length) return
    setError(undefined)
    setNotice("")
    if (files.length + selected.length > remaining) {
      setError(new Error("등록할 수 있는 사진 수를 초과했어요."))
      return
    }
    if (files.some(file => !types.includes(file.type) || file.size > 8 * 1024 * 1024)) {
      setError(new Error("8MB 이하의 JPEG, PNG 또는 WebP 사진을 선택해 주세요."))
      return
    }
    setSelected([...selected,...files.map(file => {
      const url = URL.createObjectURL(file)
      previews.current.add(url)
      return { file,url }
    })])
  }

  function forget(item: Picked) {
    URL.revokeObjectURL(item.url)
    previews.current.delete(item.url)
    setSelected(previous => previous.filter(file => file.url !== item.url))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    setNotice("")
    setBusy(true)
    try {
      const prepared = await Promise.all(selected.map(async item => ({ item, blob:await compress(item.file) })))
      const record = await api<Pet>(id ? "/pets/" + id : "/pets",id ? "PATCH" : "POST",fields)
      setCreatedId(record.id)
      setSavedFields(JSON.stringify(fields))
      for (const { item,blob } of prepared) {
        const data = new FormData()
        data.set("file",blob,"photo")
        await api("/pets/" + record.id + "/photos","POST",data)
        setUploaded(value => value + 1)
        forget(item)
      }
      if (!pet) { setSaved(true); router.replace("/pets/" + record.id) }
      else setNotice("저장했어요.")
    } catch (error) {
      setError(error)
    } finally {
      refresh?.()
      setBusy(false)
    }
  }

  async function removePhoto(id: string, deleting: boolean) {
    if (!deleting && !window.confirm("이 사진을 삭제할까요?")) return
    setBusy(true)
    setError(undefined)
    setNotice("")
    try {
      try { await api("/photos/" + id + (deleting ? "?cascade=true" : ""),"DELETE") }
      catch (error) {
        if (!(error instanceof ApiError) || error.code !== "REFERENCED") throw error
        if (!window.confirm("이 사진으로 만든 모든 결과와 평가도 함께 삭제할까요?")) return
        await api("/photos/" + id + "?cascade=true","DELETE")
      }
      setNotice("사진을 삭제했어요.")
    } catch (error) {
      setError(error)
    } finally {
      refresh?.()
      setBusy(false)
    }
  }

  async function removePet() {
    if (!id || (!retryPetDelete && !window.confirm("반려동물과 모든 사진, 생성 결과를 삭제할까요?"))) return
    setBusy(true)
    setError(undefined)
    try {
      await api("/pets/" + id,"DELETE")
      router.replace("/")
    } catch (error) {
      setError(error)
      refresh?.()
      setBusy(false)
    }
  }

  return <div className="form-page">
    <Link href={pet ? "/pets/" + pet.id : "/"} className="back-link" onClick={event => { if (!leave()) event.preventDefault() }}>
      <ArrowLeft size={17}/> {pet ? pet.name + " 프로필" : "홈"}</Link>
    <div className="page-heading"><div><h1>{pet ? pet.name + " 정보 수정" : "반려동물 등록"}</h1>
      <p>{retryPetDelete ? "삭제할 항목을 정리하고 있어요." : "우리 아이의 이름과 모습이 잘 담긴 사진을 등록해 주세요."}</p></div>
      {pet && !retryPetDelete && <Link className="button" href={"/create/" + pet.id}>캐릭터 만들기 <ArrowRight size={17}/></Link>}
    </div>
    {retryPetDelete ? <section className="panel form-stack">
      {error ? <Failure error={error}/> : null}
      <button type="button" className="button button-danger" disabled={busy} onClick={removePet}>삭제 다시 시도</button>
    </section> : <form className="panel form-stack" onSubmit={save}>
      <div className="field-grid"><label>이름<input name="name" value={name}
        onChange={event => setName(event.target.value)} required maxLength={40} disabled={busy}/></label>
      <label>견종 <span className="optional">선택</span><input name="breed" value={breed}
        onChange={event => setBreed(event.target.value)} maxLength={80} disabled={busy}/></label></div>
      <div className="field-grid">
        <label>생일 <span className="optional">선택</span><input type="date" name="birthDate" value={birthDate} max={today}
          min="1950-01-01" onChange={event => setBirthDate(event.target.value)} disabled={busy}/></label>
        <label>가족이 된 날 <span className="optional">선택</span><input type="date" name="adoptionDate" value={adoptionDate} max={today}
          min={birthDate || "1950-01-01"} onChange={event => setAdoptionDate(event.target.value)} disabled={busy}/></label>
        <label>성별 <span className="optional">선택</span><select name="sex" value={sex} disabled={busy}
          onChange={event => setSex(event.target.value as Sex | "")}>
          <option value="">선택 안 함</option><option value="male">남아</option><option value="female">여아</option><option value="unknown">모름</option>
        </select></label>
        <label>지금의 상태 <span className="optional">선택</span><select name="lifeStatus" value={lifeStatus} disabled={busy}
          onChange={event => setLifeStatus(event.target.value as LifeStatus)}>
          <option value="undisclosed">밝히지 않음</option><option value="living">함께 지내는 중</option><option value="deceased">무지개다리를 건넜어요</option>
        </select></label>
        {lifeStatus === "deceased" && <label>기억하는 날 <span className="optional">선택</span><input type="date" name="memorialDate"
          value={memorialDate} max={today} min="1950-01-01" onChange={event => setMemorialDate(event.target.value)} disabled={busy}/></label>}
      </div>
      <label>외형 특징 <span className="optional">선택 · 500자</span><textarea name="traits" value={traits}
        onChange={event => setTraits(event.target.value)} rows={3} maxLength={500} disabled={busy}
        placeholder="예: 왼쪽 귀가 접혀 있고 가슴에 흰 무늬가 있어요."/></label>
      <label>성격·습관 메모 <span className="optional">선택 · 500자</span><textarea name="appearanceNotes" value={appearanceNotes}
        onChange={event => setAppearanceNotes(event.target.value)} rows={3} maxLength={500} disabled={busy}
        placeholder="예: 산책 전에 꼬리를 크게 흔들어요."/></label>
      <fieldset className="field-group"><legend>원본 사진 <span className="optional">최대 3장</span></legend>
        <p className="field-help">JPEG, PNG, WebP · 장당 최대 8MB. 강아지가 한 마리만 나오고 사람 얼굴이 없는 사진을 골라 주세요.</p>
        <div className="photo-grid">
          {pet?.photos.map((photo,i) => <div key={photo.id} className="photo-tile">
            {photo.url ? <Image src={photo.url} fill sizes="(max-width: 600px) 33vw, 200px" unoptimized alt={"등록한 사진 " + (i+1)}/> : <span>삭제 중</span>}
            <button className="icon-button photo-remove" type="button" aria-label={(photo.deleting ? "삭제 다시 시도 " : "사진 삭제 ") + (i+1)}
              title={photo.deleting ? "삭제 다시 시도" : "사진 삭제"} disabled={busy} onClick={() => removePhoto(photo.id,Boolean(photo.deleting))}><Trash2 size={16}/></button>
          </div>)}
          {selected.map(item => <div key={item.url} className="photo-tile">
            <Image src={item.url} fill sizes="(max-width: 600px) 33vw, 200px" unoptimized alt={item.file.name + " 미리보기"}/>
            <button className="icon-button photo-remove" type="button" aria-label={item.file.name + " 선택 취소"}
              disabled={busy} onClick={() => forget(item)}><X size={16}/></button>
          </div>)}
          {selected.length < remaining && <label className="upload-tile">
            <Camera size={23} aria-hidden="true"/><span>사진 선택</span>
            <input type="file" aria-label="원본 사진 선택" accept={types.join(",")} multiple disabled={busy}
              onChange={event => { choose(Array.from(event.target.files || [])); event.target.value = "" }}/>
          </label>}
        </div>
      </fieldset>
      {error ? <Failure error={error}/> : null}
      <p className="inline-notice" role="status">{notice}</p>
      <div className="button-row">
        <button className="button" disabled={busy}>{busy ? "저장 중…" : id ? "저장" : "반려동물 등록"} <Plus size={18}/></button>
        {id && <button type="button" className="button button-danger button-quiet" disabled={busy} onClick={removePet}><Trash2 size={17}/> 반려동물 삭제</button>}
      </div>
    </form>}
  </div>
}
