// Grants or disables an admin role for an explicitly named account. There is no self-service promotion.
//   pnpm admin:grant <user-uuid> owner|operator
//   pnpm admin:grant <user-uuid> operator --disable
import { z } from "zod"
import { environment } from "../src/lib/config.ts"
import { localDatabase, rpc } from "../src/lib/db.ts"

const [userId, role] = process.argv.slice(2)
const disable = process.argv.includes("--disable")

async function main() {
  const input = z.object({ userId: z.uuid(), role: z.enum(["owner", "operator"]) }).parse({ userId, role })
  // Requires an existing, active profile so a typo cannot create a role for an unknown account.
  await rpc("last_walk", "me", input.userId)
  const result = await rpc("last_walk_admin", "grant", null, { ...input, enabled: !disable })
  console.log(JSON.stringify({ ...(result as object), enabled: !disable }))
}

main().catch(error => {
  console.error(error instanceof z.ZodError ? "사용법: pnpm admin:grant <user-uuid> owner|operator [--disable]"
    : error instanceof Error ? error.message : "관리자 지정 실패")
  process.exitCode = 1
}).finally(async () => {
  if (!environment().remote) await (await localDatabase()).close()
}).catch(() => { process.exitCode = 1 })
