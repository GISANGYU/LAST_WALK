import "server-only"
import { mkdir } from "node:fs/promises"
import { join } from "node:path"
import { environment, localRoot, settingsSeed } from "./config.ts"
import { databaseError } from "./errors.ts"
import { initializeLocal } from "./local-platform.ts"
import { admin } from "./supabase/admin.ts"
import type { Json } from "../types/database.ts"

const cache = globalThis as typeof globalThis & { lastWalkDatabase?: ReturnType<typeof initializeLocal> }
export type Rpc = "last_walk" | "last_walk_memory" | "last_walk_admin" | "last_walk_privacy"

export function localDatabase() {
  if (!cache.lastWalkDatabase) {
    const dir = join(localRoot(), "postgres")
    cache.lastWalkDatabase = mkdir(dir, { recursive: true }).then(() => initializeLocal(dir))
      .then(async local => {
        // Environment limits seed the settings row once; admin changes always win afterwards.
        await local.query("select public.last_walk_admin('settings_seed',null,$1)", [JSON.stringify(settingsSeed())])
        return local
      })
      .catch(error => {
        delete cache.lastWalkDatabase
        throw error
      })
  }
  return cache.lastWalkDatabase
}

export async function rpc<T>(fn: Rpc, action: string, user: string | null, data: object = {}): Promise<T> {
  if (environment().remote) {
    const { data: result, error } = await admin().rpc(fn, {
      p_action: action, p_user: user as string, p_data: data as Json,
    })
    if (error) throw databaseError(error)
    return result as T
  }
  try {
    const local = await localDatabase()
    const { rows } = await local.query<{ result: T }>(
      "select public." + fn + "($1,$2,$3) as result",
      [action, user, JSON.stringify(data)],
    )
    return rows[0].result
  } catch (error) {
    console.error(JSON.stringify({ event: "local_database_error", fn, action, code: (error as { code?: string }).code }))
    throw databaseError(error as { message?: string; code?: string })
  }
}

export function db<T>(action: string, user: string | null, data: object = {}): Promise<T> {
  return rpc<T>("last_walk", action, user, data)
}
