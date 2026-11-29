// Operational cleanup. Dry run by default; pass --apply to change anything.
//   pnpm cleanup                      list stale memory uploads, expired exports and pending deletion jobs
//   pnpm cleanup --apply              remove them and resume pending account deletion jobs
// Local mode keeps PGlite in one process: stop the dev server first.
import { environment } from "../src/lib/config.ts"
import { localDatabase, rpc } from "../src/lib/db.ts"
import { runDeletionJob } from "../src/lib/deletion.ts"
import { removeObjects } from "../src/lib/storage.ts"

const apply = process.argv.includes("--apply")
const privacy = <T>(action: string, data: object = {}) => rpc<T>("last_walk_privacy", action, null, data)

async function main() {
  const media = await privacy<{ id: string; memoryId: string; path: string; thumbPath: string | null }[]>("stale_media")
  console.log(JSON.stringify({ task: "memory_media", count: media.length, apply }))
  if (apply && media.length) {
    await removeObjects("memory-media", media.map(item => item.path))
    await removeObjects("memory-thumbnails", media.map(item => item.thumbPath))
    await privacy("stale_media_purge", { ids: media.map(item => item.id) })
  }

  const exports = await privacy<{ id: string; path: string | null }[]>("export_expired")
  console.log(JSON.stringify({ task: "expired_exports", count: exports.length, apply }))
  if (apply) {
    for (const item of exports) {
      await removeObjects("user-exports", [item.path])
      await privacy("export_purge", { id: item.id })
    }
  }

  const jobs = await privacy<string[]>("deletion_jobs_pending")
  console.log(JSON.stringify({ task: "deletion_jobs", count: jobs.length, apply }))
  if (apply) {
    for (const id of jobs) console.log(JSON.stringify({ jobId: id, status: await runDeletionJob(id) }))
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "정리 실패")
  process.exitCode = 1
}).finally(async () => {
  if (!environment().remote) await (await localDatabase()).close()
}).catch(() => { process.exitCode = 1 })
