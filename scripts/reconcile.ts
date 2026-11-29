import { stat } from "node:fs/promises"
import { join } from "node:path"
import sharp from "sharp"
import { environment,localRoot } from "../src/lib/config.ts"
import { uuid } from "../src/lib/contracts.ts"
import { db,localDatabase } from "../src/lib/db.ts"
import { normalizeResult } from "../src/lib/images.ts"
import { checkedPath,outputPath,readObject,removeObjects,type Bucket } from "../src/lib/storage.ts"
import { admin } from "../src/lib/supabase/admin.ts"

type Item = { id:string; user_id:string; pet_id:string; status:"running" | "unknown" }
const args = process.argv.slice(2)
const apply = args.includes("--apply")
const flagValue = (flag: string) => args.includes(flag) ? args[args.indexOf(flag)+1] || "" : undefined

async function objectDate(bucket: Bucket,path: string): Promise<number | null> {
  checkedPath(bucket,path)
  if (environment().remote) {
    const storage = admin().storage.from(bucket)
    const exists = await storage.exists(path)
    if (!exists.data) return null
    const { data,error } = await storage.info(path)
    if (error) throw error
    return Date.parse(data.createdAt)
  }
  try { return (await stat(join(localRoot(),"files",bucket,path))).mtimeMs }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
    throw error
  }
}

async function checkOrphan(path: string) {
  const bucket = "pet-originals"
  const created = await objectDate(bucket,path)
  if (created === null) {
    console.log("파일이 이미 없습니다.")
    return
  }
  if (!Number.isFinite(created) || Date.now() - created < 60 * 60_000) {
    throw new Error("생성 후 1시간이 지난 객체만 정리할 수 있습니다.")
  }
  if (await db<boolean>("cleanup_check",null,{ path })) {
    console.log("원본 레코드가 존재합니다.")
    return
  }
  console.log(apply ? "고아 원본 객체 삭제" : "고아 원본 객체 삭제 예정")
  if (apply) await removeObjects(bucket,[path])
}

async function main() {
  const orphan = flagValue("--orphan")
  const resolve = flagValue("--resolve-failed")
  if (orphan !== undefined && resolve !== undefined) throw new Error("한 번에 한 가지 복구 작업을 선택해 주세요.")
  if (orphan !== undefined) return checkOrphan(orphan)
  const id = resolve === undefined ? undefined : uuid.parse(resolve)
  const items = await db<Item[]>("recover_list",null,{ id })
  if (id && !items.length) throw new Error("수동 확인 대기 중인 실행을 찾을 수 없습니다.")
  for (const item of items) {
    const path = outputPath(item.user_id,item.pet_id,item.id)
    let hasResult = false
    try {
      if (await objectDate("pet-generations",path) !== null) {
        const bytes = await readObject("pet-generations",path)
        if ((await sharp(bytes,{ limitInputPixels:25_000_000,failOn:"warning" }).metadata()).format === "png") {
          await normalizeResult(bytes)
          hasResult = true
        } else {
          throw new Error("INVALID_OUTPUT")
        }
      }
    } catch {
      console.error(JSON.stringify({ event:"recovery_storage_check_failed",generationId:item.id }))
      process.exitCode = 1
      continue
    }
    if (!hasResult && !resolve && item.status === "unknown") {
      console.log(JSON.stringify({ generationId:item.id,action:"operator_review_required" }))
      continue
    }
    if (resolve && item.status !== "unknown" && !hasResult) {
      throw new Error("일반 복구를 먼저 실행해 확인 필요 상태로 전환해 주세요.")
    }
    const resolution = hasResult ? "succeeded" : resolve ? "failed" : "unknown"
    console.log(JSON.stringify({ generationId:item.id,action:resolution,apply }))
    if (apply) await db("recover_one",item.user_id,{
      id:item.id, ...(hasResult ? { path } : resolve ? { resolution:"failed" } : {}),
    })
  }
  if (!items.length) console.log("복구가 필요한 실행이 없습니다.")
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "복구 실패")
  process.exitCode = 1
}).finally(async () => {
  if (!environment().remote) await (await localDatabase()).close()
}).catch(() => { process.exitCode = 1 })
