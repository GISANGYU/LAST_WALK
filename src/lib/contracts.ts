import { z } from "zod"

export const policyVersion = "2026-11-28"
export const consentScope = "pet-image-edit"
export const uuid = z.uuid()
const optionalText = (max: number) => z.string().trim().max(max).optional().default("")

/** Today's calendar date in Asia/Seoul as YYYY-MM-DD. */
export function seoulToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
}
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(value + "T00:00:00Z")
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}, "날짜 형식")
// Past or present dates only; a one-day margin covers clients just past midnight in other time zones.
export const pastDate = calendarDate.refine(value => value >= "1950-01-01" &&
  value <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), "날짜 범위")
const optionalDate = z.union([pastDate, z.literal("").transform(() => null), z.null()]).optional()

export const sexes = ["male", "female", "unknown"] as const
export const lifeStatuses = ["living", "deceased", "undisclosed"] as const
export const petInput = z.strictObject({
  name: z.string().trim().min(1).max(40),
  breed: optionalText(80),
  traits: optionalText(500),
  birthDate: optionalDate,
  adoptionDate: optionalDate,
  memorialDate: optionalDate,
  sex: z.union([z.enum(sexes), z.literal("").transform(() => null), z.null()]).optional(),
  lifeStatus: z.enum(lifeStatuses).optional(),
  appearanceNotes: z.string().trim().max(500).optional(),
}).refine(pet => !pet.memorialDate || pet.lifeStatus === "deceased", { path: ["memorialDate"] })
  .refine(pet => !pet.birthDate || !pet.adoptionDate || pet.birthDate <= pet.adoptionDate, { path: ["adoptionDate"] })

export const optionsInput = z.strictObject({
  pose: z.enum(["sitting", "standing"]),
  expression: z.enum(["natural", "happy"]),
  background: z.enum(["solid", "forest"]),
  accessory: z.enum(["none", "scarf"]),
  preserveNotes: optionalText(300),
})
export const generationInput = z.strictObject({
  petId: uuid,
  photoIds: z.array(uuid).min(1).max(3).refine(ids => new Set(ids).size === ids.length),
  styleId: uuid,
  requestKey: uuid,
  parentId: uuid.nullable().default(null),
  options: optionsInput,
})
export const statuses = ["queued", "running", "succeeded", "failed", "unknown", "deleting"] as const
export const statusInput = z.enum(statuses)
export const statusLabel: Record<Status, string> = {
  queued: "생성 대기", running: "생성 중", succeeded: "완료", failed: "생성 실패",
  unknown: "확인 필요", deleting: "삭제 중",
}
export const feedbackInput = z.strictObject({
  similarity: z.number().int().min(1).max(5),
  styleScore: z.number().int().min(1).max(5),
  note: optionalText(300),
})
export const consentInput = z.strictObject({
  policyVersion: z.literal(policyVersion),
  scope: z.literal(consentScope).optional(),
  accepted: z.literal(true),
})
export const emailInput = z.email().max(254)
export const otpInput = z.strictObject({ email: emailInput })
export const verifyInput = z.strictObject({ email: emailInput, token: z.string().trim().regex(/^\d{6,10}$/) })
export const meInput = z.strictObject({
  displayName: z.string().trim().max(40).optional(),
  onboarded: z.boolean().optional(),
})
const cursorPair = { cursor: z.string().pipe(z.iso.datetime({ offset: true })).optional(), beforeId: uuid.optional() }
export const historyInput = z.strictObject({
  ...cursorPair,
  status: statusInput.optional(),
  styleId: uuid.optional(),
  petId: uuid.optional(),
}).refine(x => Boolean(x.cursor) === Boolean(x.beforeId))
export const representativeInput = z.strictObject({ generationId: uuid.nullable() })

export const memoryInput = z.strictObject({
  petId: uuid,
  title: z.string().trim().min(1).max(80),
  body: z.string().max(3000).optional().default(""),
  eventDate: optionalDate,
})
const mediaIds = z.array(uuid).max(5).refine(ids => new Set(ids).size === ids.length)
export const memoryPatch = z.strictObject({
  version: z.number().int().positive(),
  title: z.string().trim().min(1).max(80).optional(),
  body: z.string().max(3000).optional(),
  eventDate: optionalDate,
  mediaIds: mediaIds.optional(),
})
export const finalizeInput = z.strictObject({ version: z.number().int().positive(), mediaIds })
export const memoriesQuery = z.strictObject({
  petId: uuid.optional(),
  view: z.enum(["album", "timeline"]).optional(),
  year: z.union([z.literal("undated"), z.string().regex(/^\d{4}$/)]).optional(),
  cursorDate: calendarDate.optional(),
  cursorId: uuid.optional(),
  cursorNull: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
}).refine(x => !x.cursorId || x.cursorNull === "true" || Boolean(x.cursorDate))

