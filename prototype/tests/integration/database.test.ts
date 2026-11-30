import type { PGlite } from "@electric-sql/pglite"
import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { initializeLocal } from "../../src/lib/local-platform"
import { defaultOptions,policyVersion } from "../../src/lib/contracts"

let db: PGlite
const styleId = "44be8cc5-9c80-4aaf-8487-ef183c170701"

beforeAll(async () => {
  db = await initializeLocal()
  await db.query("update public.ai_settings set global_daily_limit=100000")
},30_000)
afterAll(async () => { await db.close() })

async function call<T>(action: string, userId: string, data: object = {}) {
  const { rows } = await db.query<{ result:T }>("select public.last_walk($1,$2,$3) as result",
    [action,userId,JSON.stringify(data)])
  return rows[0].result
}

async function setup(name = "바람이") {
  const user = randomUUID()
  await db.query("insert into auth.users(id) values($1)",[user])
  const { id:petId } = await call<{ id:string }>("pet_add",user,{ name })
  const photoId = randomUUID()
  await call("photo_add",user,{ id:photoId,petId,path:[user,petId,photoId].join("/") + ".webp",size:100,width:20,height:10 })
  await call("consent",user,{ policyVersion })
  return { user,petId,photoId }
}
type Owner = Awaited<ReturnType<typeof setup>>

function buildRequest(owner: Owner, options: { photoIds?: string[]; parentId?: string } = {}) {
  const payload = { petId:owner.petId,styleId,photoIds:options.photoIds || [owner.photoId],
    parentId:options.parentId || null, options:defaultOptions }
  return { ...payload,payload,requestKey:randomUUID(),provider:"mock",model:"mock-photo-v1",
    prompt:"Edit the source",policyVersion }
}

// Limits are read from ai_settings at reservation time; tests adjust the row and restore it.
async function withLimits<T>(limits: { user?: number; global?: number }, task: () => Promise<T>) {
  await db.query("update public.ai_settings set user_daily_limit=coalesce($1,user_daily_limit),global_daily_limit=coalesce($2,global_daily_limit)",
    [limits.user ?? null,limits.global ?? null])
  try { return await task() } finally {
    await db.query("update public.ai_settings set user_daily_limit=5,global_daily_limit=100000")
  }
}

const reserve = (owner: Owner, request = buildRequest(owner)) => call<{ id:string;status:string }>("reserve",owner.user,request)

