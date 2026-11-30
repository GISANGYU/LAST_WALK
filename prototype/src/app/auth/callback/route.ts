import { NextResponse } from "next/server"
import { appOrigin } from "@/lib/config"
import { authClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const origin = appOrigin()
  try {
    const client = await authClient()
    const code = params.get("code")
    const hash = params.get("token_hash")
    const result = code ? await client.auth.exchangeCodeForSession(code)
      : hash && params.get("type") === "email" ? await client.auth.verifyOtp({ token_hash: hash, type: "email" })
      : null
    if (result && !result.error) return NextResponse.redirect(new URL("/", origin))
  } catch {
    // The full callback URL may contain a credential.
  }
  return NextResponse.redirect(new URL("/login?error=link", origin))
}
