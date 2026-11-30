"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { ArrowRight, BookHeart, Camera, Lock, Mail, PawPrint, Sparkles, Star } from "lucide-react"
import type { Generation, HistoryPage, Memory, MemoryPage, Pet, Profile } from "@/lib/contracts"
import { illustrations } from "@/lib/assets"
import { home } from "@/copy/home"
import { styleDisplayName } from "@/copy/character"
import { ApiError, formatDate, formatDay, josa, useData, useStoredValue } from "./client"
import { artOf } from "./asset-image"
import { Landing } from "./landing"
import { daysLine, isMemorial, petImage, selectedPetKey } from "./pet-utils"
import { Avatar, ButtonLink, Card, ChipLink, EmptyState, Failure, Loading, StatusChip } from "./ui"

/** Character result card. Also used by 내 캐릭터(history.tsx) — keep the `item` prop stable. */
export function GenerationCard({ item }: { item: Generation }) {
  return <Link className="generation-card" href={"/generations/" + item.id}>
    <div className="generation-thumb">{item.outputUrl ?
      <Image src={item.outputUrl} fill unoptimized sizes="(max-width: 600px) 100vw, 360px" alt={item.petName + " 캐릭터 결과"}/> :
      <PawPrint size={30} aria-hidden="true"/>}
      {item.provider === "mock" && item.outputUrl && <span className="mock-chip">{home.keepsake.preview}</span>}
      {item.isRepresentative && <span className="rep-chip"><Star size={12} aria-hidden="true"/> 대표</span>}
    </div>
    <div className="generation-card-body">
      <div><h3>{item.petName}</h3><p>{styleDisplayName({ name:item.styleName })} · {formatDate(item.createdAt)}</p></div>
      <StatusChip status={item.status}/>
    </div>
  </Link>
}

export function Dashboard() {
  const router = useRouter()
  const me = useData<Profile>("/me")
  const pets = useData<Pet[]>("/pets")
  const needsOnboarding = Boolean(me.data && !me.data.onboardedAt)
  // New accounts start with onboarding; it can be skipped and restarted from 마이.
  useEffect(() => { if (needsOnboarding) router.replace("/onboarding") },[needsOnboarding,router])
  if (needsOnboarding) return <Loading/>
  if (me.error instanceof ApiError && me.error.status === 401 && !(me.error.code === "ACCOUNT_INACTIVE")) return <Landing/>
  if (me.error) return <Failure error={me.error} retry={me.refresh}/>
  if (pets.error) return <Failure error={pets.error} retry={pets.refresh}/>
  if (!me.data || !pets.data) return <Loading/>
  return <Home profile={me.data} pets={pets.data}/>
}

function Home({ profile, pets }: { profile: Profile; pets: Pet[] }) {
  const available = pets.filter(pet => !pet.deleting)
  const [selected,setSelected] = useStoredValue("local",selectedPetKey)
  const pet = available.find(item => item.id === selected) || available[0]
  const owner = profile.displayName ? home.greeting.owner(profile.displayName) : home.greeting.fallbackOwner
  if (!pet) return <div className="home">
    <WalkEntry/>
    <EmptyState title={home.empty.title} description={home.empty.description} art={artOf(illustrations.emptyPet)}
      action={<ButtonLink href="/pets/new" size="large" variant="secondary">{home.empty.action} <ArrowRight aria-hidden="true"/></ButtonLink>}>
      <p className="privacy-line"><Lock aria-hidden="true"/>{home.empty.privacy}</p>
    </EmptyState>
  </div>
  const memorial = isMemorial(pet)
  return <div className={"home" + (memorial ? " memorial-mode" : "")}>
    <WalkEntry/>
    <header className="home-header">
      <p className="studio-label">{owner}</p>
      <h1 className="home-title">{josa(pet.name,"과","와") + (memorial ? " 함께했던 시간" : " 함께한 시간")}</h1>
      {available.length > 1 && <div className="chip-scroll home-pet-chips" role="group" aria-label="반려동물 선택">
        {available.map(item => <button key={item.id} type="button" className="chip pet-chip" aria-pressed={item.id === pet.id}
          onClick={() => setSelected(item.id)}>
          <Avatar size="sm" name={item.name} src={petImage(item)} memorial={isMemorial(item)} alt=""/>{item.name}
        </button>)}
      </div>}
    </header>
    <PetHome pet={pet} key={pet.id}/>
  </div>
}

function WalkEntry() {
  return <section className="home-walk" aria-labelledby="home-walk-title">
    <h2 id="home-walk-title">마지막 산책</h2>
    <p>현장 미디어월 앞을 걸으며 반려동물과의 산책을 마무리해요</p>
    <ButtonLink href="/walk" size="large" block>미디어월 체험 미리보기 <ArrowRight aria-hidden="true"/></ButtonLink>
  </section>
}

type Keepsake = { src: string; alt: string; label: string; href: string; preview?: boolean }

function keepsakeOf(pet: Pet, memories: Memory[] | undefined): Keepsake | null {
  if (pet.representative) return { src:pet.representative.url, alt:pet.name + " 대표 캐릭터",
    label:home.keepsake.representative + " · " + styleDisplayName({ name:pet.representative.styleName }), href:"/pets/" + pet.id,
    preview:pet.representative.provider === "mock" }
  const memory = memories?.find(item => item.media[0])
  if (memory) return { src:memory.media[0].url, alt:memory.title + " 사진", label:home.keepsake.memory + " · " + memory.title,
    href:"/memories/" + memory.id }
  const photo = pet.photos.find(item => item.url)
  if (photo?.url) return { src:photo.url, alt:pet.name + " 사진", label:home.keepsake.photo, href:"/pets/" + pet.id }
  return null
}

