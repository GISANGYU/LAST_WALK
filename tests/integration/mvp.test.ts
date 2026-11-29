import type { PGlite } from "@electric-sql/pglite"
import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { initializeLocal } from "../../src/lib/local-platform"
import { defaultOptions, policyVersion } from "../../src/lib/contracts"

let db: PGlite
const styleId = "44be8cc5-9c80-4aaf-8487-ef183c170701"
const storageLimit = 200 * 1024 * 1024
type Fn = "last_walk" | "last_walk_memory" | "last_walk_admin" | "last_walk_privacy"

beforeAll(async () => {
  db = await initializeLocal()
  await db.query("update public.ai_settings set global_daily_limit=100000")
},30_000)
afterAll(async () => { await db.close() })

async function rpc<T = unknown>(fn: Fn, action: string, user: string | null, data: object = {}) {
  const { rows } = await db.query<{ result:T }>("select public." + fn + "($1,$2,$3) as result",[action,user,JSON.stringify(data)])
  return rows[0].result
}
const call = <T = unknown>(action: string, user: string, data: object = {}) => rpc<T>("last_walk",action,user,data)
const memory = <T = unknown>(action: string, user: string, data: object = {}) => rpc<T>("last_walk_memory",action,user,data)
const adminCall = <T = unknown>(action: string, user: string | null, data: object = {}) => rpc<T>("last_walk_admin",action,user,data)
const privacy = <T = unknown>(action: string, user: string | null, data: object = {}) => rpc<T>("last_walk_privacy",action,user,data)

async function owner() {
  const user = randomUUID()
  await db.query("insert into auth.users(id) values($1)",[user])
  const pet = await call<{ id:string }>("pet_add",user,{ name:"바람이" })
  const photoId = randomUUID()
  await call("photo_add",user,{ id:photoId,petId:pet.id,path:[user,pet.id,photoId].join("/") + ".webp",size:100,width:20,height:10,storageLimit })
  await call("consent",user,{ policyVersion })
  return { user,petId:pet.id,photoId }
}
type Owner = Awaited<ReturnType<typeof owner>>

function request(o: Owner, extra: { provider?: string; model?: string; parentId?: string | null } = {}) {
  const payload = { petId:o.petId,styleId,photoIds:[o.photoId],parentId:extra.parentId ?? null,options:defaultOptions }
  return { ...payload,payload,requestKey:randomUUID(),provider:extra.provider || "mock",model:extra.model || "mock-photo-v1",
    prompt:"Edit the source",policyVersion }
}
async function succeed(o: Owner, extra = {}) {
  const g = await call<{ id:string }>("reserve",o.user,request(o,extra))
  await call("claim",o.user,{ id:g.id,policyVersion })
  await call("finalize",o.user,{ id:g.id,status:"succeeded",path:[o.user,o.petId,g.id].join("/") + ".png",sent:true })
  return g.id
}

