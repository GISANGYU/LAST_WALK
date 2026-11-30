"use client"

/** W3 AI 캐릭터 영역 전용 작은 컴포넌트(상태 칩, 캐릭터 카드, 점수 버튼 묶음). 스타일: src/styles/areas/character.css */
import Image from "next/image"
import Link from "next/link"
import { PawPrint, Star } from "lucide-react"
import { useId } from "react"
import type { Generation, Status } from "@/lib/contracts"
import { ch, characterStatusLabel, styleDisplayName } from "@/copy/character"
import { formatDate } from "./client"

export function CharacterStatus({ status }: { status: Status }) {
  return <span className={"status status-" + status}>{characterStatusLabel[status]}</span>
}

/** 내 캐릭터 그리드의 카드. 링크 이름에 반려동물 이름과 그림체 이름이 들어갑니다. */
export function CharacterCard({ item }: { item: Generation }) {
  const preview = item.provider === "mock" && item.outputUrl
  return <Link className="ch-card" href={"/generations/" + item.id}>
    <span className="ch-card-thumb">
      {item.outputUrl ?
        <Image src={item.outputUrl} fill unoptimized sizes="(max-width: 730px) 50vw, 280px" alt={item.petName + " 캐릭터 그림"}/> :
        <PawPrint size={28} aria-hidden="true"/>}
      {item.isRepresentative && <span className="badge badge-accent ch-card-rep"><Star aria-hidden="true"/> {ch.history.representative}</span>}
      {preview && <span className="badge badge-overlay ch-card-preview">{ch.history.preview}</span>}
    </span>
    <span className="ch-card-body">
      <strong>{item.petName}</strong>
      <span className="ch-card-meta">{styleDisplayName({ name:item.styleName })}</span>
      <span className="ch-card-meta">{formatDate(item.createdAt)}</span>
      {item.status !== "succeeded" && <CharacterStatus status={item.status}/>}
    </span>
  </Link>
}

/** 1~5 중 하나를 고르는 접근 가능한 라디오 묶음(네이티브 radio라 화살표 키로 이동). */
export function ScoreGroup({ legend, labels, value, onChange, disabled }: {
  legend: string; labels: readonly string[]; value: number; onChange: (value: number) => void; disabled?: boolean
}) {
  const name = useId()
  return <div className="ch-score">
    <p className="ch-score-legend" id={name + "-legend"}>{legend}</p>
    <div className="ch-score-options" role="radiogroup" aria-labelledby={name + "-legend"}>
      {labels.map((label,index) => <label key={label} className="ch-score-option">
        <input type="radio" className="ch-hit" name={name} value={index + 1} checked={value === index + 1} disabled={disabled}
          onChange={() => onChange(index + 1)}/>
        <span className="ch-score-face"><span className="ch-score-num" aria-hidden="true">{index + 1}</span>{label}</span>
      </label>)}
    </div>
  </div>
}