function PetHome({ pet }: { pet: Pet }) {
  const memories = useData<MemoryPage>("/memories?limit=6&petId=" + pet.id)
  const history = useData<HistoryPage>("/generations?petId=" + pet.id)
  const memorial = isMemorial(pet)
  const loaded = Boolean(memories.data || memories.error)
  const keepsake = keepsakeOf(pet,memories.data?.items)
  const days = daysLine(pet)
  return <div className="home-layout">
    <Card as="figure" tone="keepsake" flush className="keepsake">
      {!loaded && !pet.representative ? <div className="keepsake-image keepsake-loading"><Loading/></div> :
        keepsake ? <Link href={keepsake.href} className="keepsake-image">
          <Image src={keepsake.src} fill unoptimized priority sizes="(max-width: 730px) 100vw, 520px" alt={keepsake.alt}/>
          {keepsake.preview && <span className="mock-chip">{home.keepsake.preview}</span>}
        </Link> :
        <Link href={"/pets/" + pet.id + "/edit"} className="keepsake-image keepsake-empty">
          <Camera aria-hidden="true"/><strong>{home.keepsake.noPhotoTitle}</strong><span>{home.keepsake.noPhotoBody}</span>
        </Link>}
      <figcaption>
        {days && <p className="keepsake-days">{days}</p>}
        <p className="keepsake-label">{keepsake ? keepsake.label : pet.name}</p>
      </figcaption>
    </Card>
    <div className="home-side">
      <NextAction pet={pet} memories={memories.data?.items} history={history.data} memorial={memorial}/>
      <section className="home-recent" aria-labelledby="home-recent-title">
        <div className="section-heading">
          <h2 id="home-recent-title">{home.recent.heading}</h2>
          <Link href={"/memories?petId=" + pet.id} className="text-button">{home.recent.all} <ArrowRight aria-hidden="true"/></Link>
        </div>
        {memories.error ? <Failure error={memories.error} retry={memories.refresh}/> : !memories.data ? <Loading/> :
          memories.data.items.length ? <ul className="memory-strip">{memories.data.items.map(item => <li key={item.id}>
            <MemoryTile memory={item}/></li>)}</ul> :
          <p className="home-recent-empty">{home.recent.empty}{" "}
            {/* With photos the next-action card already suggests the first memory. */}
            {!pet.photos.some(photo => photo.url) && <Link className="text-button" href={"/memories/new?petId=" + pet.id}>
              {home.recent.first} <ArrowRight aria-hidden="true"/></Link>}</p>}
      </section>
    </div>
  </div>
}

/** One suggestion chosen by state (작업 지시서 5.2 S03-3). */
function NextAction({ pet, memories, history, memorial }: {
  pet: Pet; memories?: Memory[]; history?: HistoryPage; memorial: boolean
}) {
  const t = home.next
  if (!memories || !history) return <section className="next-action" aria-label={t.heading}><Loading/></section>
  const hasPhoto = pet.photos.some(photo => photo.url)
  const hasCharacter = history.items.some(item => item.status === "succeeded")
  const suggestion = !hasPhoto ? { ...t.photo, href:"/pets/" + pet.id + "/edit", icon:<Camera aria-hidden="true"/> }
    : !memories.length ? { ...(memorial ? t.memoryMemorial : t.memory), href:"/memories/new?petId=" + pet.id, icon:<BookHeart aria-hidden="true"/> }
    : !hasCharacter ? { ...t.character, href:"/create/" + pet.id, icon:<Sparkles aria-hidden="true"/> }
    : null
  return <section className="next-action" aria-labelledby="next-action-title">
    <h2 id="next-action-title" className="next-action-eyebrow">{memorial ? t.headingMemorial : t.heading}</h2>
    {suggestion ? <div className="next-suggestion">
      <span className="next-icon" aria-hidden="true">{suggestion.icon}</span>
      <div className="next-copy"><h3>{suggestion.title}</h3><p>{suggestion.body}</p></div>
      <ButtonLink href={suggestion.href} variant="secondary" className="next-button">{suggestion.action} <ArrowRight aria-hidden="true"/></ButtonLink>
    </div> : <div className="chip-row next-chips" role="group" aria-label={t.chipsLabel}>
      <ChipLink href={"/memories/new?petId=" + pet.id}><BookHeart aria-hidden="true"/>{t.chips.memory}</ChipLink>
      <ChipLink href={"/letters/new?petId=" + pet.id}><Mail aria-hidden="true"/>{t.chips.letter}</ChipLink>
      <ChipLink href={"/create/" + pet.id}><Sparkles aria-hidden="true"/>{t.chips.character}</ChipLink>
    </div>}
  </section>
}

/** Memory card shared by Home's strip and the profile's 추억 tab. */
export function MemoryTile({ memory }: { memory: Memory }) {
  const thumb = memory.media[0]?.thumbUrl
  return <Link href={"/memories/" + memory.id} className="memory-tile">
    <span className="memory-tile-thumb">{thumb ? <Image src={thumb} fill unoptimized sizes="200px" alt=""/> :
      <span className="memory-tile-quote">{memory.body.trim().slice(0,60) || memory.title}</span>}</span>
    <span className="memory-tile-title">{memory.title}</span>
    <span className="memory-tile-date">{formatDay(memory.eventDate)}</span>
  </Link>
}