describe("계정과 프로필", () => {
  it("가입 시 프로필을 만들고, 삭제 중인 계정과 프로필 없는 계정의 접근을 막는다", async () => {
    const o = await owner()
    expect(await call("me",o.user)).toMatchObject({ accountStatus:"active",onboardedAt:null,petCount:1 })
    expect(await call("me_update",o.user,{ onboarded:true,displayName:"보호자" })).toMatchObject({ displayName:"보호자" })
    await db.query("update public.profiles set account_status='deleting' where user_id=$1",[o.user])
    await expect(call("pets",o.user)).rejects.toThrow("ACCOUNT_INACTIVE")
    await expect(call("reserve",o.user,request(o))).rejects.toThrow("ACCOUNT_INACTIVE")
    const orphan = randomUUID()
    await db.query("insert into auth.users(id) values($1)",[orphan])
    await db.query("delete from public.profiles where user_id=$1",[orphan])
    await expect(call("pets",orphan)).rejects.toThrow("ACCOUNT_INACTIVE")
  })

  it("확장된 반려동물 필드를 저장하고 기념일은 무지개다리를 건넌 경우에만 허용한다", async () => {
    const o = await owner()
    const pet = await call<Record<string,unknown>>("pet_update",o.user,{ id:o.petId,name:"바람이",breed:"",traits:"가".repeat(500),
      birthDate:"2015-03-01",lifeStatus:"deceased",memorialDate:"2026-01-02",sex:"female",appearanceNotes:"왼쪽 귀" })
    expect(pet).toMatchObject({ birthDate:"2015-03-01",memorialDate:"2026-01-02",lifeStatus:"deceased",sex:"female",deletionState:"active" })
    await expect(call("pet_update",o.user,{ id:o.petId,name:"바람이",lifeStatus:"living" })).rejects.toMatchObject({ code:"23514" })
  })

  it("RLS: 직접 조회는 본인·활성 계정만 가능하고 새 테이블과 내부 테이블은 직접 접근할 수 없다", async () => {
    const a = await owner()
    const b = await owner()
    await memory("memory_create",a.user,{ petId:a.petId,title:"A",body:"본문" })
    await db.transaction(async tx => {
      await tx.exec("set local role authenticated")
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[a.user])
      const { rows } = await tx.query<{ id:string }>("select id from public.pets where id in ($1,$2)",[a.petId,b.petId])
      expect(rows.map(row => row.id)).toEqual([a.petId])
      expect((await tx.query("select user_id from public.profiles")).rows).toEqual([{ user_id:a.user }])
    })
    for (const table of ["memories","letters","memory_media","ai_settings","ai_usage_events","admin_roles","admin_audit_logs",
      "deletion_jobs","deletion_manifest","export_jobs","ai_pricing"]) {
      await expect(db.transaction(async tx => {
        await tx.exec("set local role authenticated")
        await tx.query("select 1 from public." + table)
      })).rejects.toThrow(/permission denied/)
    }
    for (const fn of ["last_walk_memory","last_walk_admin","last_walk_privacy"]) {
      await expect(db.transaction(async tx => {
        await tx.exec("set local role authenticated")
        await tx.query("select public." + fn + "('role',$1,'{}')",[a.user])
      })).rejects.toThrow(/permission denied/)
    }
    await db.query("update public.profiles set account_status='deleting' where user_id=$1",[a.user])
    await db.transaction(async tx => {
      await tx.exec("set local role authenticated")
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[a.user])
      expect((await tx.query("select id from public.pets")).rows).toEqual([])
    })
  })
})

