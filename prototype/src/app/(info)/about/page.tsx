import type { Metadata } from "next"
import { ArrowRight } from "lucide-react"
import { InfoPage, InfoSections } from "@/components/info-page"
import { ButtonLink } from "@/components/ui"
import { about, landing } from "@/copy/public"

export const metadata: Metadata = { title: about.title }

export default function AboutPage() {
  return <InfoPage title={about.title} lead={about.lead}>
    <InfoSections sections={about.sections}/>
    <div className="info-cta">
      <ButtonLink href="/login" size="large">{landing.start} <ArrowRight aria-hidden="true"/></ButtonLink>
    </div>
  </InfoPage>
}
