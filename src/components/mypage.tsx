"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight, PawPrint, RotateCcw, Shield, ShieldCheck } from "lucide-react"
import { useState } from "react"
import type { Pet, Profile } from "@/lib/contracts"
import { api, formatDate, useData } from "./client"
import { Failure, Loading } from "./ui"
import { SignOutButton } from "./shell"

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + "MB"

export function MyPage() {
  const me = useData<Profile>("/me")
  const pets = useData<Pet[]>("/pets")
  if (me.error) return <div className="form-page"><Failure error={me.error} retry={me.refresh}/></div>
  if (!me.data) return <Loading/>
  return <Account profile={me.data} pets={pets.data} refresh={me.refresh} key={me.data.displayName || ""}/>
}

function Account({ profile, pets, refresh }: { profile: Profile; pets?: Pet[]; refresh: () => void }) {
  const router = useRouter()
  const [name,setName] = useState(profile.displayName || "")
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState("")
  const [error,setError] = useState<unknown>()
  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await api("/me","PATCH",{ displayName:name })
      setNotice("저장했어요.")
      refresh()
    } catch (saveError) { setError(saveError) }
    finally { setBusy(false) }
  }
  async function restartOnboarding() {
    await api("/me","PATCH",{ onboarded:false }).then(() => router.push("/onboarding"),setError)
  }
  const used = Math.min(100,Math.round(profile.storageBytes / profile.storageLimit * 100))
  return <div className="form-page">
    <div className="page-heading"><div><h1>마이</h1><p>{profile.demo ? "로컬 체험 계정" : profile.email} · {formatDate(profile.createdAt)} 가입</p></div></div>
    <form className="panel form-stack" onSubmit={save}>
      <h2>계정 정보</h2>
      <label>표시 이름 <span className="optional">선택</span><input value={name} maxLength={40} onChange={event => setName(event.target.value)} disabled={busy}/></label>
      <div className="meter" role="group" aria-label="사진 저장 공간">
        <div className="meter-label"><span>사진 저장 공간</span><span>{megabytes(profile.storageBytes)} / {megabytes(profile.storageLimit)}</span></div>
        <div className="meter-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={used} aria-label="사용량"><span style={{ width:used + "%" }}/></div>
      </div>
      {error ? <Failure error={error}/> : null}
      <div className="button-row"><button className="button button-soft" disabled={busy}>저장</button>
        <span className="inline-notice" role="status">{notice}</span></div>
    </form>
    <section className="panel form-stack settings-list">
      <h2>반려동물 관리</h2>
      {!pets ? <Loading/> : pets.length ? <ul className="link-list">{pets.map(pet => <li key={pet.id}>
        <Link href={"/pets/" + pet.id}><PawPrint size={18} aria-hidden="true"/> {pet.name}{pet.deleting ? " (삭제 중)" : ""} <ArrowRight size={16}/></Link></li>)}</ul> :
        <p className="field-help">등록한 반려동물이 없어요.</p>}
      <Link className="text-button" href="/pets/new">반려동물 등록 <ArrowRight size={16}/></Link>
    </section>
    <section className="panel form-stack settings-list">
      <h2>설정</h2>
      <ul className="link-list">
        <li><Link href="/settings/privacy"><ShieldCheck size={18} aria-hidden="true"/> 개인정보 · 동의 · 내보내기 · 계정 삭제 <ArrowRight size={16}/></Link></li>
        <li><button type="button" className="link-button" onClick={restartOnboarding}><RotateCcw size={18} aria-hidden="true"/> 시작 안내 다시 보기</button></li>
        {profile.adminRole && <li><Link href="/admin"><Shield size={18} aria-hidden="true"/> 관리자 ({profile.adminRole === "owner" ? "소유자" : "운영자"}) <ArrowRight size={16}/></Link></li>}
      </ul>
    </section>
    {/* W0: 헤더에서 옮겨 온 로그아웃. W5에서 마이 재구성 시 위치 조정 */}
    <div className="settings-list"><SignOutButton/></div>
  </div>
}
