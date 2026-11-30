import Link from "next/link"
import { ArrowRight, BookImage, Download, Lock, Mail, Palette, ShieldCheck, ImageUp } from "lucide-react"
import { illustrations, styleSamples } from "@/lib/assets"
import { landing as copy } from "@/copy/public"
import { AssetImage } from "./asset-image"
import { Badge, ButtonLink } from "./ui"

const featureArt = {
  album: { art: illustrations.featureAlbum, icon: BookImage },
  letter: { art: illustrations.featureLetter, icon: Mail },
  character: { art: illustrations.featureCharacter, icon: Palette },
} as const
const trustIcon = { private: Lock, photos: ImageUp, control: Download } as const

/**
 * 비로그인 랜딩(S01). 시선 흐름: 공감(히어로) → 결과 확신(예시) → 방법 → 신뢰 → 행동.
 * 기본(채움) 버튼은 히어로의 1개뿐이고, 하단 반복 CTA는 tonal로 둡니다.
 */
export function Landing() {
  return <div className="lp">
    <section className="lp-hero" aria-labelledby="lp-title">
      <div className="lp-hero-copy">
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1 id="lp-title" className="lp-title">{copy.titleLead}<br/><em>{copy.titleRest}</em></h1>
        <p className="lp-lead">{copy.description}</p>
        <div className="lp-hero-actions">
          <ButtonLink href="/walk" size="large">미디어월 체험 미리보기 <ArrowRight aria-hidden="true"/></ButtonLink>
          <Link href="/login" className="text-button lp-more">{copy.start}</Link>
        </div>
      </div>
      <figure className="lp-hero-art">
        <AssetImage asset={illustrations.hero} priority sizes="(max-width: 730px) 100vw, 560px"/>
        <figcaption><Badge tone="overlay">{copy.heroCaption}</Badge></figcaption>
      </figure>
    </section>

    <section className="lp-section" id="lp-features" aria-labelledby="lp-features-title">
      <h2 id="lp-features-title" className="lp-section-title">{copy.features.title}</h2>
      <ul className="lp-features">
        {copy.features.items.map(item => {
          const { art, icon: Icon } = featureArt[item.key]
          return <li key={item.key}>
            <AssetImage asset={art} sizes="(max-width: 730px) 100vw, 360px" className="lp-feature-art"/>
            <h3><Icon aria-hidden="true"/>{item.title}</h3>
            <p>{item.body}</p>
          </li>
        })}
      </ul>
    </section>

    <section className="lp-section" aria-labelledby="lp-samples-title">
      <div className="lp-section-head">
        <h2 id="lp-samples-title" className="lp-section-title">{copy.samples.title}</h2>
        <p>{copy.samples.description}</p>
      </div>
      <div className="lp-samples">
        <figure className="lp-sample lp-sample-photo">
          <AssetImage asset={styleSamples.reference} sizes="(max-width: 730px) 50vw, 260px"/>
          <figcaption>{copy.samples.photoLabel}</figcaption>
        </figure>
        <ArrowRight className="lp-samples-arrow" aria-hidden="true"/>
        <ul className="lp-sample-list">
          {copy.samples.styles.map(style => <li key={style.key}><figure className="lp-sample">
            <AssetImage asset={styleSamples[style.key]} sizes="(max-width: 730px) 50vw, 260px"/>
            <Badge tone="overlay" className="lp-sample-badge">{copy.samples.badge}</Badge>
            <figcaption>{style.label}</figcaption>
          </figure></li>)}
        </ul>
      </div>
      <p className="lp-caveat">{copy.samples.caveat}</p>
    </section>

    <section className="lp-section" aria-labelledby="lp-steps-title">
      <h2 id="lp-steps-title" className="lp-section-title">{copy.steps.title}</h2>
      <ol className="lp-steps">
        {copy.steps.items.map((step, index) => <li key={step.title}>
          <span className="lp-step-number" aria-hidden="true">{index + 1}</span>
          <div><h3>{step.title}</h3><p>{step.body}</p></div>
        </li>)}
      </ol>
    </section>

    <section className="lp-section lp-trust" aria-labelledby="lp-trust-title">
      <h2 id="lp-trust-title" className="lp-section-title">{copy.trust.title}</h2>
      <ul className="lp-trust-list">
        {copy.trust.items.map(item => {
          const Icon = trustIcon[item.key]
          return <li key={item.key}>
            <span className="lp-trust-icon" aria-hidden="true"><Icon/></span>
            <div><h3>{item.title}</h3><p>{item.body}</p></div>
          </li>
        })}
      </ul>
      <Link href="/privacy-policy" className="text-button lp-policy-link"><ShieldCheck aria-hidden="true"/>{copy.trust.more}</Link>
    </section>

    <section className="lp-closing" aria-labelledby="lp-closing-title">
      <h2 id="lp-closing-title" className="serif">{copy.closing.title}</h2>
      <p>{copy.closing.body}</p>
      <ButtonLink href="/login" variant="tonal" size="large">{copy.closing.action} <ArrowRight aria-hidden="true"/></ButtonLink>
    </section>
  </div>
}
