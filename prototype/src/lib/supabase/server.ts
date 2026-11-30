import "server-only"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { appOrigin,environment } from "../config.ts"
import { AppError } from "../errors.ts"

export async function authClient() {
  const remote = environment().remote
  if (!remote) throw new AppError("UNAVAILABLE")
  const jar = await cookies()
  return createServerClient(remote.url, remote.publishable, {
    cookieOptions: { httpOnly:true, secure:new URL(appOrigin()).protocol === "https:", sameSite:"lax" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: entries => {
        for (const { name, value, options } of entries) jar.set(name, value, options)
      },
    },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  })
}
