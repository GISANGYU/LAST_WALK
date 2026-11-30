import "server-only"
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto"
import { cookies } from "next/headers"
import { environment, appOrigin } from "./config.ts"
import { emailInput, uuid, verifyInput } from "./contracts.ts"
import { localDatabase } from "./db.ts"
import { AppError } from "./errors.ts"
import { admin } from "./supabase/admin.ts"
export { deleteAuthUser } from "./auth-admin.ts"
import { authClient } from "./supabase/server.ts"

const tokenName = "last-walk-demo"
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex")
export type SessionUser = { id: string; demo: boolean; email: string | null }

export async function currentUser(): Promise<SessionUser> {
  if (environment().remote) {
    const client = await authClient()
    const { data } = await client.auth.getUser()
    if (data.user) return { id: uuid.parse(data.user.id), demo: false, email: data.user.email ?? null }
  } else {
    const token = (await cookies()).get(tokenName)?.value
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      const db = await localDatabase()
      const { rows } = await db.query<{ user_id: string }>(
        "select user_id from local_demo.sessions where token_hash=$1 and expires_at>now()", [tokenHash(token)],
      )
      if (rows[0]) return { id: rows[0].user_id, demo: true, email: null }
    }
  }
  throw new AppError("UNAUTHENTICATED")
}

/** Sends an email OTP / magic link. The response never reveals whether the account exists. */
export async function login(body: unknown) {
  if (environment().remote) {
    const email = emailInput.parse((body as { email?: unknown } | null)?.email)
    const client = await authClient()
    const { error } = await client.auth.signInWithOtp({
      email, options: { emailRedirectTo: new URL("/auth/callback", appOrigin()).href },
    })
    if (error) throw new AppError(error.status === 429 ? "RATE_LIMIT" : "UNAVAILABLE")
    return { sent: true }
  }
  const jar = await cookies()
  try {
    await currentUser()
    return { sent: false }
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== "UNAUTHENTICATED") throw error
  }
  const db = await localDatabase()
  const id = randomUUID()
  const token = randomBytes(32).toString("hex")
  await db.transaction(async tx => {
    await tx.query("insert into auth.users(id) values($1)", [id])
    await tx.query("insert into local_demo.sessions(token_hash,user_id) values($1,$2)", [tokenHash(token), id])
  })
  jar.set(tokenName, token, {
    httpOnly: true, secure: new URL(appOrigin()).protocol === "https:",
    sameSite: "lax", path: "/", maxAge: 7 * 24 * 3600,
  })
  return { sent: false }
}

export async function verifyOtp(body: unknown) {
  if (!environment().remote) throw new AppError("NOT_FOUND")
  const { email, token } = verifyInput.parse(body)
  const client = await authClient()
  const { data, error } = await client.auth.verifyOtp({ email, token, type: "email" })
  if (error || !data.user) throw new AppError(error?.status === 429 ? "RATE_LIMIT" : "INVALID_CODE")
  return { verified: true }
}

export async function logout() {
  if (environment().remote) {
    const client = await authClient()
    const { error } = await client.auth.signOut({ scope: "local" })
    if (error && error.status !== 401 && error.status !== 403) throw new AppError("UNAVAILABLE")
  } else {
    const jar = await cookies()
    const token = jar.get(tokenName)?.value
    if (token) {
      const db = await localDatabase()
      await db.query("delete from local_demo.sessions where token_hash=$1", [tokenHash(token)])
    }
    jar.delete(tokenName)
  }
}

/**
 * Starts a fresh proof of identity for sensitive actions. An existing session alone is not enough:
 * the remote mode emails a one-time code; the local demo returns a short-lived code that is only shown on screen.
 */
export async function requestReauth(user: SessionUser) {
  if (environment().remote) {
    if (!user.email) throw new AppError("UNAVAILABLE")
    const client = await authClient()
    const { error } = await client.auth.signInWithOtp({ email: user.email, options: { shouldCreateUser: false } })
    if (error) throw new AppError(error.status === 429 ? "RATE_LIMIT" : "UNAVAILABLE")
    return { sent: true, demoCode: null }
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0")
  const db = await localDatabase()
  await db.query(`insert into local_demo.reauth_codes(user_id,code_hash,expires_at) values($1,$2,now()+interval '10 minutes')
    on conflict(user_id) do update set code_hash=excluded.code_hash, expires_at=excluded.expires_at`, [user.id, tokenHash(code)])
  return { sent: false, demoCode: code }
}

export async function verifyReauth(user: SessionUser, code: string) {
  if (environment().remote) {
    if (!user.email) throw new AppError("INVALID_CODE")
    const client = await authClient()
    const { data, error } = await client.auth.verifyOtp({ email: user.email, token: code, type: "email" })
    if (error || data.user?.id !== user.id) throw new AppError("INVALID_CODE")
    return
  }
  const db = await localDatabase()
  const { rows } = await db.query<{ code_hash: string }>(
    "delete from local_demo.reauth_codes where user_id=$1 and expires_at>now() returning code_hash", [user.id])
  const expected = rows[0]?.code_hash
  const actual = tokenHash(code)
  if (!expected || !timingSafeEqual(Buffer.from(expected), Buffer.from(actual))) throw new AppError("INVALID_CODE")
}

/** Revokes every session of the user that can be revoked and clears this browser's cookies. */
export async function revokeSessions(userId: string) {
  if (environment().remote) {
    const client = await authClient()
    const { data } = await client.auth.getSession()
    if (data.session?.access_token) {
      const { error } = await admin().auth.admin.signOut(data.session.access_token, "global")
      if (error && error.status !== 401 && error.status !== 404) throw new AppError("UNAVAILABLE")
    }
    await client.auth.signOut({ scope: "local" }).catch(() => undefined)
    return
  }
  const db = await localDatabase()
  await db.query("delete from local_demo.sessions where user_id=$1", [userId])
  ;(await cookies()).delete(tokenName)
}
