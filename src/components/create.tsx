"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, BookOpen, Box, ImagePlus, Sparkles, WandSparkles } from "lucide-react"
import { useRef, useState } from "react"
import { defaultOptions, policyVersion, type Generation, type Options, type Pet, type Style } from "@/lib/contracts"
import { api, useData } from "./client"
import { Empty, Failure, Loading } from "./ui"

const filters = [
  ["pose","자세",[["sitting","앉기"],["standing","서기"]]],
  ["expression","표정",[["natural","자연스러움"],["happy","밝음"]]],
  ["background","배경",[["solid","단색"],["forest","숲길"]]],
  ["accessory","액세서리",[["none","없음"],["scarf","목도리"]]],
] as const
const icons = { npc:WandSparkles,storybook:BookOpen,"soft-3d":Box }

export function Create({ petId, parentId }: { petId: string; parentId?: string }) {
  const pet = useData<Pet>("/pets/" + petId)
  const styles = useData<Style[]>("/styles")
  const session = useData<{ provider:string }>("/auth/session")
  if (pet.error) return <Failure error={pet.error} retry={pet.refresh}/>
  if (styles.error) return <Failure error={styles.error} retry={styles.refresh}/>
  if (session.error) return <Failure error={session.error} retry={session.refresh}/>
  if (!pet.data || !styles.data || !session.data) return <Loading/>
  if (pet.data.deleting) return <Empty title="반려동물 정보를 삭제하고 있어요"><Link href={"/pets/" + petId}>반려동물 정보</Link></Empty>
  if (parentId) return <WithParent pet={pet.data} styles={styles.data} parentId={parentId} provider={session.data.provider}/>
  return <CreateForm pet={pet.data} styles={styles.data} provider={session.data.provider} key={petId}/>
}

function WithParent({ pet,styles,parentId,provider }: { pet:Pet; styles:Style[]; parentId:string; provider:string }) {
  const parent = useData<Generation>("/generations/" + parentId)
  if (parent.error) return <Failure error={parent.error} retry={parent.refresh}/>
  if (!parent.data) return <Loading/>
  if (parent.data.petId !== pet.id || !["succeeded","failed"].includes(parent.data.status)) {
    return <Failure error={new Error("이 반려동물에 사용할 수 없는 생성 기록이에요.")}/>
  }
  return <CreateForm pet={pet} styles={styles} parent={parent.data} provider={provider} key={parentId}/>
}

