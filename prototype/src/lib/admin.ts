import "server-only"
import sharp from "sharp"
import type { z } from "zod"
import type { adminGenerationsQuery, adminRange, adminSettingsPatch, reconcileInput } from "./contracts.ts"
import { rpc } from "./db.ts"
import { AppError } from "./errors.ts"
import { normalizeResult } from "./images.ts"
import { outputPath, readObject } from "./storage.ts"

const adminRpc = <T>(action: string, user: string, data: object = {}) => rpc<T>("last_walk_admin", action, user, data)

export const adminRole = (user: string) => adminRpc<{ role: "owner" | "operator" }>("role", user)
export const overview = (user: string, query: z.infer<typeof adminRange>) => adminRpc("overview", user, query)
export const settings = (user: string) => adminRpc("settings", user)
export const updateSettings = (user: string, input: z.infer<typeof adminSettingsPatch>) =>
  adminRpc("settings_update", user, input)

export async function generations(user: string, query: z.infer<typeof adminGenerationsQuery>) {
  const rows = await adminRpc<{ id: string; createdAt: string }[]>("generations", user, query)
  const last = rows.length > 20 ? rows[19] : null
  return { items: rows.slice(0, 20), nextCursor: last ? { cursor: last.createdAt, beforeId: last.id } : null }
}

/**
 * Operator reconciliation. It never calls the image provider again: `verify_output` only inspects the
 * deterministic result object in private Storage and records success when a valid PNG is already there.
 */
export async function reconcile(user: string, id: string, input: z.infer<typeof reconcileInput>) {
  if (input.action !== "verify_output") return adminRpc("reconcile", user, { ...input, id })
  const target = await adminRpc<{ userId: string; petId: string; status: string; leaseExpired: boolean }>(
    "reconcile_target", user, { id })
  if (!(target.status === "unknown" || target.leaseExpired)) throw new AppError("BUSY")
  let valid = false
  try {
    const bytes = await readObject("pet-generations", outputPath(target.userId, target.petId, id))
    valid = (await sharp(bytes, { limitInputPixels: 25_000_000, failOn: "warning" }).metadata()).format === "png"
    if (valid) await normalizeResult(bytes)
  } catch {
    valid = false
  }
  if (!valid) throw new AppError("NOT_FOUND")
  return adminRpc("reconcile", user, { ...input, action: "recover_succeeded", id })
}