describe("AI 비용·동의·운영 중지", () => {
  it("같은 키라도 payload 해시가 다르면 409, 같은 payload면 같은 작업을 돌려준다", async () => {
    const o = await owner()
    const r = request(o)
    const first = await call<{ id:string }>("reserve",o.user,r)
    expect(await call("reserve",o.user,r)).toMatchObject({ id:first.id })
    await expect(call("reserve",o.user,{ ...r,payload:{ ...r.payload,options:{ ...defaultOptions,accessory:"scarf" } } }))
      .rejects.toThrow("CONFLICT")
    const { rows } = await db.query<{ request_hash:string }>("select request_hash from public.generations where id=$1",[first.id])
    expect(rows[0].request_hash).toMatch(/^[a-f0-9]{64}$/)
  })

  it("동의 철회 후 새 예약을 막고, 대기 중인 작업은 제공자 호출 없이 실패·미과금 처리한다", async () => {
    const o = await owner()
    const g = await call<{ id:string }>("reserve",o.user,request(o))
    await call("consent_withdraw",o.user)
    expect(await call("claim",o.user,{ id:g.id,policyVersion })).toEqual({ claimed:false,status:"failed" })
    const generation = await call<{ errorCode:string }>("generation",o.user,{ id:g.id })
    expect(generation.errorCode).toBe("CONSENT_WITHDRAWN")
    await expect(call("reserve",o.user,request(o))).rejects.toThrow("CONSENT")
    await call("consent",o.user,{ policyVersion })
    expect(await call("reserve",o.user,request(o))).toMatchObject({ status:"queued" })
  })

  it("운영 중지 시 새 예약과 미실행 run을 막는다", async () => {
    const o = await owner()
    const g = await call<{ id:string }>("reserve",o.user,request(o))
    await db.query("update public.ai_settings set enabled=false")
    try {
      await expect(call("claim",o.user,{ id:g.id,policyVersion })).rejects.toThrow("PAUSED")
      const other = await owner()
      await expect(call("reserve",other.user,request(other))).rejects.toThrow("PAUSED")
    } finally { await db.query("update public.ai_settings set enabled=true") }
    expect(await call("claim",o.user,{ id:g.id,policyVersion })).toMatchObject({ claimed:true })
  })

  it("real 모드는 가격표·예산이 없으면 예약하지 않고, 예산 상한을 원자적으로 지키며 mock과 비용을 분리한다", async () => {
    const o = await owner()
    const real = { provider:"openai",model:"gpt-image-test" }
    await expect(call("reserve",o.user,request(o,real))).rejects.toThrow("PRICING")
    await adminCall("pricing_add",null,{ provider:"openai",model:"gpt-image-test",version:"t1",sourceUrl:"https://example.com/pricing",
      checkedOn:"2026-11-29",effectiveFrom:"2026-01-01T00:00:00Z",
      unitConfig:{ maxRequestUsd:"0.400000",usdPerMillion:{ textInput:"5",imageInput:"10",imageOutput:"40" } } })
    await expect(call("reserve",o.user,request(o,real))).rejects.toThrow("PRICING")
    const { rows:[spent] } = await db.query<{ s:string }>("select public.last_walk_spent((now() at time zone 'UTC')::date)::text s")
    await db.query("update public.ai_settings set daily_budget_usd=$1::numeric + 0.5",[spent.s])
    try {
      const g = await call<{ id:string }>("reserve",o.user,request(o,real))
      const b = await owner()
      await expect(call("reserve",b.user,request(b,real))).rejects.toThrow("BUDGET")
      await call("claim",o.user,{ id:g.id,policyVersion })
      await call("finalize",o.user,{ id:g.id,status:"succeeded",path:[o.user,o.petId,g.id].join("/") + ".png",sent:true,
        usage:{ inputTokens:1100,inputTextTokens:100,inputImageTokens:1000,outputTokens:4000 } })
      const { rows } = await db.query("select billing_state,reserved_usd::text r,estimated_usd::text e,input_image_tokens from public.ai_usage_events where generation_id=$1",[g.id])
      // 100*5 + 1000*10 + 4000*40 = 170500 per million
      expect(rows[0]).toEqual({ billing_state:"estimated",r:"0.400000",e:"0.170500",input_image_tokens:1000 })
      const mock = await owner()
      const m = await succeed(mock)
      const mockEvent = await db.query("select billing_state,mode from public.ai_usage_events where generation_id=$1",[m])
      expect(mockEvent.rows[0]).toEqual({ billing_state:"not_charged",mode:"mock" })
    } finally { await db.query("update public.ai_settings set daily_budget_usd=null") }
  })

  it("제공자 요청 전 실패는 미과금, 전송 후 실패는 unknown으로 남긴다", async () => {
    await db.query("update public.ai_settings set daily_budget_usd=1000")
    try {
      const o = await owner()
      const real = { provider:"openai",model:"gpt-image-test" }
      const g = await call<{ id:string }>("reserve",o.user,request(o,real))
      await call("claim",o.user,{ id:g.id,policyVersion })
      await call("finalize",o.user,{ id:g.id,status:"failed",errorCode:"PROCESSING_FAILED",sent:false })
      const h = await call<{ id:string }>("reserve",o.user,request(o,real))
      await call("claim",o.user,{ id:h.id,policyVersion })
      await call("finalize",o.user,{ id:h.id,status:"unknown",errorCode:"PROVIDER_UNKNOWN",sent:true })
      const { rows } = await db.query<{ generation_id:string; billing_state:string }>(
        "select generation_id,billing_state from public.ai_usage_events where generation_id in ($1,$2)",[g.id,h.id])
      expect(Object.fromEntries(rows.map(row => [row.generation_id,row.billing_state]))).toEqual({ [g.id]:"not_charged",[h.id]:"unknown" })
    } finally { await db.query("update public.ai_settings set daily_budget_usd=null") }
  })
})

