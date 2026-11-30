import "server-only"
import { deleteAuthUser } from "./auth-admin.ts"
import { rpc } from "./db.ts"
import { AppError } from "./errors.ts"
import { listUserObjects, removeObjects, userBuckets, type UserBucket } from "./storage.ts"

const privacy = <T>(action: string, user: string | null, data: object = {}) => rpc<T>("last_walk_privacy", action, user, data)

class JobFailure extends Error {}

/** Runs or resumes one deletion job. Each phase is idempotent so a failed job can be retried from the start. */
export async function runDeletionJob(jobId: string): Promise<string> {
  const claim = await privacy<{ claimed: boolean; status: string; userId: string | null }>("job_claim", null, { id: jobId })
  if (!claim.claimed) return claim.status
  const phase = (name: string) => privacy("job_phase", null, { id: jobId, phase: name })
  try {
    const userId = claim.userId
    await phase("generations")
    if (await privacy<number>("job_running_generations", null, { id: jobId }) > 0) throw new JobFailure("GENERATION_RUNNING")

    await phase("objects")
    const manifest = await privacy<{ bucket: UserBucket; path: string }[]>("job_manifest", null, { id: jobId })
    for (const bucket of userBuckets) {
      const paths = manifest.filter(item => item.bucket === bucket).map(item => item.path)
      if (!paths.length) continue
      await removeObjects(bucket, paths)
      await privacy("job_manifest_removed", null, { id: jobId, bucket, paths })
    }
    if (userId) {
      // Sweep the user's prefixes too, so objects written by late requests are not left behind.
      for (const bucket of userBuckets) await removeObjects(bucket, await listUserObjects(bucket, userId))
      await phase("verify")
      for (const bucket of userBuckets) {
        if ((await listUserObjects(bucket, userId)).length) throw new JobFailure("STORAGE_REMAINING")
      }
    }

    await phase("rows")
    await privacy("job_delete_rows", null, { id: jobId })
    if (userId) await deleteAuthUser(userId)
    await privacy("job_finish", null, { id: jobId })
    return "succeeded"
  } catch (error) {
    const code = error instanceof JobFailure ? error.message : error instanceof AppError ? error.code : "INTERNAL"
    console.error(JSON.stringify({ event: "deletion_job_failed", jobId, code }))
    await privacy("job_fail", null, { id: jobId, errorCode: code }).catch(() => undefined)
    return "failed"
  }
}
