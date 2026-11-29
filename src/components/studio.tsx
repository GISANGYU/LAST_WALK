"use client"

import Image from "next/image"
import Link from "next/link"
import { ArrowRight, PawPrint, Plus, Sparkles } from "lucide-react"
import type { Pet } from "@/lib/contracts"
import { useData } from "./client"
import { Empty, Failure, Loading } from "./ui"

export function Studio() {
  const pets = useData<Pet[]>("/pets")
  const available = pets.data?.filter(pet => !pet.deleting)
  return <div className="form-page">
    <div className="page-heading"><div><h1>AI 스튜디오</h1>
      <p>캐릭터로 그릴 반려동물을 고르면 사진 → 그림체 → 설정 → 동의 순서로 진행돼요.</p></div></div>
    {pets.error ? <Failure error={pets.error} retry={pets.refresh}/> : !available ? <Loading/> : available.length ?
      <div className="pet-grid">{available.map(pet => <Link key={pet.id} className="pet-card studio-pick" href={"/create/" + pet.id}>
        <span className="pet-card-info">
          <span className="pet-thumb">{pet.photos[0]?.url ? <Image unoptimized src={pet.photos[0].url} fill sizes="64px" alt={pet.name + " 사진"}/> : <PawPrint size={23}/>}</span>
          <span><strong>{pet.name}</strong><small>{pet.photos.length ? "사진 " + pet.photos.length + "장" : "사진 등록 필요"}</small></span>
          <ArrowRight className="pet-open" size={17}/>
        </span>
      </Link>)}</div> :
      <Empty title="먼저 반려동물을 등록해 주세요"><Link className="button button-soft" href="/pets/new"><Plus size={17}/> 반려동물 등록</Link></Empty>}
    <p className="field-help studio-note"><Sparkles size={15} aria-hidden="true"/> 결과는 사진을 참고한 디지털 캐릭터이며 실제 반려동물과 완전히 같지는 않아요.</p>
  </div>
}
