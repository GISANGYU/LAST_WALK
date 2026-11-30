"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useState } from "react"
import { ArrowLeft, ArrowRight, BookHeart, Camera, Mail, Pencil, Sparkles, Star, Sunset, UserRoundPen } from "lucide-react"
import type { HistoryPage, LetterPage, MemoryPage, Pet } from "@/lib/contracts"
import { illustrations } from "@/lib/assets"
import { petCopy } from "@/copy/home"
import { formatDay, useData, useStoredValue } from "./client"
import { artOf } from "./asset-image"
import { GenerationCard, MemoryTile } from "./dashboard"
import { MemorialSheet, PetDetailsSheet } from "./pet-sheets"
import { ageLine, daysLine, isMemorial, petImage, selectedPetKey } from "./pet-utils"
import { Avatar, Badge, Button, ButtonLink, EmptyState, Failure, Loading, Segmented } from "./ui"

type Tab = "memories" | "letters" | "characters" | "info"
type SheetName = "details" | "memorial" | null
const t = petCopy.profile

export function PetProfile({ id }: { id: string }) {
  const data = useData<Pet>("/pets/" + id)
  const [, setSelected] = useStoredValue("local",selectedPetKey)
  // Visiting a profile makes it the current pet for Home and the header switcher.
  useEffect(() => { if (data.data && !data.data.deleting) setSelected(data.data.id) },[data.data,setSelected])
  if (data.error) return <div className="form-page"><Failure error={data.error} retry={data.refresh}/></div>
  if (!data.data) return <Loading/>
  const pet = data.data
  if (pet.deleting) return <div className="form-page"><EmptyState title={t.deletingTitle}
    action={<ButtonLink variant="danger-confirm" href={"/pets/" + pet.id + "/edit"}>{t.deletingAction}</ButtonLink>}/></div>
  return <Profile pet={pet} refresh={data.refresh}/>
}

function Profile({ pet, refresh }: { pet: Pet; refresh: () => void }) {
  const [tab,setTab] = useState<Tab>("memories")
  const [sheet,setSheet] = useState<SheetName>(null)
  const memorial = isMemorial(pet)
  const chips = [pet.breed, ageLine(pet), daysLine(pet)].filter(Boolean) as string[]
  const missingInfo = !pet.breed && !pet.birthDate && !pet.adoptionDate && !pet.traits
  const tabs = (Object.keys(t.tabs) as Tab[]).map(value => ({ value, label:t.tabs[value] }))
  return <div className={"form-page pet-profile" + (memorial ? " memorial-mode" : "")}>
    <Link href="/" className="back-link"><ArrowLeft aria-hidden="true"/> {t.back}</Link>
    <header className="profile-header">
      <Avatar size="xl" name={pet.name} src={petImage(pet)} memorial={memorial}
        alt={pet.representative ? pet.name + " 대표 캐릭터" : pet.name + " 사진"}/>
      <div className="profile-title">
        <h1>{pet.name}</h1>
        {(chips.length > 0 || memorial) && <ul className="profile-chips">
          {memorial && <li><Badge tone="memorial">{petCopy.life.deceased}</Badge></li>}
          {chips.map(chip => <li key={chip}><Badge>{chip}</Badge></li>)}
        </ul>}
        {missingInfo && <button type="button" className="text-button" onClick={() => setSheet("details")}>
          <UserRoundPen aria-hidden="true"/>{t.tellMore}</button>}
      </div>
    </header>
    <Segmented mode="tabs" label={t.tabsLabel} options={tabs} value={tab} onChange={setTab} className="profile-tabs"/>
    <div role="tabpanel" aria-label={t.tabs[tab]} className="profile-panel">
      {tab === "memories" && <MemoriesTab pet={pet}/>}
      {tab === "letters" && <LettersTab pet={pet}/>}
      {tab === "characters" && <CharactersTab pet={pet}/>}
      {tab === "info" && <InfoTab pet={pet} openSheet={setSheet}/>}
    </div>
    {sheet === "details" && <PetDetailsSheet pet={pet} onClose={() => setSheet(null)} onSaved={refresh}/>}
    {sheet === "memorial" && <MemorialSheet pet={pet} onClose={() => setSheet(null)} onSaved={refresh}/>}
  </div>
}

function PanelHead({ title, action }: { title: string; action?: React.ReactNode }) {
  return <div className="section-heading panel-head"><h2>{title}</h2>{action}</div>
}

function MemoriesTab({ pet }: { pet: Pet }) {
  const list = useData<MemoryPage>("/memories?limit=12&petId=" + pet.id)
  const add = <ButtonLink href={"/memories/new?petId=" + pet.id} size="small"><BookHeart aria-hidden="true"/>{t.memoriesAction}</ButtonLink>
  if (list.error) return <Failure error={list.error} retry={list.refresh}/>
  if (!list.data) return <Loading/>
  if (!list.data.items.length) return <EmptyState headingLevel={2} title={t.memoriesEmpty} description={t.memoriesEmptyBody}
    art={artOf(illustrations.emptyMemory)} action={add}/>
  return <>
    <PanelHead title={t.tabs.memories} action={add}/>
    <ul className="memory-wall">{list.data.items.map(item => <li key={item.id}><MemoryTile memory={item}/></li>)}</ul>
    <Link href={"/memories?petId=" + pet.id} className="text-button panel-more">{t.memoriesAll} <ArrowRight aria-hidden="true"/></Link>
  </>
}