describe("대표 캐릭터", () => {
  it("성공한 같은 반려동물 결과만 지정하고, 삭제 시 해제한다", async () => {
    const a = await owner()
    const b = await owner()
    const ok = await succeed(a)
    const other = await succeed(b)
    await expect(call("representative_set",a.user,{ id:a.petId,generationId:other })).rejects.toThrow("NOT_FOUND")
    const second = await call<{ id:string }>("pet_add",a.user,{ name:"두번째" })
    await expect(call("representative_set",a.user,{ id:second.id,generationId:ok })).rejects.toThrow("NOT_FOUND")
    const failed = await call<{ id:string }>("reserve",a.user,request(a))
    await expect(call("representative_set",a.user,{ id:a.petId,generationId:failed.id })).rejects.toThrow("NOT_FOUND")
    await call("claim",a.user,{ id:failed.id,policyVersion })
    await call("finalize",a.user,{ id:failed.id,status:"failed",sent:false })
    expect(await call("representative_set",a.user,{ id:a.petId,generationId:ok })).toMatchObject({ representative:{ id:ok } })
    expect(await call("generation",a.user,{ id:ok })).toMatchObject({ isRepresentative:true })
    // Designation and deletion take the same pet lock; whichever commits last wins and no dangling pointer remains.
    await Promise.allSettled([
      call("representative_set",a.user,{ id:a.petId,generationId:ok }),
      call("generation_delete_begin",a.user,{ id:ok }),
    ])
    const pet = await call<{ representative:unknown }>("pet",a.user,{ id:a.petId })
    const { rows } = await db.query<{ status:string }>("select status from public.generations where id=$1",[ok])
    if (rows[0].status === "deleting") expect(pet.representative).toBeNull()
    await call("generation_delete_begin",a.user,{ id:ok })
    expect((await call<{ representative:unknown }>("pet",a.user,{ id:a.petId })).representative).toBeNull()
    await call("generation_delete_finish",a.user,{ id:ok })
  })
})

