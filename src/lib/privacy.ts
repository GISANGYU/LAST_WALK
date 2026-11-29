import "server-only"
import { createHash, randomBytes, randomUUID } from "node:crypto"
import type { z } from "zod"
import { requestReauth, revokeSessions, verifyReauth, type SessionUser } from "./auth.ts"
import { runDeletionJob } from "./deletion.ts"
import type { ConsentRecord, ExportJob, deleteAccountInput } from "./contracts.ts"
import { db, rpc } from "./db.ts"
import { AppError } from "./errors.ts"
import { fileResponse } from "./service.ts"
import { exportPath, saveObject, signedAsset } from "./storage.ts"

const privacy = <T>(action: string, user: string | null, data: object = {}) => rpc<T>("last_walk_privacy", action, user, data)
const hash = (value: string) => createHash("sha256").update(value).digest("hex")

export async function rateHit(key: string, limit: number, windowSeconds: number) {
  await privacy("rate_hit", null, { key: key.slice(0, 120), limit, windowSeconds })
}

export const consentStatus = (user: string) => db<ConsentRecord[]>("consent_status", user)
export const withdrawConsent = (user: string) => db("consent_withdraw", user)

type ExportData = {
  pets: { id: string }[]; photos: { id: string }[]; generations: { id: string; status: string }[];
  memories: { id: string; media: { id: string }[] }[]
}

/** Builds the JSON export and a manifest of per-file links that each require the owner's session. */
export async function createExport(user: string) {
  const id = randomUUID()
  const data = await privacy<ExportData>("export_begin", user, { id })
  const files = [
    ...data.photos.map(photo => ({ kind: "pet-photo", id: photo.id, url: "/api/photos/" + photo.id + "/file" })),
    ...data.generations.filter(item => item.status === "succeeded")
      .map(item => ({ kind: "generation", id: item.id, url: "/api/generations/" + item.id + "/download" })),
    ...data.memories.flatMap(memory => memory.media.map(media =>
      ({ kind: "memory-photo", id: media.id, url: "/api/memory-media/" + media.id + "/file" }))),
  ]
  const body = Buffer.from(JSON.stringify({ ...data, files: {
    note: "각 파일 링크는 로그인한 본인 계정에서만 열립니다. 링크 자체에는 권한이 없습니다.", items: files,
  } }, null, 2))
  const path = exportPath(user, id)
  try {
    await saveObject("user-exports", path, body)
  } catch (error) {
    await privacy("export_finish", user, { id }).catch(() => undefined)
    throw error
  }
  return presentExport(await privacy<ExportJob & { path: string | null }>("export_finish", user, { id, path, size: body.length }))
}

async function presentExport({ path, ...job }: ExportJob & { path: string | null }) {
  return { ...job, manifestUrl: path ? await signedAsset("user-exports", path, job.id, true) : null }
}

export async function getExport(user: string, id: string) {
  return presentExport(await privacy<ExportJob & { path: string | null }>("export", user, { id }))
}

export const listExports = (user: string) => privacy<ExportJob[]>("exports", user)

export async function exportFile(user: string, id: string) {
  const job = await privacy<{ path: string | null }>("export", user, { id })
  if (!job.path) throw new AppError("NOT_FOUND")
  return fileResponse("user-exports", job.path, id, true, "last-walk-export-" + id + ".json")
}

export async function startReauth(user: SessionUser) {
  await rateHit("reauth:" + user.id, 5, 600)
  return requestReauth(user)
}

export async function deleteAccount(user: SessionUser, input: z.infer<typeof deleteAccountInput>) {
  await rateHit("delete:" + user.id, 5, 600)
  await verifyReauth(user, input.code)
  const receipt = randomBytes(32).toString("hex")
  const job = await privacy<{ id: string; status: string }>("account_delete_begin", user.id, { receiptHash: hash(receipt) })
  // From here on every API call and direct read sees account_status='deleting'.
  try { await revokeSessions(user.id) } catch {
    console.error(JSON.stringify({ event: "session_revoke_failed", jobId: job.id }))
  }
  const status = await runDeletionJob(job.id)
  return { jobId: job.id, receipt, status }
}

function receiptHash(receipt: string | null) {
  if (!receipt || !/^[a-f0-9]{64}$/.test(receipt)) throw new AppError("NOT_FOUND")
  return hash(receipt)
}

export async function deletionStatus(receipt: string | null) {
  const receiptKey = receiptHash(receipt)
  await rateHit("receipt:" + receiptKey, 30, 60)
  return privacy<{ status: string; phase: string; updatedAt: string; retryable: boolean }>(
    "deletion_status", null, { receiptHash: receiptKey })
}

export async function resumeDeletion(receipt: string | null) {
  const receiptKey = receiptHash(receipt)
  await rateHit("resume:" + receiptKey, 6, 60)
  const { id } = await privacy<{ id: string }>("deletion_job_by_receipt", null, { receiptHash: receiptKey })
  await runDeletionJob(id)
  return deletionStatus(receipt)
}

export { runDeletionJob }
export const deletionJob = (user: string, id: string) => privacy("deletion_job", user, { id })
