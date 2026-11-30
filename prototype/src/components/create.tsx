"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Check, ImagePlus, Palette, ShieldCheck } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { defaultOptions, policyVersion, type ConsentRecord, type Generation, type Options, type Pet, type Style } from "@/lib/contracts"
import { photoGuide, styleSamples } from "@/lib/assets"
import { ch, options as optionDefs, styleDisplayName } from "@/copy/character"
import { api, useData } from "./client"
import { AssetImage } from "./asset-image"
import { Badge, Button, ButtonLink, EmptyState, Failure, Loading, Segmented, StickyActionBar } from "./ui"

type Step = 1 | 2 | 3 | 4

export function Create({ petId, parentId }: { petId: string; parentId?: string }) {
  const pet = useData<Pet>("/pets/" + petId)
  const styles = useData<Style[]>("/styles")
  const session = useData<{ provider:string }>("/auth/session")
  if (pet.error) return <Failure error={pet.error} retry={pet.refresh}/>
  if (styles.error) return <Failure error={styles.error} retry={styles.refresh}/>
  if (session.error) return <Failure error={session.error} retry={session.refresh}/>
  if (!pet.data || !styles.data || !session.data) return <Loading/>
  if (pet.data.deleting) return <EmptyState title="반려동물 정보를 삭제하고 있어요"
    action={<ButtonLink variant="secondary" href={"/pets/" + petId}>반려동물 정보</ButtonLink>}/>
  if (parentId) return <WithParent pet={pet.data} styles={styles.data} parentId={parentId} provider={session.data.provider}/>
  return <CreateForm pet={pet.data} styles={styles.data} provider={session.data.provider} key={petId}/>
}

