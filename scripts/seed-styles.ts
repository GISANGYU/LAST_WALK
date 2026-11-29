import { randomUUID,createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { z } from "zod"
import { environment } from "../src/lib/config.ts"
import { normalizeResult } from "../src/lib/images.ts"
import { readObject,saveObject } from "../src/lib/storage.ts"
import { admin } from "../src/lib/supabase/admin.ts"

const styleInput = z.strictObject({
  slug:z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
  version:z.number().int().positive().max(2_147_483_647),
  name:z.string().trim().min(1).max(60),
  description:z.string().trim().min(1).max(240),
  promptTemplate:z.string().trim().min(1).max(4000),
  references:z.array(z.string().min(1)).max(2).default([]),
})

async function main() {
  const file = process.argv[2]
  if (!file) throw new Error("스타일 설명 JSON의 파일 경로를 지정해 주세요.")
  const style = styleInput.parse(JSON.parse(await readFile(file,"utf8")))
  const references = await Promise.all(style.references.map(async reference => normalizeResult(await readFile(reference))))
  if (!environment().remote) throw new Error("스타일 레퍼런스 등록에는 Supabase 연결이 필요합니다.")
  const paths = references.map(bytes => {
    // A stable object name lets the operation resume after a partial upload.
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0,32)
    const id = [hash.slice(0,8),hash.slice(8,12),hash.slice(12,16),hash.slice(16,20),hash.slice(20)].join("-")
    return style.slug + "/" + style.version + "/" + id + ".png"
  })
  const row = { slug:style.slug,version:style.version,name:style.name,description:style.description,
    prompt_template:style.promptTemplate,reference_paths:paths }
  const client = admin()
  const matches = async () => {
    const { data,error } = await client.from("styles").select(
      "slug,version,name,description,prompt_template,reference_paths",
    ).eq("slug",style.slug).eq("version",style.version).maybeSingle()
    if (error) throw new Error("스타일 버전을 조회하지 못했습니다.")
    if (data && Object.entries(row).some(([key,value]) => JSON.stringify(data[key as keyof typeof row]) !== JSON.stringify(value))) {
      throw new Error("이미 존재하는 버전의 내용이 다릅니다. 새 버전을 사용해 주세요.")
    }
    return Boolean(data)
  }
  if (await matches()) return console.log("같은 스타일 버전이 이미 등록되어 있습니다.")
  for (const [index,path] of paths.entries()) {
    const object = await client.storage.from("style-references").exists(path)
    if (object.data) {
      if (!(await readObject("style-references",path)).equals(references[index])) throw new Error("레퍼런스 파일이 일치하지 않습니다.")
    } else {
      await saveObject("style-references",path,references[index])
    }
  }
  const { error } = await client.from("styles").insert({ id:randomUUID(),...row })
  if (error && !(await matches())) throw new Error("스타일 레코드를 등록하지 못했습니다.")
  console.log("스타일 등록 완료",style.slug,style.version)
}
main().catch(error => { console.error(error instanceof Error ? error.message : "스타일 등록 실패"); process.exitCode = 1 })
