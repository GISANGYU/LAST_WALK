"use client"

import { useEffect } from "react"
import { House, RotateCcw } from "lucide-react"
import { AssetImage } from "@/components/asset-image"
import { Button, ButtonLink } from "@/components/ui"
import { illustrations } from "@/lib/assets"
import { lost } from "@/copy/public"

/** 예상하지 못한 오류(S01 404/오류). 다시 시도(retry)가 기본 행동이고 홈은 보조입니다. */
export default function ErrorPage({ error, retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  useEffect(() => { console.error(error) },[error])
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : undefined
  return <section className="lost" aria-labelledby="lost-title" role="alert">
    <AssetImage asset={illustrations.notFound} sizes="(max-width: 520px) 80vw, 360px" className="lost-art"/>
    <h1 id="lost-title" className="serif">{lost.errorTitle}</h1>
    <p>{lost.errorBody}</p>
    <div className="lost-actions">
      <Button size="large" onClick={() => (retry ?? reset)?.()}><RotateCcw aria-hidden="true"/>{lost.retry}</Button>
      <ButtonLink href="/" variant="secondary" size="large"><House aria-hidden="true"/>{lost.home}</ButtonLink>
    </div>
    {digest && <p className="lost-code">{lost.errorCode} {digest}</p>}
  </section>
}
