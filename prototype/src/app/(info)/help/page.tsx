import type { Metadata } from "next"
import Link from "next/link"
import { ChevronDown, Mail, Megaphone } from "lucide-react"
import { InfoPage } from "@/components/info-page"
import { contactEmail, help, info } from "@/copy/public"

export const metadata: Metadata = { title: help.title }

export default function HelpPage() {
  return <InfoPage title={help.title} lead={help.lead}>
    <section className="info-section" aria-labelledby="faq-title">
      <h2 id="faq-title">{help.faqTitle}</h2>
      <div className="info-faq">
        {help.faq.map(item => <details key={item.q}>
          <summary><span>{item.q}</span><ChevronDown aria-hidden="true"/></summary>
          <div className="info-faq-body">{item.a.map(line => <p key={line}>{line}</p>)}</div>
        </details>)}
      </div>
      <Link href="/settings/privacy" className="text-button">{help.privacyLink}</Link>
    </section>
    <section className="info-section" id="contact" aria-labelledby="contact-title">
      <h2 id="contact-title">{help.contactTitle}</h2>
      <p>{help.contactBody}</p>
      <a className="info-contact" href={"mailto:" + contactEmail}><Mail aria-hidden="true"/>{contactEmail}
        <span className="badge">{info.temporary}</span></a>
      <p className="info-note">{help.contactNote}</p>
    </section>
    <section className="info-section" id="notice" aria-labelledby="notice-title">
      <h2 id="notice-title">{help.noticeTitle}</h2>
      <p className="info-empty"><Megaphone aria-hidden="true"/>{help.noticeEmpty}</p>
    </section>
  </InfoPage>
}
