"use client"

import Image from "next/image"
import type { Asset } from "@/lib/assets"

/**
 * Renders a Codex-delivered image, or a quiet placeholder while `asset.ready` is false.
 * The placeholder keeps the final aspect ratio so layouts do not shift when the image arrives.
 */
export function AssetImage({ asset, sizes, priority, className }: {
  asset: Asset; sizes: string; priority?: boolean; className?: string;
}) {
  const ratio = asset.width + " / " + asset.height
  if (!asset.ready) {
    return <span className={"asset-image asset-placeholder" + (className ? " " + className : "")} style={{ aspectRatio: ratio }}
      role="img" aria-label={asset.alt + " (준비 중)"}/>
  }
  return <span className={"asset-image" + (className ? " " + className : "")} style={{ aspectRatio: ratio }}>
    <Image src={asset.src} alt={asset.alt} fill sizes={sizes} priority={priority}/>
  </span>
}

/** EmptyState `art` prop helper: undefined until the illustration exists. */
export function artOf(asset: Asset) {
  return asset.ready ? { src: asset.src, alt: asset.alt } : undefined
}
