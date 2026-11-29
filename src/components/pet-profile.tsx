"use client"

import Image from "next/image"
import Link from "next/link"
import { ArrowLeft, ArrowRight, BookHeart, Mail, PawPrint, Pencil, Sparkles, Star } from "lucide-react"
import type { Pet } from "@/lib/contracts"
import { formatDay, useData } from "./client"
import { Empty, Failure, Loading } from "./ui"

const sexLabel = { male: "남아", female: "여아", unknown: "모름" }
const lifeLabel = { living: "함께 지내는 중", deceased: "무지개다리를 건넜어요", undisclosed: "" }

export function PetProfile({ id }: { id: string }) {
  const data = useData<Pet>("/pets/" + id)
  if (data.error) return <div className="form-page"><Failure error={data.error} retry={data.refresh}/></div>
  if (!data.data) return <Loading/>
  const pet = data.data
  if (pet.deleting) return <div className="form-page"><Empty title="반려동물 정보를 삭제하고 있어요">
    <Link className="button button-danger" href={"/pets/" + pet.id + "/edit"}>삭제 이어서 진행</Link></Empty></div>
  const facts = [
    ["견종", pet.breed], ["성별", pet.sex ? sexLabel[pet.sex] : null],
    ["생일", pet.birthDate && formatDay(pet.birthDate)], ["가족이 된 날", pet.adoptionDate && formatDay(pet.adoptionDate)],
    ["지금", lifeLabel[pet.lifeStatus] || null], ["기억하는 날", pet.memorialDate && formatDay(pet.memorialDate)],
  ].filter(([,value]) => value)
  return <div className="form-page">
    <Link href="/" className="back-link"><ArrowLeft size={17}/> 홈</Link>
    <div className="page-heading"><div><h1>{pet.name}</h1><p>{pet.traits || "등록한 외형 특징이 없어요."}</p></div>
      <Link className="button" href={"/create/" + pet.id}>캐릭터 만들기 <ArrowRight size={17}/></Link>
    </div>
    <section className="profile-grid">
      <figure className="rep-card">
        {pet.representative ? <>
          <div className="rep-image"><Image src={pet.representative.url} fill unoptimized sizes="(max-width: 700px) 100vw, 360px"
            alt={pet.name + " 대표 캐릭터"}/>{pet.representative.provider === "mock" && <span className="mock-chip">MOCK</span>}</div>
          <figcaption><Star size={15} aria-hidden="true"/> 대표 캐릭터 · {pet.representative.styleName}</figcaption>
        </> : <div className="rep-empty"><Star size={24} aria-hidden="true"/><strong>대표 캐릭터 미설정</strong>
          <Link className="text-button" href={"/history?petId=" + pet.id}>보관함에서 고르기 <ArrowRight size={15}/></Link></div>}
      </figure>
      <div className="panel form-stack">
        {facts.length ? <dl className="facts">{facts.map(([label,value]) => <div key={label as string}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> :
          <p className="field-help">생일이나 가족이 된 날은 원할 때만 입력하면 돼요.</p>}
        {pet.appearanceNotes && <p className="pre-wrap">{pet.appearanceNotes}</p>}
        <Link className="button button-quiet" href={"/pets/" + pet.id + "/edit"}><Pencil size={16}/> 정보·사진 관리</Link>
      </div>
    </section>
    <section className="dashboard-section">
      <div className="section-heading"><div className="heading-with-icon"><PawPrint size={22} aria-hidden="true"/><h2>등록한 사진</h2></div></div>
      {pet.photos.length ? <div className="photo-grid">{pet.photos.map((photo,i) => <div className="photo-tile" key={photo.id}>
        {photo.url ? <Image src={photo.url} fill unoptimized sizes="(max-width: 600px) 33vw, 200px" alt={pet.name + " 사진 " + (i+1)}/> : <span>삭제 중</span>}
      </div>)}</div> : <Empty title="등록한 사진이 없어요"><Link className="text-button" href={"/pets/" + pet.id + "/edit"}>사진 등록</Link></Empty>}
    </section>
    <div className="cta-grid profile-links">
      <Link className="cta" href={"/memories?petId=" + pet.id}><BookHeart size={22} aria-hidden="true"/><strong>추억 보기</strong><span>앨범과 타임라인</span></Link>
      <Link className="cta" href={"/memories?tab=letters&petId=" + pet.id}><Mail size={22} aria-hidden="true"/><strong>편지 보기</strong><span>나만 보는 편지</span></Link>
      <Link className="cta" href={"/history?petId=" + pet.id}><Sparkles size={22} aria-hidden="true"/><strong>캐릭터 보관함</strong><span>생성 결과와 대표 지정</span></Link>
    </div>
  </div>
}