describe("생성 SQL과 파일 소유권", () => {
  it("같은 요청 키는 같은 작업을 반환하고, 다른 키의 동시 예약은 하나만 승인한다", async () => {
    const owner = await setup()
    const request = buildRequest(owner)
    const both = await Promise.all([reserve(owner,request),reserve(owner,request)])
    expect(both[0]).toEqual(both[1])
    const claims = await Promise.all([
      call<{ claimed:boolean }>("claim",owner.user,{ id:both[0].id,policyVersion }),
      call<{ claimed:boolean }>("claim",owner.user,{ id:both[0].id,policyVersion }),
    ])
    expect(claims.filter(claim => claim.claimed)).toHaveLength(1)
    await expect(reserve(owner,{ ...request, payload:{ ...request.payload,options:{ ...defaultOptions,pose:"standing" } } }))
      .rejects.toThrow("CONFLICT")
    const racer = await setup()
    const outcomes = await Promise.allSettled([reserve(racer),reserve(racer)])
    expect(outcomes.filter(outcome => outcome.status === "fulfilled")).toHaveLength(1)
    expect(outcomes.filter(outcome => outcome.status === "rejected")).toEqual([
      expect.objectContaining({ reason:expect.objectContaining({ message:"BUSY" }) }),
    ])
  })

  it("다른 사용자의 사진, 반려동물, 부모 작업과 파일 발급을 거절한다", async () => {
    const a = await setup()
    const b = await setup()
    const parent = await reserve(b)
    await call("claim",b.user,{ id:parent.id,policyVersion })
    await call("finalize",b.user,{ id:parent.id,status:"failed" })
    await expect(reserve(a,buildRequest(a,{ photoIds:[b.photoId] }))).rejects.toThrow("NOT_FOUND")
    await expect(reserve(a,buildRequest(a,{ parentId:parent.id }))).rejects.toThrow("NOT_FOUND")
    await expect(call("reserve",a.user,buildRequest(b))).rejects.toThrow("NOT_FOUND")
    await expect(call("photo_file",a.user,{ id:b.photoId })).rejects.toThrow("NOT_FOUND")
    await expect(call("generation",a.user,{ id:parent.id })).rejects.toThrow("NOT_FOUND")
  })

  it("인증 역할의 RLS 조회 및 서비스 역할 전용 RPC/쓰기 권한을 적용한다", async () => {
    const a = await setup()
    const b = await setup()
    await db.transaction(async tx => {
      await tx.exec("set local role authenticated")
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[a.user])
      const { rows } = await tx.query<{ id:string }>("select id from public.pets where id in ($1,$2)",[a.petId,b.petId])
      expect(rows.map(row => row.id)).toEqual([a.petId])
      const photos = await tx.query<{ id:string }>("select id from public.pet_photos where id in ($1,$2)",[a.photoId,b.photoId])
      expect(photos.rows.map(row => row.id)).toEqual([a.photoId])
    })
    await expect(db.transaction(async tx => {
      await tx.exec("set local role authenticated")
      await tx.query("select public.last_walk('pets',$1,'{}')",[b.user])
    })).rejects.toThrow(/permission denied/)
    await expect(db.transaction(async tx => {
      await tx.exec("set local role authenticated")
      await tx.query("update public.pets set name='x' where id=$1",[a.petId])
    })).rejects.toThrow(/permission denied/)
    await expect(db.transaction(async tx => {
      await tx.exec("set local role anon")
      await tx.query("select id from public.pets")
    })).rejects.toThrow(/permission denied/)
  })

  it("사용자 한도와 전역 한도를 실패한 요청에도 유지한다", async () => {
    const a = await setup()
    await withLimits({ user:1 },async () => {
      const g = await reserve(a)
      await call("claim",a.user,{ id:g.id,policyVersion })
      await call("finalize",a.user,{ id:g.id,status:"failed" })
      await expect(reserve(a)).rejects.toThrow("QUOTA")
    })
    const b = await setup()
    const c = await setup()
    const { rows } = await db.query<{ attempts:number }>("select attempts from public.usage_global_daily")
    const results = await withLimits({ global:rows[0].attempts + 1 },() => Promise.allSettled([reserve(b),reserve(c)]))
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1)
    expect(results.find(result => result.status === "rejected")).toMatchObject({ reason:{ message:"QUOTA" } })
  })

  it("실행 중 정보 삭제를 막고, 일괄 삭제에서 부모 연결 및 평가를 정리한다", async () => {
    const a = await setup()
    const parent = await reserve(a)
    await call("claim",a.user,{ id:parent.id,policyVersion })
    await expect(call("pet_delete_begin",a.user,{ id:a.petId })).rejects.toThrow("BUSY")
    await call("finalize",a.user,{ id:parent.id,status:"succeeded",
      path:[a.user,a.petId,parent.id].join("/") + ".png" })
    await call("feedback",a.user,{ id:parent.id,similarity:4,styleScore:5,note:"귀 모양" })
    const next = await reserve(a,buildRequest(a,{ parentId:parent.id }))
    await expect(call("photo_delete_begin",a.user,{ id:a.photoId })).rejects.toThrow("REFERENCED")
    await call("generation_delete_begin",a.user,{ id:parent.id })
    await call("generation_delete_finish",a.user,{ id:parent.id })
    expect(await call("generation",a.user,{ id:next.id })).toMatchObject({ parentId:null })
    expect(await call("photo_delete_begin",a.user,{ id:a.photoId,cascade:true })).toMatchObject({
      outputs:[[a.user,a.petId,next.id].join("/") + ".png"],
    })
    await call("photo_delete_finish",a.user,{ id:a.photoId })
    await expect(call("photo_file",a.user,{ id:a.photoId })).rejects.toThrow("NOT_FOUND")
    await expect(call("generation",a.user,{ id:next.id })).rejects.toThrow("NOT_FOUND")
  })

  it("임대가 만료된 작업을 확인 필요로 전환하고 운영자 확인 후 재요청을 허용한다", async () => {
    const a = await setup()
    const g = await reserve(a)
    await call("claim",a.user,{ id:g.id,policyVersion })
    await db.query("update public.generations set lease_until=now()-interval '1 minute' where id=$1",[g.id])
    expect(await call("recover_one",a.user,{ id:g.id })).toBe("unknown")
    expect(await call("claim",a.user,{ id:g.id,policyVersion })).toMatchObject({ claimed:false,status:"unknown" })
    await expect(reserve(a)).rejects.toThrow("BUSY")
    expect(await call("recover_one",a.user,{ id:g.id,resolution:"failed" })).toBe("failed")
    expect(await reserve(a)).toMatchObject({ status:"queued" })
  })

  it("삭제 중인 반려동물의 파일 접근을 막고 사용자에게 삭제 재시도를 허용한다", async () => {
    const a = await setup()
    const assets = await call("pet_delete_begin",a.user,{ id:a.petId })
    expect(await call("pet_delete_begin",a.user,{ id:a.petId })).toEqual(assets)
    expect(await call("pets",a.user)).toMatchObject([{ id:a.petId,deleting:true,photos:[{ path:null }] }])
    await expect(call("photo_file",a.user,{ id:a.photoId })).rejects.toThrow("NOT_FOUND")
    await expect(reserve(a)).rejects.toThrow("BUSY")
    await call("pet_delete_finish",a.user,{ id:a.petId })
    expect(await call("pets",a.user)).toEqual([])
  })

  it("같은 시간의 행도 커서로 한 번씩 반환하고 스타일과 상태를 필터링한다", async () => {
    const a = await setup()
    await db.query(`insert into public.generations(user_id,pet_id,style_id,request_key,request_payload,provider,model,
      prompt_version,prompt_text,options,status)
      select $1,$2,$3,gen_random_uuid(),'{}','mock','mock-photo-v1',1,'test','{}','failed' from generate_series(1,22)`,
      [a.user,a.petId,styleId])
    const old = await call<{ id:string;createdAt:string }[]>("history",a.user,{ status:"failed",styleId })
    expect(old).toHaveLength(21)
    const edge = old[19]
    const more = await call<{ id:string }[]>("history",a.user,{ status:"failed",styleId,cursor:edge.createdAt,beforeId:edge.id })
    expect(more).toHaveLength(2)
    expect(more[0].id).toBe(old[20].id)
  })
})
