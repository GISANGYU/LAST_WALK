import type { Metadata } from "next"
import { House } from "lucide-react"
import { AssetImage } from "@/components/asset-image"
import { ButtonLink } from "@/components/ui"
import { illustrations } from "@/lib/assets"
import { lost } from "@/copy/public"

export const metadata: Metadata = { title: lost.title }

export default function NotFound() {
  return <section className="lost" aria-labelledby="lost-title">
    <AssetImage asset={illustrations.notFound} sizes="(max-width: 520px) 80vw, 360px" className="lost-art"/>
    <h1 id="lost-title" className="serif">{lost.title}</h1>
    <p>{lost.body}</p>
    <ButtonLink href="/" size="large"><House aria-hidden="true"/>{lost.home}</ButtonLink>
  </section>
}