describe("추억과 편지", () => {
  async function media(o: Owner, memoryId: string) {
    const mediaId = randomUUID()
    const path = [o.user,o.petId,memoryId,mediaId].join("/") + ".webp"
    await memory("media_add",o.user,{ id:memoryId,mediaId,path,thumbPath:path,size:100,thumbSize:10,width:10,height:10,storageLimit })
    return mediaId
  }

  it("본문 또는 사진 조건과 최대 5장을 검증하고 수정 실패 시 기존 ready 기록을 유지한다", async () => {
    const o = await owner()
    const draft = await memory<{ id:string; version:number }>("memory_create",o.user,{ petId:o.petId,title:"공원",body:"" })
    await expect(memory("finalize",o.user,{ id:draft.id,version:1,mediaIds:[] })).rejects.toThrow("MEMORY_EMPTY")
    const ids = await Promise.all([1,2,3,4,5,6].map(() => media(o,draft.id)))
    await expect(memory("finalize",o.user,{ id:draft.id,version:1,mediaIds:ids })).rejects.toThrow("INVALID")
    const ready = await memory<{ memory:{ version:number; media:{ id:string }[] }; removed:{ media:string[] } }>(
      "finalize",o.user,{ id:draft.id,version:1,mediaIds:ids.slice(0,2) })
    expect(ready.memory.media.map(item => item.id)).toEqual(ids.slice(0,2))
    // Unselected staged uploads are released in the same transaction.
    expect(ready.removed.media).toHaveLength(4)
    // A stale version or a foreign media id leaves the ready record untouched.
    await expect(memory("finalize",o.user,{ id:draft.id,version:1,mediaIds:[ids[1]],title:"변경" })).rejects.toThrow("VERSION_CONFLICT")
    await expect(memory("finalize",o.user,{ id:draft.id,version:2,mediaIds:[randomUUID()],title:"변경" })).rejects.toThrow("NOT_FOUND")
    const unchanged = await memory<{ title:string; media:{ id:string }[] }>("memory",o.user,{ id:draft.id })
    expect(unchanged.title).toBe("공원")
    expect(unchanged.media.map(item => item.id)).toEqual(ids.slice(0,2))
    const reordered = await memory<{ memory:{ version:number; media:{ id:string }[] }; removed:{ media:string[] } }>(
      "finalize",o.user,{ id:draft.id,version:2,mediaIds:[ids[1],ids[0]],body:"햇살" })
    expect(reordered.memory.media.map(item => item.id)).toEqual([ids[1],ids[0]])
    expect(reordered.memory.version).toBe(3)
    expect(reordered.removed.media).toHaveLength(0)
    await expect(memory("media_remove_staged",o.user,{ id:draft.id,mediaId:ids[0] })).rejects.toThrow("REFERENCED")
  })

  it("앨범과 타임라인은 같은 기록을 날짜 내림차순·미상 마지막으로 커서와 함께 반환한다", async () => {
    const o = await owner()
    const dates = ["2024-05-12","2024-05-12",null,"2023-01-01",null]
    for (const [i,eventDate] of dates.entries()) {
      const m = await memory<{ id:string }>("memory_create",o.user,{ petId:o.petId,title:"기록" + i,body:"글",eventDate })
      await memory("finalize",o.user,{ id:m.id,version:1,mediaIds:[] })
    }
    await memory("memory_create",o.user,{ petId:o.petId,title:"초안",body:"글" })
    type Item = { id:string; eventDate:string | null }
    const all = await memory<Item[]>("memories",o.user,{ petId:o.petId,limit:50 })
    expect(all).toHaveLength(5)
    expect(all.map(item => item.eventDate)).toEqual(["2024-05-12","2024-05-12","2023-01-01",null,null])
    const pages: Item[] = []
    let cursor: object = {}
    for (let i = 0; i < 5; i++) {
      const page = await memory<Item[]>("memories",o.user,{ petId:o.petId,limit:2,...cursor })
      pages.push(...page.slice(0,2))
      if (page.length <= 2) break
      const last = page[1]
      cursor = { cursorDate:last.eventDate,cursorId:last.id,cursorNull:last.eventDate === null }
    }
    expect(pages.map(item => item.id)).toEqual(all.map(item => item.id))
    expect(await memory<Item[]>("memories",o.user,{ petId:o.petId,year:"undated" })).toHaveLength(2)
    expect(await memory<Item[]>("memories",o.user,{ petId:o.petId,year:"2024" })).toHaveLength(2)
    expect(await memory("memory_years",o.user,{ petId:o.petId })).toEqual([2024,2023,null])
  })

  it("편지 CRUD와 버전 충돌, 타인 접근 차단, 반려동물 삭제 시 추억·편지 정리", async () => {
    const a = await owner()
    const b = await owner()
    const letter = await memory<{ id:string; version:number }>("letter_create",a.user,{ petId:a.petId,title:"편지",
      body:"<script>alert(1)</script> 보고 싶어",writtenOn:"2026-11-28" })
    expect(await memory("letter",a.user,{ id:letter.id })).toMatchObject({ body:"<script>alert(1)</script> 보고 싶어" })
    await expect(memory("letter",b.user,{ id:letter.id })).rejects.toThrow("NOT_FOUND")
    await expect(memory("letter_update",b.user,{ id:letter.id,version:1,title:"x" })).rejects.toThrow("NOT_FOUND")
    await expect(memory("letter_create",b.user,{ petId:a.petId,title:"x",body:"x",writtenOn:"2026-11-28" })).rejects.toThrow("NOT_FOUND")
    await memory("letter_update",a.user,{ id:letter.id,version:1,title:"새 제목" })
    await expect(memory("letter_update",a.user,{ id:letter.id,version:1,title:"늦은 수정" })).rejects.toThrow("VERSION_CONFLICT")
    const m = await memory<{ id:string }>("memory_create",a.user,{ petId:a.petId,title:"추억",body:"글" })
    await expect(memory("memory",b.user,{ id:m.id })).rejects.toThrow("NOT_FOUND")
    const assets = await call<{ memoryMedia:string[] }>("pet_delete_begin",a.user,{ id:a.petId })
    expect(assets.memoryMedia).toEqual([])
    await call("pet_delete_finish",a.user,{ id:a.petId })
    const { rows } = await db.query("select (select count(*) from public.letters where user_id=$1)::int l,(select count(*) from public.memories where user_id=$1)::int m",[a.user])
    expect(rows[0]).toEqual({ l:0,m:0 })
  })
})