function CreateForm({ pet,styles,parent,provider }: { pet:Pet; styles:Style[]; parent?:Generation; provider:string }) {
  const router = useRouter()
  const photos = pet.photos.filter(photo => photo.url)
  const [photoIds,setPhotos] = useState(parent ? parent.photos.map(photo => photo.id).filter(id => photos.some(photo => photo.id === id)) : photos.slice(0,1).map(photo => photo.id))
  const [styleId,setStyle] = useState(styles.find(style => style.id === parent?.styleId)?.id || styles[0]?.id || "")
  const [options,setOptions] = useState<Options>(parent?.options || { ...defaultOptions,preserveNotes:pet.traits || "" })
  const [accepted,setAccepted] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const last = useRef<{ key:string; payload:string } | null>(null)
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!accepted || !photoIds.length || !styleId || busy) return
    setBusy(true)
    setError(undefined)
    const data = { petId:pet.id,photoIds,styleId,parentId:parent?.id || null,options }
    const payload = JSON.stringify(data)
    if (last.current?.payload !== payload) last.current = { key:crypto.randomUUID(),payload }
    try {
      await api("/consents","POST",{ policyVersion,accepted:true })
      const result = await api<{ id:string }>("/generations","POST",{ ...data,requestKey:last.current.key })
      router.push("/generations/" + result.id)
    } catch (error) {
      setError(error)
      setBusy(false)
    }
  }

  return <div className="form-page">
    <Link href={parent ? "/generations/" + parent.id : "/studio"} className="back-link"><ArrowLeft size={17}/> {parent ? "이전 생성 결과" : "AI 스튜디오"}</Link>
    <div className="page-heading"><div><h1>{pet.name} 캐릭터 만들기</h1><p>{parent ? "사진과 스타일을 다시 고르면 이전 결과와 함께 이력에 남아요." : "외형이 잘 보이는 사진을 고르고 원하는 그림체를 선택해 주세요."}</p></div></div>
    {!photos.length ? <Empty title="먼저 원본 사진을 등록해 주세요">
      <Link href={"/pets/" + pet.id + "/edit"} className="button button-soft"><ImagePlus size={18}/> 사진 등록</Link>
    </Empty> : <form className="form-stack" onSubmit={submit}>
      <fieldset className="panel field-group" disabled={busy}><legend>원본 사진</legend>
        <p className="field-help">1~3장을 선택해 주세요. 선택한 순서로 이미지 편집에 사용돼요.</p>
        <div className="photo-grid">{photos.map((photo,i) => <label key={photo.id} className="choice-photo">
          <input type="checkbox" aria-label={"원본 사진 " + (i+1)} checked={photoIds.includes(photo.id)}
            onChange={event => setPhotos(event.target.checked ? [...photoIds,photo.id] : photoIds.filter(id => id !== photo.id))}/>
          <span className="photo-tile"><Image src={photo.url!} fill unoptimized sizes="(max-width: 600px) 33vw, 200px" alt={"원본 사진 " + (i+1)}/></span>
        </label>)}</div>
      </fieldset>
      <fieldset className="panel field-group" disabled={busy}><legend>그림체</legend>
        {!styles.length && <p>현재 선택할 수 있는 스타일이 없어요.</p>}
        <div className="style-grid">{styles.map(style => {
          const Icon = icons[style.slug as keyof typeof icons] || Sparkles
          return <label className="style-card" key={style.id}>
            <input type="radio" name="style" value={style.id} checked={styleId === style.id} onChange={() => setStyle(style.id)}/>
            <span className={"style-icon style-" + style.slug}><Icon size={22} aria-hidden="true"/></span>
            <strong>{style.name}</strong><span>{style.description}</span>
            <small>{style.hasReferences ? "이미지 레퍼런스" : "텍스트 기반"}</small>
          </label>
        })}</div>
      </fieldset>
      <fieldset className="panel field-group" disabled={busy}><legend>그림 설정</legend>
        <div className="field-grid">{filters.map(([key,label,values]) => <label key={key}>{label}
          <select value={options[key]} onChange={event => setOptions({ ...options,[key]:event.target.value })}>
            {values.map(([value,text]) => <option key={value} value={value}>{text}</option>)}
          </select></label>)}</div>
        <label>꼭 남기고 싶은 특징 <span className="optional">선택</span>
          <textarea rows={3} maxLength={300} value={options.preserveNotes}
            onChange={event => setOptions({ ...options,preserveNotes:event.target.value })}/>
        </label>
      </fieldset>
      <fieldset className="panel field-group" disabled={busy}><legend>사진 처리 동의</legend>
        <p className="field-help">{provider === "mock" ?
          "로컬 체험은 등록한 사진을 바탕으로 MOCK 결과를 만들며 OpenAI로 사진을 전송하지 않아요." :
          "캐릭터를 만들 때 선택한 사진과 외형 메모를 OpenAI 이미지 편집 API로 전송해요."}</p>
        <p className="field-help">원본과 결과는 내 계정에 저장되며 스튜디오에서 삭제할 수 있어요.
          {provider !== "mock" && <> OpenAI에 전송된 데이터의 보관은 <a href="https://platform.openai.com/docs/guides/your-data" target="_blank" rel="noreferrer">OpenAI API 데이터 정책</a>에 따라 별도로 처리돼요.</>}</p>
        <p className="field-help">편지·추억·계정 이메일은 전송하지 않아요. 동의는 <Link href="/settings/privacy">개인정보 설정</Link>에서 철회할 수 있으며, 철회해도 이미 만든 캐릭터는 삭제되지 않아요.</p>
        <label className="checkbox-label"><input type="checkbox" checked={accepted} required
          onChange={event => setAccepted(event.target.checked)}/> 사진을 사용할 권한이 있으며, 위 사진 처리 및 보관 안내에 동의해요.</label>
      </fieldset>
      {error ? <Failure error={error}/> : null}
      <div className="button-row"><button className="button" disabled={busy || !photoIds.length || !styleId || !accepted}>
        <Sparkles size={19}/> {busy ? "생성 준비 중…" : parent ? "새 설정으로 다시 만들기" : "캐릭터 생성"}</button></div>
    </form>}
  </div>
}