function WithParent({ pet,styles,parentId,provider }: { pet:Pet; styles:Style[]; parentId:string; provider:string }) {
  const parent = useData<Generation>("/generations/" + parentId)
  if (parent.error) return <Failure error={parent.error} retry={parent.refresh}/>
  if (!parent.data) return <Loading/>
  if (parent.data.petId !== pet.id || !["succeeded","failed"].includes(parent.data.status)) {
    return <Failure error={new Error("이 반려동물에 사용할 수 없는 기록이에요.")}/>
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
  const [step,setStep] = useState<Step>(1)
  const consents = useData<ConsentRecord[]>("/consents")
  const consentReady = Boolean(consents.data || consents.error)
  const hasConsent = Boolean(consents.data?.some(record => record.policyVersion === policyVersion && !record.withdrawnAt))
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const last = useRef<{ key:string; payload:string } | null>(null)

  useEffect(() => {
    if (!moved.current) return
    heading.current?.focus()
    window.scrollTo({ top:0 })
  },[step])
  function go(next: Step) { moved.current = true; setStep(next) }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (step < 4) { if (!blocked(step)) go((step + 1) as Step); return }
    if (!(accepted || hasConsent) || !photoIds.length || !styleId || busy) return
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

  /** Why the step's main button is disabled, or undefined when it can proceed. */
  function blocked(at: Step): string | undefined {
    if (at >= 1 && !photoIds.length) return ch.photos.reason
    if (at >= 2 && !styleId) return styles.length ? ch.style.reason : ch.style.none
    if (at === 4 && !hasConsent && !consentReady) return ch.confirm.checking
    if (at === 4 && !hasConsent && !accepted) return ch.confirm.reason
    return undefined
  }
  const reachable = (target: Step) => target === 1 || !blocked((target - 1) as Step)

  const back = parent ? { href:"/generations/" + parent.id, label:ch.create.backToResult } : { href:"/studio", label:ch.create.backToStudio }
  const head = <>
    <Link href={back.href} className="back-link"><ArrowLeft aria-hidden="true"/> {back.label}</Link>
    <div className="page-heading ch-create-heading"><div>
      <h1>{parent ? ch.create.regenTitle(pet.name) : ch.create.title(pet.name)}</h1>
      <p>{parent ? ch.create.regenIntro : ch.create.intro}</p>
    </div></div>
  </>

  if (!photos.length) return <div className="form-page ch-create">{head}
    <EmptyState title={ch.photos.emptyTitle} description={ch.photos.emptyText} icon={<ImagePlus size={24}/>}
      action={<ButtonLink href={"/pets/" + pet.id + "/edit"}><ImagePlus aria-hidden="true"/> {ch.photos.emptyAction}</ButtonLink>}/>
  </div>

  const reason = blocked(step)
  const style = styles.find(item => item.id === styleId)
  const selected = photoIds.map(id => photos.find(photo => photo.id === id)).filter(photo => photo !== undefined)

  return <div className="form-page ch-create">{head}
    <nav aria-label={ch.create.progressLabel} className="ch-progress">
      <p className="ch-progress-text" aria-live="polite">{ch.create.progress(step,ch.steps[step - 1])}</p>
      <ol>{ch.steps.map((name,index) => {
        const target = (index + 1) as Step
        const current = target === step
        return <li key={name} className={target < step ? "done" : current ? "current" : undefined}>
          <button type="button" aria-current={current ? "step" : undefined} disabled={busy || current || !reachable(target)}
            onClick={() => go(target)}><span className="ch-progress-dot" aria-hidden="true">{target < step ? <Check/> : target}</span>{name}</button>
        </li>
      })}</ol>
    </nav>

    <form id="create-form" className="ch-step" onSubmit={submit} noValidate>
      {step === 1 && <section aria-labelledby="step-heading" className="form-stack">
        <div><h2 id="step-heading" ref={heading} tabIndex={-1}>{ch.photos.heading}</h2>
          <p className="field-help">{ch.photos.help}</p></div>
        <fieldset className="field-group" disabled={busy}>
          <legend className="sr-only">{ch.confirm.photos}</legend>
          <p className="ch-count" aria-live="polite">{ch.photos.count(photoIds.length)}{photoIds.length >= 3 && " · " + ch.photos.max}</p>
          <div className="ch-photo-grid">{photos.map((photo,i) => {
            const order = photoIds.indexOf(photo.id)
            const checked = order >= 0
            return <label key={photo.id} className="ch-photo">
              <input type="checkbox" className="ch-hit" aria-label={ch.photos.photoLabel(i + 1)} checked={checked}
                disabled={!checked && photoIds.length >= 3}
                onChange={event => setPhotos(event.target.checked ? [...photoIds,photo.id] : photoIds.filter(id => id !== photo.id))}/>
              <span className="ch-photo-tile"><Image src={photo.url!} fill unoptimized sizes="(max-width: 730px) 50vw, 240px" alt=""/></span>
              {checked && <span className="ch-order" aria-hidden="true">{order + 1}</span>}
            </label>
          })}</div>
        </fieldset>
        <details className="ch-guide">
          <summary>{ch.photos.guideTitle}</summary>
          <div className="ch-guide-grid">
            {[photoGuide.goodFront,photoGuide.goodFull,photoGuide.badBlur,photoGuide.badMany].map(asset =>
              <figure key={asset.src}><AssetImage asset={asset} sizes="120px" className="ch-guide-image"/>
                <figcaption>{asset.alt.split(":")[0]}</figcaption></figure>)}
          </div>
          <p className="field-help">{ch.photos.guideGood}</p>
          <p className="field-help">{ch.photos.guideBad}</p>
        </details>
      </section>}

      {step === 2 && <section aria-labelledby="step-heading" className="form-stack">
        <div><h2 id="step-heading" ref={heading} tabIndex={-1}>{ch.style.heading}</h2>
          <p className="field-help">{ch.style.help}</p></div>
        <fieldset className="field-group" disabled={busy}>
          <legend className="sr-only">{ch.confirm.style}</legend>
          {!styles.length && <p>{ch.style.none}</p>}
          <div className="ch-style-grid">{styles.map(item => {
            const sample = styleSamples[item.slug as keyof typeof styleSamples]
            return <label className="ch-style" key={item.id}>
              <input type="radio" name="style" className="ch-hit" value={item.id} checked={styleId === item.id} onChange={() => setStyle(item.id)}/>
              <span className="ch-style-image">{sample ? <AssetImage asset={sample} sizes="(max-width: 730px) 45vw, 220px"/> :
                <span className="ch-style-fallback" aria-hidden="true"><Palette/></span>}
                {sample && <span className="badge badge-overlay ch-style-sample">{ch.style.sampleNote}</span>}
                <span className="ch-style-check" aria-hidden="true"><Check/></span></span>
              <span className="ch-style-text">
                <strong>{styleDisplayName(item)}</strong>
                <span>{item.description}</span>
                {item.hasReferences && <Badge tone="brand">{ch.style.reference}</Badge>}
              </span>
            </label>
          })}</div>
        </fieldset>
      </section>}

      {step === 3 && <section aria-labelledby="step-heading" className="form-stack">
        <div><h2 id="step-heading" ref={heading} tabIndex={-1}>{ch.custom.heading}</h2>
          <p className="field-help">{ch.custom.help}</p></div>
        <div className="ch-options">{optionDefs.map(def => <div key={def.key} className="ch-option">
          <span className="ch-option-label" id={"opt-" + def.key}>{def.label}</span>
          <Segmented label={def.label} disabled={busy} value={options[def.key] as string}
            options={def.values.map(([value,label]) => ({ value,label }))}
            onChange={value => setOptions({ ...options,[def.key]:value })}/>
        </div>)}</div>
        <div className="field">
          <label htmlFor="preserve-notes" className="field-label">{ch.custom.notes}<span className="optional">선택</span></label>
          <textarea id="preserve-notes" rows={3} maxLength={300} value={options.preserveNotes} disabled={busy} aria-describedby="preserve-help"
            onChange={event => setOptions({ ...options,preserveNotes:event.target.value })}/>
          <p className="field-help" id="preserve-help">{ch.custom.notesHelp} · {options.preserveNotes.length}/300</p>
        </div>
      </section>}

      {step === 4 && <section aria-labelledby="step-heading" className="form-stack">
        <h2 id="step-heading" ref={heading} tabIndex={-1}>{ch.confirm.heading}</h2>
        <dl className="ch-summary">
          <div><dt>{ch.confirm.photos}</dt><dd><span className="ch-summary-thumbs">{selected.map((photo,i) =>
            <span key={photo.id} className="ch-summary-thumb"><Image src={photo.url!} fill unoptimized sizes="56px" alt={ch.photos.photoLabel(i + 1)}/>
              <span className="ch-order ch-order-small" aria-hidden="true">{i + 1}</span></span>)}</span></dd>
            <SummaryChange label={ch.confirm.photos} onClick={() => go(1)} disabled={busy}/></div>
          <div><dt>{ch.confirm.style}</dt><dd>{style ? styleDisplayName(style) : "—"}</dd>
            <SummaryChange label={ch.confirm.style} onClick={() => go(2)} disabled={busy}/></div>
          <div><dt>{ch.confirm.custom}</dt><dd>{optionDefs.map(def => def.values.find(([value]) => value === options[def.key])?.[1]).join(" · ")}
            <br/><span className="ch-summary-sub">{ch.confirm.notes}: {options.preserveNotes.trim() || ch.confirm.noNotes}</span></dd>
            <SummaryChange label={ch.confirm.custom} onClick={() => go(3)} disabled={busy}/></div>
        </dl>
        <section className="ch-consent" aria-labelledby="consent-heading">
          <h3 id="consent-heading"><ShieldCheck aria-hidden="true"/> {ch.confirm.consentTitle}</h3>
          {!consentReady ? <Loading label={ch.confirm.checking}/> : hasConsent ? <>
            <p className="ch-consent-agreed"><span><Check aria-hidden="true"/> {ch.confirm.agreed}</span> ·{" "}
              <Link href="/settings/privacy" aria-label={ch.confirm.changeConsentLabel}>{ch.confirm.changeConsent}</Link></p>
            <details className="ch-consent-more"><summary>{ch.confirm.detailMore}</summary><ConsentDetail provider={provider}/></details>
          </> : <>
            <ConsentDetail provider={provider}/>
            <label className="checkbox-label"><input type="checkbox" checked={accepted} disabled={busy}
              onChange={event => setAccepted(event.target.checked)}/> {ch.confirm.checkbox}</label>
          </>}
        </section>
        {error ? <Failure error={error}/> : null}
      </section>}
    </form>

    <StickyActionBar label={ch.create.barLabel} reason={reason}>
      {step > 1 && <Button variant="secondary" disabled={busy} onClick={() => go((step - 1) as Step)}>{ch.create.prev}</Button>}
      <Button type="submit" form="create-form" disabled={busy || Boolean(reason)}>
        {step < 4 ? ch.create.next : busy ? ch.create.submitting : ch.create.submit}</Button>
    </StickyActionBar>
  </div>
}

function SummaryChange({ label,onClick,disabled }: { label:string; onClick:() => void; disabled?:boolean }) {
  return <Button variant="ghost" size="small" onClick={onClick} disabled={disabled} aria-label={ch.confirm.changeLabel(label)}>{ch.confirm.change}</Button>
}

function ConsentDetail({ provider }: { provider:string }) {
  return <div className="ch-consent-detail">
    {provider === "mock" ? <p>{ch.confirm.detailMock}</p> : <>
      <p>{ch.confirm.detailReal}</p>
      <p>{ch.confirm.detailPolicy} <a href="https://platform.openai.com/docs/guides/your-data" target="_blank" rel="noreferrer">{ch.confirm.detailPolicyLink}</a></p>
    </>}
    <p>{ch.confirm.detailKeep}</p>
    <p>{ch.confirm.detailWithdraw}</p>
  </div>
}
