import type { Metadata } from "next"
import { InfoPage, InfoSections, InfoToc } from "@/components/info-page"
import { privacyPolicy } from "@/copy/public"

export const metadata: Metadata = { title: privacyPolicy.title }

export default function PrivacyPolicyPage() {
  return <InfoPage title={privacyPolicy.title} lead={privacyPolicy.lead} draft>
    <InfoToc sections={privacyPolicy.sections}/>
    <InfoSections sections={privacyPolicy.sections}/>
  </InfoPage>
}
