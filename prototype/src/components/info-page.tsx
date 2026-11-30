import Link from "next/link"
import { ArrowLeft, FileWarning } from "lucide-react"
import { info, type InfoBlock, type InfoSection } from "@/copy/public"

/** 정적 정보 페이지(서비스 소개·이용약관·개인정보 처리방침·도움말) 공통 골격. 서버 컴포넌트입니다. */
export function InfoPage({ title, lead, draft, children }: {
  title: string; lead?: string; draft?: boolean; children: React.ReactNode
}) {
  return <article className="info" aria-labelledby="info-title">
    <Link href="/" className="back-link"><ArrowLeft aria-hidden="true"/>{info.back}</Link>
    <header className="info-header">
      <h1 id="info-title">{title}</h1>
      {lead && <p className="info-lead">{lead}</p>}
      {draft && <div className="info-draft" role="note">
        <FileWarning aria-hidden="true"/>
        <div><strong>{info.draft}</strong><span>{info.draftDetail}</span></div>
      </div>}
      {draft && <p className="info-updated">{info.updated}</p>}
    </header>
    {children}
  </article>
}

export function InfoToc({ sections }: { sections: readonly InfoSection[] }) {
  return <nav className="info-toc" aria-label={info.contents}><ol>
    {sections.map(section => <li key={section.id}><a href={"#" + section.id}>{section.title}</a></li>)}
  </ol></nav>
}

export function InfoSections({ sections }: { sections: readonly InfoSection[] }) {
  return <>{sections.map(section => <section key={section.id} id={section.id} className="info-section" aria-labelledby={section.id + "-title"}>
    <h2 id={section.id + "-title"}>{section.title}</h2>
    {section.body.map((block, index) => <Block key={index} block={block}/>)}
  </section>)}</>
}

function Block({ block }: { block: InfoBlock }) {
  if (typeof block === "string") return <p>{block}</p>
  if ("list" in block) return <ul className="info-list">{block.list.map(item => <li key={item}>{item}</li>)}</ul>
  return <p className="info-note">{block.note}</p>
}
