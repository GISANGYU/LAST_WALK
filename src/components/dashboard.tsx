"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { ArrowRight, ArrowUpRight, BookHeart, Clock, Mail, PawPrint, Plus, Sparkles, Star } from "lucide-react"
import type { Generation, HistoryPage, MemoryPage, Pet, Profile } from "@/lib/contracts"
import { ApiError, formatDate, formatDay, josa, useData, useStoredValue } from "./client"
import { Empty, Failure, Loading, StatusChip } from "./ui"

const selectedKey = "last-walk-selected-pet"

function PetCard({ pet }: { pet: Pet }) {
  const photo = pet.representative?.url || pet.photos[0]?.url
  return <article className="pet-card">
    <Link href={"/pets/" + pet.id} className="pet-card-info">
      <span className="pet-thumb">{photo ? <Image unoptimized src={photo} fill sizes="64px" alt={pet.name + " 사진"}/> : <PawPrint size={23}/>}</span>
      <div><h3>{pet.name}</h3><p>{pet.deleting ? "삭제 중" : [pet.breed, "사진 " + pet.photos.length + "장"].filter(Boolean).join(" · ")}</p></div>
      <ArrowUpRight className="pet-open" size={17}/>
    </Link>
    <Link className="button button-small button-soft" href={(pet.deleting ? "/pets/" + pet.id + "/edit" : "/create/" + pet.id)}>
      {pet.deleting ? "삭제 계속하기" : "캐릭터 만들기"} <ArrowRight size={16}/></Link>
  </article>
}

export function GenerationCard({ item }: { item: Generation }) {
  return <Link className="generation-card" href={"/generations/" + item.id}>
    <div className="generation-thumb">{item.outputUrl ?
      <Image src={item.outputUrl} fill unoptimized sizes="(max-width: 600px) 100vw, 360px" alt={item.petName + " 캐릭터 결과"}/> :
      <PawPrint size={30} aria-hidden="true"/>}
      {item.provider === "mock" && item.outputUrl && <span className="mock-chip">MOCK</span>}
      {item.isRepresentative && <span className="rep-chip"><Star size={12} aria-hidden="true"/> 대표</span>}
    </div>
    <div className="generation-card-body">
      <div><h3>{item.petName}</h3><p>{item.styleName} · {formatDate(item.createdAt)}</p></div>
      <StatusChip status={item.status}/>
    </div>
  </Link>
}

function Landing() {
  return <>
    <section className="hero">
      <div className="hero-copy">
        <p className="studio-label">반려동물 추억 기록 · 캐릭터 스튜디오</p>
        <h1>함께한 기억을<br/>한 장의 <em>그림으로.</em></h1>
        <p className="hero-description">사진과 이야기를 차곡차곡 남기고,<br className="wide-break"/> 익숙한 눈빛과 귀 모양을 담은<br className="wide-break"/> 우리 아이의 캐릭터 일러스트를 만들어 보세요.</p>
        <Link href="/login" className="button">시작하기 <ArrowRight size={19}/></Link>
      </div>
      <figure className="hero-art">
        <Image src="/last-walk-cover.webp" fill priority sizes="(max-width: 760px) 100vw, 590px"
          alt="햇살이 비치는 숲길에 앉아 있는 강아지 삽화"/>
        <figcaption>예시 일러스트</figcaption>
      </figure>
    </section>
    <section className="dashboard-section">
      <Empty title="반려동물 사진으로 시작해 보세요">
        <p>모든 기록은 비공개로 내 계정에만 저장돼요.</p>
        <Link href="/login" className="text-button">로그인하고 시작하기 <ArrowRight size={16}/></Link>
      </Empty>
    </section>
  </>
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
  const [selected,setSelected] = useStoredValue("local",selectedKey)
  const pet = available.find(item => item.id === selected) || available[0]
  const choose = (id: string) => setSelected(id)
  return <>
    <div className="page-heading home-heading"><div>
      <p className="studio-label">{profile.displayName ? profile.displayName + "님의 기록" : "나의 기록"}</p>
      <h1>{pet ? josa(pet.name,"과","와") + " 함께한 시간" : "반려동물을 등록해 주세요"}</h1>
    </div></div>
    {available.length > 1 && <div className="chip-row" role="group" aria-label="반려동물 선택">
      {available.map(item => <button key={item.id} type="button" className="chip" aria-pressed={item.id === pet?.id}
        onClick={() => choose(item.id)}>{item.name}</button>)}
    </div>}
    {pet ? <PetHome pet={pet}/> : null}
    <section className="dashboard-section" id="pets">
      <div className="section-heading">
        <div className="heading-with-icon"><PawPrint size={24} aria-hidden="true"/><h2>내 반려동물</h2></div>
        <Link className="button button-small button-quiet" href="/pets/new"><Plus size={17}/> 반려동물 등록</Link>
      </div>
      {pets.length ? <div className="pet-grid">{pets.map(item => <PetCard key={item.id} pet={item}/>)}</div> :
        <Empty title="등록한 반려동물이 없어요"><p>이름과 사진을 등록하면 추억을 기록하고 캐릭터를 만들 수 있어요.</p></Empty>}
    </section>
  </>
}

