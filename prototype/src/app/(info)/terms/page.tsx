import type { Metadata } from "next"
import { InfoPage, InfoSections, InfoToc } from "@/components/info-page"
import { terms } from "@/copy/public"

export const metadata: Metadata = { title: terms.title }

export default function TermsPage() {
  return <InfoPage title={terms.title} lead={terms.lead} draft>
    <InfoToc sections={terms.sections}/>
    <InfoSections sections={terms.sections}/>
  </InfoPage>
}
