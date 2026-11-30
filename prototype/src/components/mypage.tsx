"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowRight, BookOpen, Download, FileText, HardDrive, Info, Mail, Pencil, Plus, RotateCcw, Shield, ShieldCheck, Tag,
} from "lucide-react"
import { useState } from "react"
import type { Pet, Profile } from "@/lib/contracts"
import { accountCopy } from "@/copy/account"
import { api, useData } from "./client"
import { Avatar, Badge, Button, Card, Failure, Loading } from "./ui"
import { SignOutButton } from "./shell"
import { longDate } from "./account-common"

const copy = accountCopy.my
const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + "MB"

export function MyPage() {
  const me = useData<Profile>("/me")
  const pets = useData<Pet[]>("/pets")
  if (me.error) return <div className="form-page"><Failure error={me.error} retry={me.refresh}/></div>
  if (!me.data) return <Loading/>
  return <Account profile={me.data} pets={pets.data} petsError={pets.error} retryPets={pets.refresh} refresh={me.refresh}/>
}

function Account({ profile, pets, petsError, retryPets, refresh }: {
  profile: Profile; pets?: Pet[]; petsError?: unknown; retryPets: () => void; refresh: () => void
}) {
  const router = useRouter()
  const [error,setError] = useState<unknown>()
  async function restartOnboarding() {
    setError(undefined)
    await api("/me","PATCH",{ onboarded:false }).then(() => router.push("/onboarding"),setError)
  }
  const used = profile.storageLimit ? Math.min(100,Math.round(profile.storageBytes / profile.storageLimit * 100)) : 0
  return <div className="form-page account-page my-page">
    <h1 className="sr-only">{copy.title}</h1>
    <ProfileCard profile={profile} refresh={refresh}/>

    <section className="section account-section" aria-labelledby="my-pets">
      <h2 id="my-pets" className="account-section-title">{copy.petsTitle}</h2>
      {petsError ? <Failure error={petsError} retry={retryPets}/> : !pets ? <Loading/> : <ul className="pet-avatar-row">
        {pets.map(pet => <li key={pet.id}><Link href={"/pets/" + pet.id} className="pet-avatar-link">
          <Avatar size="lg" name={pet.name} src={pet.representative?.url || pet.photos.find(photo => photo.url)?.url} alt=""
            memorial={pet.lifeStatus === "deceased"}/>
          <span className="pet-avatar-name">{pet.name}</span>
          {pet.deleting && <small>{copy.deleting}</small>}
        </Link></li>)}
        <li><Link href="/pets/new" className="pet-avatar-link" aria-label={copy.addPetLabel}>
          <span className="avatar avatar-lg pet-avatar-add" aria-hidden="true"><Plus/></span>
          <span className="pet-avatar-name">{copy.addPet}</span>
        </Link></li>
      </ul>}
      {pets && !pets.length && <p className="field-help">{copy.petsEmpty}</p>}
    </section>

    <section className="section account-section" aria-labelledby="my-settings">
      <h2 id="my-settings" className="account-section-title">{copy.settingsTitle}</h2>
      <ul className="link-list account-list">
        <li><Link href="/settings/privacy"><ShieldCheck aria-hidden="true"/><span className="account-list-text">{copy.privacy}</span><ArrowRight aria-hidden="true"/></Link></li>
        <li><Link href="/settings/export"><Download aria-hidden="true"/><span className="account-list-text">{copy.export}</span><ArrowRight aria-hidden="true"/></Link></li>
        <li className="storage-row">
          <HardDrive aria-hidden="true"/>
          <div className="meter">
            <div className="meter-label"><span id="storage-label">{copy.storage}</span>
              <span>{copy.storageUsage(megabytes(profile.storageBytes),megabytes(profile.storageLimit))}</span></div>
            <div className="meter-track" role="progressbar" aria-labelledby="storage-label" aria-valuemin={0} aria-valuemax={100}
              aria-valuenow={used} aria-valuetext={used + "% 사용"}><span style={{ width:used + "%" }}/></div>
          </div>
        </li>
        <li><button type="button" className="link-button" onClick={restartOnboarding}><RotateCcw aria-hidden="true"/>
          <span className="account-list-text">{copy.onboarding}</span><ArrowRight aria-hidden="true"/></button></li>
        {profile.adminRole && <li><Link href="/admin"><Shield aria-hidden="true"/>
          <span className="account-list-text">{copy.admin(profile.adminRole)}</span><ArrowRight aria-hidden="true"/></Link></li>}
      </ul>
      {error ? <Failure error={error}/> : null}
    </section>

    <section className="section account-section" aria-labelledby="my-info">
      <h2 id="my-info" className="account-section-title">{copy.infoTitle}</h2>
      <ul className="link-list account-list">
        <li><Link href="/help"><BookOpen aria-hidden="true"/><span className="account-list-text">{copy.help}</span><ArrowRight aria-hidden="true"/></Link></li>
        <li><Link href="/help#contact"><Mail aria-hidden="true"/><span className="account-list-text">{copy.contact}</span><ArrowRight aria-hidden="true"/></Link></li>
        <li><Link href="/terms"><FileText aria-hidden="true"/><span className="account-list-text">{copy.terms}</span><ArrowRight aria-hidden="true"/></Link></li>
        <li><Link href="/privacy-policy"><Info aria-hidden="true"/><strong className="account-list-text">{copy.privacyPolicy}</strong><ArrowRight aria-hidden="true"/></Link></li>
        <li className="version-row"><Tag aria-hidden="true"/><span className="account-list-text">{copy.versionLabel}</span>
          <span className="version-value">{accountCopy.version}</span></li>
      </ul>
    </section>

    <div className="account-signout">
      <SignOutButton/>
      <Link href="/settings/delete-account" className="account-delete-link">{copy.deleteAccount}</Link>
    </div>
  </div>
}

