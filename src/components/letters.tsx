"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Lock, Pencil, Save, Trash2 } from "lucide-react"
import { useState } from "react"
import { seoulToday, type Letter, type Pet } from "@/lib/contracts"
import { api, formatDay, useData } from "./client"
import { Empty, Failure, Loading, PetFilter, useUnsavedWarning } from "./ui"

export function LetterPage({ id, petId }: { id?: string; petId?: string }) {
  const pets = useData<Pet[]>(id ? null : "/pets")
  const letter = useData<Letter>(id ? "/letters/" + id : null)
  if (letter.error) return <div className="form-page"><Failure error={letter.error} retry={letter.refresh}/></div>
  if (pets.error) return <div className="form-page"><Failure error={pets.error} retry={pets.refresh}/></div>
  if (id) return letter.data ? <LetterView letter={letter.data} refresh={letter.refresh} key={letter.data.version}/> : <Loading/>
  if (!pets.data) return <Loading/>
  const available = pets.data.filter(pet => !pet.deleting)
  if (!available.length) return <Empty title="먼저 반려동물을 등록해 주세요"><Link className="button button-soft" href="/pets/new">반려동물 등록</Link></Empty>
  return <LetterForm pets={available} initialPet={available.some(pet => pet.id === petId) ? petId! : available[0].id}/>
}

function LetterView({ letter, refresh }: { letter: Letter; refresh: () => void }) {
  const router = useRouter()
  const [editing,setEditing] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  if (editing) return <LetterForm letter={letter} onDone={() => { setEditing(false); refresh() }}/>
  async function remove() {
    if (!window.confirm("이 편지를 삭제할까요? 삭제한 편지는 되돌릴 수 없어요.")) return
    setBusy(true)
    try {
      await api("/letters/" + letter.id,"DELETE")
      router.replace("/memories?tab=letters")
    } catch (removeError) {
      setError(removeError)
      setBusy(false)
    }
  }
  return <div className="form-page">
    <Link href="/memories?tab=letters" className="back-link"><ArrowLeft size={17}/> 편지 목록</Link>
    <article className="panel letter-paper">
      <p className="studio-label">{letter.petName}에게 · {formatDay(letter.writtenOn)}</p>
      <h1>{letter.title}</h1>
      <p className="pre-wrap letter-body">{letter.body}</p>
      <p className="privacy-line"><Lock size={14} aria-hidden="true"/> 나만 볼 수 있는 편지예요. 답장은 생성되지 않아요.</p>
    </article>
    {error ? <Failure error={error}/> : null}
    <div className="button-row result-actions">
      <button type="button" className="button button-quiet" onClick={() => setEditing(true)}><Pencil size={16}/> 수정</button>
      <button type="button" className="button button-quiet button-danger" disabled={busy} onClick={remove}><Trash2 size={16}/> 삭제</button>
    </div>
  </div>
}

function LetterForm({ pets, initialPet, letter, onDone }: { pets?: Pet[]; initialPet?: string; letter?: Letter; onDone?: () => void }) {
  const router = useRouter()
  const [petId,setPetId] = useState(letter?.petId || initialPet || "")
  const [title,setTitle] = useState(letter?.title || "")
  const [body,setBody] = useState(letter?.body || "")
  const [writtenOn,setWrittenOn] = useState(letter?.writtenOn || seoulToday())
  const [busy,setBusy] = useState(false)
  const [done,setDone] = useState(false)
  const [error,setError] = useState<unknown>()
  const dirty = !done && (title !== (letter?.title || "") || body !== (letter?.body || ""))
  const leave = useUnsavedWarning(dirty)
  async function save(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    if (!body.trim()) return setError(new Error("편지 내용을 적어 주세요."))
    setBusy(true)
    try {
      const saved = letter ? await api<Letter>("/letters/" + letter.id,"PATCH",{ version:letter.version, title, body, writtenOn })
        : await api<Letter>("/letters","POST",{ petId, title, body, writtenOn })
      setDone(true)
      if (onDone) onDone()
      else router.replace("/letters/" + saved.id)
    } catch (saveError) {
      setError(saveError)
      setBusy(false)
    }
  }
  function cancel() {
    if (!leave()) return
    if (onDone) onDone()
    else router.push("/memories?tab=letters")
  }
  return <div className="form-page">
    <div className="page-heading"><div><h1>{letter ? "편지 수정" : "편지 쓰기"}</h1>
      <p className="privacy-line"><Lock size={14} aria-hidden="true"/> 비공개로 저장돼요. 실제 반려동물의 답장을 만들지 않으며 AI로 전송하지 않아요.</p></div></div>
    <form className="panel form-stack" onSubmit={save}>
      {pets && <PetFilter pets={pets} value={petId} onChange={setPetId} label="받는 반려동물" all={null}/>}
      <div className="field-grid">
        <label>제목<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={80} disabled={busy}/></label>
        <label>작성일<input type="date" value={writtenOn} max={seoulToday()} min="1950-01-01" required disabled={busy}
          onChange={event => setWrittenOn(event.target.value)}/></label>
      </div>
      <label>편지 <span className="optional">5000자</span><textarea rows={10} maxLength={5000} value={body} required disabled={busy}
        onChange={event => setBody(event.target.value)}/></label>
      {error ? <Failure error={error}/> : null}
      <div className="button-row">
        <button className="button" disabled={busy}><Save size={17}/> {busy ? "저장 중…" : "편지 저장"}</button>
        <button type="button" className="button button-quiet" disabled={busy} onClick={cancel}>취소</button>
      </div>
    </form>
  </div>
}
