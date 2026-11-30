import "server-only"
import { environment } from "./config.ts"
import { localDatabase } from "./db.ts"
import { AppError } from "./errors.ts"
import { admin } from "./supabase/admin.ts"

/** Removes the Auth user. Safe outside a request (CLI job resumption) and idempotent. */
export async function deleteAuthUser(userId: string) {
  if (environment().remote) {
    const { error } = await admin().auth.admin.deleteUser(userId)
    if (error && error.status !== 404) throw new AppError("UNAVAILABLE")
    return
  }
  const db = await localDatabase()
  await db.transaction(async tx => {
    await tx.query("delete from local_demo.sessions where user_id=$1", [userId])
    await tx.query("delete from local_demo.reauth_codes where user_id=$1", [userId])
    await tx.query("delete from auth.users where id=$1", [userId])
  })
}
