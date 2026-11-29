// Registers an immutable pricing version that real-mode reservations use as their cost ceiling.
//   pnpm seed:pricing <pricing.json>
// Copy prices from the provider's official pricing page and record that URL and the date you checked it.
import { readFile } from "node:fs/promises"
import { z } from "zod"
import { environment } from "../src/lib/config.ts"
import { localDatabase, rpc } from "../src/lib/db.ts"

const usd = z.string().regex(/^\d{1,8}(\.\d{1,6})?$/)
const pricingInput = z.strictObject({
  provider: z.literal("openai"),
  model: z.string().min(1).max(120),
  version: z.string().min(1).max(40),
  // Conservative upper bound for one request at the configured size and quality with the maximum number of inputs.
  maxRequestUsd: usd,
  // Optional per-million-token rates; when present, finalized requests get an estimated cost from reported usage.
  usdPerMillion: z.strictObject({ textInput: usd, imageInput: usd, imageOutput: usd }).optional(),
  sourceUrl: z.url().startsWith("https://"),
  checkedOn: z.iso.date(),
  effectiveFrom: z.iso.datetime({ offset: true }),
})

async function main() {
  const file = process.argv[2]
  if (!file) throw new Error("가격표 JSON 파일 경로를 지정해 주세요.")
  const pricing = pricingInput.parse(JSON.parse(await readFile(file, "utf8")))
  const added = await rpc<boolean>("last_walk_admin", "pricing_add", null, {
    provider: pricing.provider, model: pricing.model, version: pricing.version, sourceUrl: pricing.sourceUrl,
    checkedOn: pricing.checkedOn, effectiveFrom: pricing.effectiveFrom,
    unitConfig: { maxRequestUsd: pricing.maxRequestUsd, ...(pricing.usdPerMillion ? { usdPerMillion: pricing.usdPerMillion } : {}) },
  })
  console.log(added ? "가격표 등록 완료" : "같은 모델·버전의 가격표가 이미 있습니다. 새 버전을 사용해 주세요.")
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "가격표 등록 실패")
  process.exitCode = 1
}).finally(async () => {
  if (!environment().remote) await (await localDatabase()).close()
}).catch(() => { process.exitCode = 1 })
