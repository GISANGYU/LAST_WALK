"use client"

import Image from "next/image"
import Link from "next/link"
import { ChevronRight, PawPrint, Plus } from "lucide-react"
import type { Pet } from "@/lib/contracts"
import { illustrations, styleSamples } from "@/lib/assets"
import { ch, styleDisplayName } from "@/copy/character"
import { useData } from "./client"
import { AssetImage, artOf } from "./asset-image"
import { ButtonLink, EmptyState, Failure, Loading } from "./ui"

const samples = (["storybook","npc","soft-3d"] as const).map(slug => ({ slug,asset:styleSamples[slug] }))

export function Studio() {
  const pets = useData<Pet[]>("/pets")
  const available = pets.data?.filter(pet => !pet.deleting)
  return <div className="form-page ch-studio">
    <div className="page-heading"><div><h1>{ch.studio.title}</h1><p>{ch.studio.intro}</p></div></div>
    {pets.error ? <Failure error={pets.error} retry={pets.refresh}/> : !available ? <Loading/> : available.length ?
      <section aria-labelledby="studio-pick">
        <h2 id="studio-pick" className="sr-only">{ch.studio.pickLabel}</h2>
        <ul className="ch-pick-list">{available.map(pet => {
          const photo = pet.representative?.url || pet.photos[0]?.url
          return <li key={pet.id}><Link className="ch-pick" href={"/create/" + pet.id}>
            <span className="ch-pick-thumb">{photo ? <Image unoptimized src={photo} fill sizes="64px" alt=""/> : <PawPrint aria-hidden="true"/>}</span>
            <span className="ch-pick-text"><strong>{pet.name}</strong>
              <small>{pet.photos.length ? ch.studio.photos(pet.photos.length) : ch.studio.noPhotos}</small></span>
            <ChevronRight className="ch-pick-arrow" aria-hidden="true"/>
          </Link></li>
        })}</ul>
        <Link href="/history" className="text-button ch-studio-history">{ch.studio.history} <ChevronRight aria-hidden="true"/></Link>
      </section> :
      <EmptyState title={ch.studio.emptyTitle} description={ch.studio.emptyText} art={artOf(illustrations.emptyPet)}
        action={<ButtonLink href="/pets/new"><Plus aria-hidden="true"/> {ch.studio.emptyAction}</ButtonLink>}/>}
    <section className="ch-samples" aria-labelledby="studio-samples">
      <h2 id="studio-samples">{ch.studio.samplesTitle}</h2>
      <p className="field-help">{ch.studio.samplesNote}</p>
      <div className="ch-samples-grid">{samples.map(({ slug,asset }) => <figure key={slug}>
        <AssetImage asset={asset} sizes="(max-width: 730px) 33vw, 220px"/>
        <figcaption>{styleDisplayName({ slug,name:slug })}</figcaption>
      </figure>)}</div>
    </section>
    <p className="field-help ch-studio-note">{ch.studio.note}</p>
  </div>
}