describe("관리자", () => {
  it("일반 사용자는 거부, operator는 조회만, owner는 설정 변경과 감사 기록", async () => {
    const plain = await owner()
    const operator = await owner()
    const ownerUser = await owner()
    await expect(adminCall("overview",plain.user)).rejects.toThrow("FORBIDDEN")
    await adminCall("grant",null,{ userId:operator.user,role:"operator" })
    await adminCall("grant",null,{ userId:ownerUser.user,role:"owner" })
    const overview = await adminCall<{ cost:{ unpricedCount:number }; failureRate:number | null }>("overview",operator.user,{})
    expect(overview).toHaveProperty("cost.confirmedUsd")
    const current = await adminCall<{ version:number }>("settings",operator.user)
    await expect(adminCall("settings_update",operator.user,{ version:current.version,enabled:false,reason:"점검" })).rejects.toThrow("FORBIDDEN")
    const changed = await adminCall<{ version:number; userDailyLimit:number; audit:{ action:string }[] }>(
      "settings_update",ownerUser.user,{ version:current.version,userDailyLimit:7,reason:"테스트 변경" })
    expect(changed).toMatchObject({ version:current.version + 1,userDailyLimit:7 })
    expect(changed.audit[0].action).toBe("settings_update")
    await expect(adminCall("settings_update",ownerUser.user,{ version:current.version,userDailyLimit:9,reason:"늦은 변경" }))
      .rejects.toThrow("VERSION_CONFLICT")
    await adminCall("settings_update",ownerUser.user,{ version:changed.version,userDailyLimit:5,reason:"원복" })
    await adminCall("grant",null,{ userId:operator.user,role:"operator",enabled:false })
    await expect(adminCall("overview",operator.user)).rejects.toThrow("FORBIDDEN")
  })

  it("unknown 작업은 사유와 함께 운영자가 확정하고, 확정 비용이 예약을 넘으면 신규 생성을 멈춘다", async () => {
    const ops = await owner()
    await adminCall("grant",null,{ userId:ops.user,role:"owner" })
    const o = await owner()
    const g = await call<{ id:string }>("reserve",o.user,request(o))
    await call("claim",o.user,{ id:g.id,policyVersion })
    await call("finalize",o.user,{ id:g.id,status:"unknown",errorCode:"PROVIDER_UNKNOWN",sent:true })
    await expect(adminCall("reconcile",ops.user,{ id:g.id,action:"resolve_failed",reason:"" })).rejects.toThrow("INVALID")
    expect(await adminCall("reconcile",ops.user,{ id:g.id,action:"resolve_failed",reason:"청구 내역 확인" }))
      .toMatchObject({ status:"failed",errorCode:"OPERATOR_RESOLVED" })
    const rows = await adminCall<{ id:string; cost:{ billingState:string } }[]>("generations",ops.user,{ status:"failed" })
    expect(JSON.stringify(rows)).not.toContain("Edit the source")

    await db.query("update public.ai_settings set daily_budget_usd=1000")
    try {
      const r = await owner()
      const real = await call<{ id:string }>("reserve",r.user,request(r,{ provider:"openai",model:"gpt-image-test" }))
      await call("claim",r.user,{ id:real.id,policyVersion })
      await call("finalize",r.user,{ id:real.id,status:"failed",errorCode:"PROVIDER_REJECTED",sent:true })
      await adminCall("reconcile",ops.user,{ id:real.id,action:"confirm_cost",actualUsd:"9.5",reason:"청구서 대조" })
      const next = await owner()
      await expect(call("reserve",next.user,request(next))).rejects.toThrow("PAUSED")
      await adminCall("reconcile",ops.user,{ id:real.id,action:"acknowledge_overrun",reason:"단가 재확인" })
      expect(await call("reserve",next.user,request(next))).toMatchObject({ status:"queued" })
    } finally { await db.query("update public.ai_settings set daily_budget_usd=null") }
  })
})

