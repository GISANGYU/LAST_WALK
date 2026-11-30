import "server-only"
import { createClient } from "@supabase/supabase-js"
import { environment } from "../config.ts"
import { AppError } from "../errors.ts"
import type { Database } from "../../types/database.ts"

export function admin() {
  const remote = environment().remote
  if (!remote) throw new AppError("UNAVAILABLE")
  return createClient<Database>(remote.url, remote.secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  })
}