function PetHome({ pet }: { pet: Pet }) {
  const memories = useData<MemoryPage>("/memories?limit=3&petId=" + pet.id)
  const history = useData<HistoryPage>("/generations?petId=" + pet.id)
  const recent = history.data?.items.slice(0,3)
  return <>
    <section className="home-feature">
      <figure className="rep-card">
        {pet.representative ? <>
          <div className="rep-image"><Image src={pet.representative.url} fill unoptimized sizes="(max-width: 700px) 100vw, 420px"
            alt={pet.name + " 대표 캐릭터"}/>{pet.representative.provider === "mock" && <span className="mock-chip">MOCK</span>}</div>
          <figcaption>대표 캐릭터 · {pet.representative.styleName}</figcaption>
        </> : <div className="rep-empty">
          <Star size={26} aria-hidden="true"/><strong>대표 캐릭터를 아직 정하지 않았어요</strong>
          <span>보관함의 완성된 캐릭터에서 대표로 지정할 수 있어요.</span>
        </div>}
      </figure>
      <div className="cta-grid">
        <Link className="cta" href={"/create/" + pet.id}><Sparkles size={22} aria-hidden="true"/><strong>AI 캐릭터 만들기</strong><span>사진으로 캐릭터 일러스트</span></Link>
        <Link className="cta" href={"/memories/new?petId=" + pet.id}><BookHeart size={22} aria-hidden="true"/><strong>추억 남기기</strong><span>사진과 글로 기록</span></Link>
        <Link className="cta" href={"/letters/new?petId=" + pet.id}><Mail size={22} aria-hidden="true"/><strong>편지 쓰기</strong><span>나만 보는 비공개 편지</span></Link>
      </div>
    </section>
    <section className="dashboard-section">
      <div className="section-heading">
        <div className="heading-with-icon"><BookHeart size={23} aria-hidden="true"/><h2>최근 추억</h2></div>
        <Link href={"/memories?petId=" + pet.id} className="text-button">전체 추억 <ArrowRight size={17}/></Link>
      </div>
      {memories.error ? <Failure error={memories.error} retry={memories.refresh}/> : !memories.data ? <Loading/> :
        memories.data.items.length ? <div className="memory-grid">{memories.data.items.map(item =>
          <Link key={item.id} href={"/memories/" + item.id} className="memory-card">
            <div className="memory-thumb">{item.media[0] ? <Image src={item.media[0].thumbUrl} fill unoptimized sizes="240px" alt={item.title + " 사진"}/> :
              <BookHeart size={26} aria-hidden="true"/>}</div>
            <div className="memory-card-body"><h3>{item.title}</h3><p>{formatDay(item.eventDate)}</p></div>
          </Link>)}</div> :
        <Empty title="아직 남긴 추억이 없어요"><Link className="text-button" href={"/memories/new?petId=" + pet.id}>첫 추억 남기기 <ArrowRight size={16}/></Link></Empty>}
    </section>
    <section className="dashboard-section">
      <div className="section-heading">
        <div className="heading-with-icon"><Clock size={23} aria-hidden="true"/><h2>최근 캐릭터</h2></div>
        <Link href="/history" className="text-button">보관함 <ArrowRight size={17}/></Link>
      </div>
      {history.error ? <Failure error={history.error} retry={history.refresh}/> : !recent ? <Loading/> :
        recent.length ? <div className="generation-grid">{recent.map(item => <GenerationCard key={item.id} item={item}/>)}</div> :
          <Empty title="아직 생성 이력이 없어요"/>}
    </section>
  </>
}
