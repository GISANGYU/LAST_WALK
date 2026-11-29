import "server-only"
import OpenAI, { toFile } from "openai"
import sharp from "sharp"
import type { Options } from "../contracts.ts"
import { AppError } from "../errors.ts"

type EditInput = {
  photos: Buffer[]; styleReferences: Buffer[]; prompt: string; options: Options; signal?: AbortSignal;
}
export type Usage = { inputTokens?: number; inputTextTokens?: number; inputImageTokens?: number; outputTokens?: number }
type EditResult = { bytes: Buffer; mimeType: string; provider: string; model: string; requestId?: string; usage?: Usage }
interface ImageProvider {
  edit(input: EditInput): Promise<EditResult>;
}

export function imageProvider(provider: "mock" | "openai", model: string): ImageProvider {
  if (provider === "mock") {
    return {
      async edit({ photos, options }) {
        const background = options.background === "forest" ? "#446352" : "#e0c599"
        const photo = await sharp(photos[0]).resize(820, 820, { fit: "contain", background })
          .modulate({ saturation: 0.75 }).png().toBuffer()
        const bytes = await sharp(photo)
          .extend({ top: 102, bottom: 102, left: 102, right: 102, background })
          .composite([{ input: { text: {
            text: '<span foreground="#ffffff" weight="bold">MOCK</span>',
            font: "sans 22", rgba: true, dpi: 144,
          } }, gravity: "south" }]).png().toBuffer()
        return { bytes, mimeType: "image/png", provider, model }
      },
    }
  }
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 235_000, maxRetries: 0, logLevel:"off" })
  return {
    async edit({ photos, styleReferences, prompt, signal }) {
      const image = await Promise.all([
        ...photos.map((bytes, i) => toFile(bytes, "pet-" + (i + 1) + ".webp", { type: "image/webp" })),
        ...styleReferences.map((bytes, i) => toFile(bytes, "style-" + (i + 1) + ".png", { type: "image/png" })),
      ])
      if (!model.startsWith("gpt-image-") && model !== "chatgpt-image-latest") {
        throw new AppError("PROVIDER_REJECTED")
      }
      const highFidelity = /^(gpt-image-1(?:-\d{4}-\d{2}-\d{2})?|gpt-image-1\.5(?:-\d{4}-\d{2}-\d{2})?)$/.test(model)
      const result = await client.images.edit({
        image, model, prompt, n: 1, size: "1024x1024", quality: "medium", output_format: "png",
        ...(highFidelity ? { input_fidelity: "high" as const } : {}),
      }, { signal }).catch(error => {
        if (error instanceof OpenAI.APIError && error.status && error.status >= 400 && error.status < 500 &&
            ![408,409].includes(error.status)) throw new AppError("PROVIDER_REJECTED")
        throw new AppError("PROVIDER_UNKNOWN",{ cause:error })
      })
      const encoded = result.data?.[0]?.b64_json
      if (!encoded) throw new AppError("PROVIDER_REJECTED")
      const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : undefined
      const usage = result.usage ? {
        inputTokens: count(result.usage.input_tokens),
        inputTextTokens: count(result.usage.input_tokens_details?.text_tokens),
        inputImageTokens: count(result.usage.input_tokens_details?.image_tokens),
        outputTokens: count(result.usage.output_tokens),
      } : undefined
      return { bytes: Buffer.from(encoded, "base64"), mimeType: "image/png", provider, model,
        requestId: result._request_id?.slice(0, 200), usage }
    },
  }
}