function LettersTab({ pet }: { pet: Pet }) {
  const list = useData<LetterPage>("/letters?petId=" + pet.id)
  const add = <ButtonLink href={"/letters/new?petId=" + pet.id} size="small"><Mail aria-hidden="true"/>{t.lettersAction}</ButtonLink>
  if (list.error) return <Failure error={list.error} retry={list.refresh}/>
  if (!list.data) return <Loading/>
  if (!list.data.items.length) return <EmptyState headingLevel={2} title={t.lettersEmpty} description={t.lettersEmptyBody}
    art={artOf(illustrations.emptyLetter)} action={add}/>
  return <>
    <PanelHead title={t.tabs.letters} action={add}/>
    <ul className="letter-lines">{list.data.items.map(letter => <li key={letter.id}>
      <Link href={"/letters/" + letter.id}>
        <span className="letter-line-title">{letter.title}</span>
        <span className="letter-line-body">{letter.body.trim().slice(0,80)}</span>
        <time dateTime={letter.writtenOn}>{formatDay(letter.writtenOn)}</time>
      </Link>
    </li>)}</ul>
  </>
}

function CharactersTab({ pet }: { pet: Pet }) {
  const list = useData<HistoryPage>("/generations?petId=" + pet.id)
  const hasPhoto = pet.photos.some(photo => photo.url)
  const create = hasPhoto ? <ButtonLink href={"/create/" + pet.id} size="small"><Sparkles aria-hidden="true"/>{t.charactersAction}</ButtonLink> :
    <ButtonLink href={"/pets/" + pet.id + "/edit"} size="small"><Camera aria-hidden="true"/>{t.photosAdd}</ButtonLink>
  if (list.error) return <Failure error={list.error} retry={list.refresh}/>
  if (!list.data) return <Loading/>
  const items = list.data.items
  if (!items.length) return <EmptyState headingLevel={2} title={t.charactersEmpty}
    description={hasPhoto ? t.charactersEmptyBody : t.charactersNeedPhoto} art={artOf(illustrations.emptyCharacter)} action={create}/>
  return <>
    <PanelHead title={t.tabs.characters} action={create}/>
    {!pet.representative && items.some(item => item.status === "succeeded") && <p className="profile-hint">
      <Star aria-hidden="true"/>{t.repHint}</p>}
    <div className="generation-grid profile-generations">{items.slice(0,6).map(item => <GenerationCard key={item.id} item={item}/>)}</div>
    <Link href={"/history?petId=" + pet.id} className="text-button panel-more">{t.charactersAll} <ArrowRight aria-hidden="true"/></Link>
  </>
}

function InfoTab({ pet, openSheet }: { pet: Pet; openSheet: (sheet: SheetName) => void }) {
  const facts = [
    [petCopy.details.breed, pet.breed], [petCopy.details.sex, pet.sex ? petCopy.sex[pet.sex] : null],
    [petCopy.details.birthDate, pet.birthDate && formatDay(pet.birthDate)],
    [petCopy.details.adoptionDate, pet.adoptionDate && formatDay(pet.adoptionDate)],
    [petCopy.memorial.status, petCopy.life[pet.lifeStatus] || null],
    [t.memorialDate, pet.lifeStatus === "deceased" && pet.memorialDate ? formatDay(pet.memorialDate) : null],
  ].filter(([,value]) => value) as [string,string][]
  return <div className="info-tab">
    <section>
      <PanelHead title={t.facts}/>
      {facts.length ? <dl className="facts">{facts.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> :
        <p className="field-help">{t.factsEmpty}</p>}
      {pet.traits && <div className="pet-note"><h3>{petCopy.details.traits}</h3><p className="pre-wrap">{pet.traits}</p></div>}
      {pet.appearanceNotes && <div className="pet-note"><h3>{petCopy.details.notes}</h3><p className="pre-wrap">{pet.appearanceNotes}</p></div>}
    </section>
    <section className="section">
      <PanelHead title={t.photos}/>
      {pet.photos.length ? <div className="photo-grid">{pet.photos.map((photo,i) => <div className="photo-tile" key={photo.id}>
        {photo.url ? <Image src={photo.url} fill unoptimized sizes="(max-width: 600px) 33vw, 200px" alt={pet.name + " 사진 " + (i+1)}/> : <span>삭제 중</span>}
      </div>)}</div> : <p className="field-help">{t.photosEmpty}</p>}
      {!pet.representative && <p className="profile-hint"><Star aria-hidden="true"/>{t.repHint}{" "}
        <Link className="text-button" href={"/history?petId=" + pet.id}>{t.repPick}</Link></p>}
    </section>
    <section className="section info-actions" aria-label="설정">
      <Button variant="secondary" onClick={() => openSheet("details")}><UserRoundPen aria-hidden="true"/>{t.tellMore}</Button>
      <Button variant="secondary" onClick={() => openSheet("memorial")}><Sunset aria-hidden="true"/>{t.memorialSettings}</Button>
      <ButtonLink variant="secondary" href={"/pets/" + pet.id + "/edit"}><Pencil aria-hidden="true"/>{t.manage}</ButtonLink>
    </section>
  </div>
}