describe("개인정보", () => {
  it("내보내기는 본인 데이터만 담고 만료 후 조회할 수 없다", async () => {
    const a = await owner()
    const b = await owner()
    await memory("letter_create",b.user,{ petId:b.petId,title:"B의 편지",body:"비밀",writtenOn:"2026-11-28" })
    const id = randomUUID()
    const data = await privacy<{ pets:{ id:string }[]; letters:unknown[] }>("export_begin",a.user,{ id })
    expect(data.pets.map(pet => pet.id)).toEqual([a.petId])
    expect(JSON.stringify(data)).not.toContain("B의 편지")
    expect(JSON.stringify(data)).not.toContain("prompt")
    await privacy("export_finish",a.user,{ id,path:a.user + "/" + id + ".json",size:10 })
    await expect(privacy("export",b.user,{ id })).rejects.toThrow("NOT_FOUND")
    await db.query("update public.export_jobs set expires_at=now()-interval '1 second' where id=$1",[id])
    await expect(privacy("export",a.user,{ id })).rejects.toThrow("NOT_FOUND")
  })

  it("계정 삭제는 신규 작업을 막고, 실행 중 생성이 있으면 재시도 가능 상태로 남은 뒤 DB를 정리한다", async () => {
    const o = await owner()
    const running = await call<{ id:string }>("reserve",o.user,request(o))
    await call("claim",o.user,{ id:running.id,policyVersion })
    const job = await privacy<{ id:string }>("account_delete_begin",o.user,{ receiptHash:"a".repeat(64) })
    await expect(call("pet_add",o.user,{ name:"새" })).rejects.toThrow("ACCOUNT_INACTIVE")
    await expect(privacy("account_delete_begin",o.user,{ receiptHash:"b".repeat(64) })).rejects.toThrow("ACCOUNT_INACTIVE")
    expect(await privacy<{ path:string }[]>("job_manifest",null,{ id:job.id })).toHaveLength(2)
    expect(await privacy("job_claim",null,{ id:job.id })).toMatchObject({ claimed:true,userId:o.user })
    expect(await privacy("job_running_generations",null,{ id:job.id })).toBe(1)
    await privacy("job_fail",null,{ id:job.id,errorCode:"GENERATION_RUNNING" })
    expect(await privacy("deletion_status",null,{ receiptHash:"a".repeat(64) })).toMatchObject({ status:"failed",retryable:true })
    await db.query("update public.generations set lease_until=now()-interval '1 second' where id=$1",[running.id])
    await privacy("job_claim",null,{ id:job.id })
    expect(await privacy("job_running_generations",null,{ id:job.id })).toBe(0)
    await privacy("job_delete_rows",null,{ id:job.id })
    await db.query("delete from auth.users where id=$1",[o.user])
    await privacy("job_finish",null,{ id:job.id })
    const { rows } = await db.query(`select (select count(*) from public.pets where user_id=$1)::int pets,
      (select count(*) from public.profiles where user_id=$1)::int profiles,
      (select count(*) from public.ai_usage_events where user_id=$1)::int linked,
      (select count(*) from public.deletion_manifest where job_id=$2)::int manifest`,[o.user,job.id])
    expect(rows[0]).toEqual({ pets:0,profiles:0,linked:0,manifest:0 })
    expect(await privacy("deletion_status",null,{ receiptHash:"a".repeat(64) })).toMatchObject({ status:"succeeded" })
  })

  it("수신증 상태 조회에 rate limit을 적용한다", async () => {
    const key = "test:" + randomUUID()
    for (let i = 0; i < 3; i++) await privacy("rate_hit",null,{ key,limit:3,windowSeconds:60 })
    await expect(privacy("rate_hit",null,{ key,limit:3,windowSeconds:60 })).rejects.toThrow("RATE_LIMIT")
  })
})