export const letterInput = z.strictObject({
  petId: uuid,
  title: z.string().trim().min(1).max(80),
  body: z.string().max(5000).refine(value => value.trim().length > 0),
  writtenOn: pastDate,
})
export const letterPatch = z.strictObject({
  version: z.number().int().positive(),
  title: z.string().trim().min(1).max(80).optional(),
  body: z.string().max(5000).refine(value => value.trim().length > 0).optional(),
  writtenOn: pastDate.optional(),
})
export const lettersQuery = z.strictObject({
  petId: uuid.optional(),
  cursorDate: calendarDate.optional(),
  cursorId: uuid.optional(),
}).refine(x => Boolean(x.cursorDate) === Boolean(x.cursorId))

const usd = z.string().regex(/^\d{1,8}(\.\d{1,6})?$/)
export const adminRange = z.strictObject({
  from: calendarDate.optional(),
  to: calendarDate.optional(),
  model: z.string().max(120).optional(),
  mode: z.enum(["real", "mock"]).optional(),
})
export const adminGenerationsQuery = z.strictObject({
  ...cursorPair,
  status: statusInput.optional(),
  from: calendarDate.optional(),
  to: calendarDate.optional(),
}).refine(x => Boolean(x.cursor) === Boolean(x.beforeId))
export const adminSettingsPatch = z.strictObject({
  version: z.number().int().positive(),
  enabled: z.boolean().optional(),
  userDailyLimit: z.number().int().min(0).max(100_000).optional(),
  globalDailyLimit: z.number().int().min(0).max(1_000_000).optional(),
  dailyBudgetUsd: usd.nullable().optional(),
  reason: z.string().trim().min(2).max(200),
})
export const reconcileInput = z.strictObject({
  action: z.enum(["verify_output", "resolve_failed", "confirm_cost", "mark_not_charged", "acknowledge_overrun"]),
  reason: z.string().trim().min(2).max(200),
  actualUsd: usd.optional(),
}).refine(x => x.action !== "confirm_cost" || Boolean(x.actualUsd), { path: ["actualUsd"] })

export const deleteConfirmation = "계정 삭제"
export const deleteAccountInput = z.strictObject({
  confirmation: z.literal(deleteConfirmation),
  code: z.string().trim().regex(/^\d{6,10}$/),
})

export const defaultOptions: Options = {
  pose: "sitting", expression: "natural", background: "solid", accessory: "none", preserveNotes: "",
}
export type Options = z.infer<typeof optionsInput>
export type Status = z.infer<typeof statusInput>
export type Feedback = z.infer<typeof feedbackInput>
export type Sex = (typeof sexes)[number]
export type LifeStatus = (typeof lifeStatuses)[number]
export type Photo = { id: string; width: number; height: number; url: string | null; deleting?: boolean }
export type Representative = { id: string; url: string; provider: string; styleName: string; createdAt: string }
export type Pet = {
  id: string; name: string; breed: string | null; traits: string | null; photos: Photo[]; deleting: boolean;
  birthDate: string | null; adoptionDate: string | null; memorialDate: string | null; sex: Sex | null;
  lifeStatus: LifeStatus; appearanceNotes: string | null; createdAt: string; representative: Representative | null;
}
export type Style = { id: string; slug: string; version: number; name: string; description: string; hasReferences: boolean }
export type Generation = {
  id: string; petId: string; petName: string; styleId: string; styleName: string; parentId: string | null;
  status: Status; options: Options; provider: string; model: string; mode: "real" | "mock"; errorCode: string | null;
  createdAt: string; photos: Photo[]; outputUrl: string | null; feedback: Feedback | null; isRepresentative: boolean;
}
export type HistoryPage = { items: Generation[]; nextCursor: { cursor: string; beforeId: string } | null }
export type Profile = {
  userId: string; displayName: string | null; accountStatus: "active" | "deleting"; onboardedAt: string | null;
  createdAt: string; adminRole: "owner" | "operator" | null; petCount: number; storageBytes: number;
  storageLimit: number; email: string | null; demo: boolean;
}
export type MemoryMedia = { id: string; position: number | null; state: "staged" | "ready"; width: number; height: number; url: string; thumbUrl: string }
export type Memory = {
  id: string; petId: string; petName: string; title: string; body: string; eventDate: string | null;
  version: number; status: "draft" | "ready"; createdAt: string; updatedAt: string; media: MemoryMedia[];
}
export type MemoryCursor = { cursorDate: string | null; cursorId: string; cursorNull: boolean }
export type MemoryPage = { items: Memory[]; nextCursor: MemoryCursor | null }
export type Letter = {
  id: string; petId: string; petName: string; title: string; body: string; writtenOn: string;
  version: number; createdAt: string; updatedAt: string;
}
export type LetterPage = { items: Letter[]; nextCursor: { cursorDate: string; cursorId: string } | null }
export type ConsentRecord = { policyVersion: string; scope: string; acceptedAt: string; withdrawnAt: string | null }
export type ExportJob = { id: string; status: string; expiresAt: string; createdAt: string; byteSize: number | null }