function ProfileCard({ profile, refresh }: { profile: Profile; refresh: () => void }) {
  const [editing,setEditing] = useState(false)
  const [name,setName] = useState(profile.displayName || "")
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState("")
  const [error,setError] = useState<unknown>()
  const shown = profile.displayName || ""
  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await api("/me","PATCH",{ displayName:name.trim() })
      setNotice(copy.saved)
      setEditing(false)
      refresh()
    } catch (saveError) { setError(saveError) }
    finally { setBusy(false) }
  }
  function cancel() {
    setName(shown)
    setError(undefined)
    setEditing(false)
    requestAnimationFrame(() => document.getElementById("edit-name")?.focus())
  }
  return <Card as="section" className="profile-card" aria-label={copy.profileLabel}>
    <Avatar size="lg" name={shown || profile.email || ""} alt=""/>
    <div className="profile-body">
      {editing ? <form className="profile-name-form" onSubmit={save}>
        <label htmlFor="display-name" className="sr-only">{copy.nameLabel}</label>
        <input id="display-name" value={name} maxLength={40} autoFocus disabled={busy} aria-describedby="display-name-help"
          onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); cancel() } }}/>
        <p id="display-name-help" className="field-help">{copy.nameHelp}</p>
        {error ? <Failure error={error}/> : null}
        <div className="button-row">
          <Button type="submit" disabled={busy}>{busy ? copy.saving : copy.save}</Button>
          <Button variant="ghost" onClick={cancel} disabled={busy}>{copy.cancel}</Button>
        </div>
      </form> : <button type="button" id="edit-name" className="profile-name" onClick={() => { setNotice(""); setName(shown); setEditing(true) }}
        aria-label={copy.editName + (shown ? " · 지금 " + shown : "")}>
        <span className={shown ? undefined : "profile-name-empty"}>{shown || copy.nameFallback}</span><Pencil aria-hidden="true"/>
      </button>}
      <p className="profile-meta">
        {profile.demo ? <Badge>{copy.demoAccount}</Badge> : <span className="profile-email">{profile.email}</span>}
        <span>{copy.joined(longDate(profile.createdAt))}</span>
      </p>
      <p className="inline-notice" role="status">{notice}</p>
    </div>
  </Card>
}
