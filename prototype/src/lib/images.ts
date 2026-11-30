import sharp from "sharp"
import { AppError } from "./errors.ts"

export const photoTransferLimit = 2 * 1024 * 1024
const maxPixels = 25_000_000
const types: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }

export async function normalizePhoto(input: Buffer, claimedType: string) {
  if (input.length > photoTransferLimit) throw new AppError("TOO_LARGE")
  try {
    const image = sharp(input, { limitInputPixels: maxPixels, failOn: "warning" })
    const meta = await image.metadata()
    if (!meta.format || !types[meta.format] || types[meta.format] !== claimedType || (meta.pages || 1) !== 1) {
      throw new AppError("INVALID_IMAGE")
    }
    const { data, info } = await image.autoOrient()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84 }).toBuffer({ resolveWithObject: true })
    return { bytes: data, width: info.width, height: info.height }
  } catch {
    throw new AppError("INVALID_IMAGE")
  }
}

export async function normalizeResult(input: Buffer) {
  if (input.length > 24 * 1024 * 1024) throw new Error("OUTPUT_TOO_LARGE")
  const image = sharp(input, { limitInputPixels: maxPixels, failOn: "warning" })
  const meta = await image.metadata()
  if (!meta.format || !types[meta.format] || (meta.pages || 1) !== 1) throw new Error("INVALID_OUTPUT")
  return image.autoOrient().png().toBuffer()
}

/** Memory photos use the same validation as originals plus a 480px thumbnail. */
export async function normalizeMemoryPhoto(input: Buffer, claimedType: string) {
  const photo = await normalizePhoto(input, claimedType)
  const thumbnail = await sharp(photo.bytes).resize(480, 480, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 }).toBuffer()
  return { ...photo, thumbnail }
}
