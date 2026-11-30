import "server-only"
import { createHash } from "node:crypto"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { AppError } from "./errors.ts"

export function appOrigin() {
  if (process.env.APP_ORIGIN) return new URL(process.env.APP_ORIGIN).origin
  if (process.env.NODE_ENV === "production") {
    throw new AppError("UNAVAILABLE")
  }
  return "http://localhost:3000"
}

export function environment() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  const configured = [url, publishable, secret].some(Boolean)
  const development = process.env.NODE_ENV !== "production" && !process.env.VERCEL
  const provider = process.env.AI_PROVIDER || (development ? "mock" : "openai")
  const model = provider === "mock" ? "mock-photo-v1" : process.env.AI_IMAGE_MODEL
  if ((configured && (!url || !publishable || !secret)) ||
      (!configured && (!development || provider !== "mock")) ||
      (provider === "mock" && !development) ||
      (provider !== "mock" && (provider !== "openai" || !model || !process.env.OPENAI_API_KEY))) {
    throw new AppError("UNAVAILABLE")
  }
  return {
    remote: url && publishable && secret ? { url, publishable, secret } : null,
    provider: provider as "mock" | "openai",
    model: model!,
  }
}

/**
 * Local demo data lives outside the project by default so database writes never mix with the files the
 * dev server watches. Override with LAST_WALK_LOCAL_DIR (keep it outside the project).
 */
export function localRoot() {
  if (process.env.LAST_WALK_LOCAL_DIR) return resolve(/*turbopackIgnore: true*/ process.env.LAST_WALK_LOCAL_DIR)
  const base = process.env.LOCALAPPDATA || process.env.XDG_DATA_HOME || join(homedir(), ".local", "share")
  const project = createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12)
  return join(/*turbopackIgnore: true*/ base, "last-walk", project)
}

/** Environment limits seed ai_settings once; the table is the runtime source of truth. */
export function limit(name: "AI_DAILY_USER_LIMIT" | "AI_DAILY_GLOBAL_LIMIT", fallback: number) {
  const value = process.env[name] === undefined ? fallback : Number(process.env[name])
  if (!Number.isSafeInteger(value) || value < 0 || value > 100_000) throw new AppError("UNAVAILABLE")
  return value
}

export function settingsSeed() {
  const budget = process.env.AI_DAILY_BUDGET_USD?.trim()
  if (budget && !/^\d+(\.\d{1,6})?$/.test(budget)) throw new AppError("UNAVAILABLE")
  return {
    userLimit: limit("AI_DAILY_USER_LIMIT", 5),
    globalLimit: limit("AI_DAILY_GLOBAL_LIMIT", 30),
    budgetUsd: budget || "",
  }
}

export function storageLimit() {
  const raw = process.env.AI_MAX_STORAGE_BYTES
  const value = raw === undefined || raw === "" ? 200 * 1024 * 1024 : Number(raw)
  if (!Number.isSafeInteger(value) || value < 1024 * 1024) throw new AppError("UNAVAILABLE")
  return value
}
