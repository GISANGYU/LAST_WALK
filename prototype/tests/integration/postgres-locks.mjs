import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFile,readdir } from "node:fs/promises"
import { setTimeout as delay } from "node:timers/promises"
import pg from "pg"
import { localPlatformSql } from "../../src/lib/local-platform.ts"

const url = new URL(process.env.LAST_WALK_TEST_DATABASE_URL || "invalid:missing")
if (!["postgres:","postgresql:"].includes(url.protocol) ||
    !["localhost","127.0.0.1","[::1]"].includes(url.hostname)) {
  throw new Error("Set LAST_WALK_TEST_DATABASE_URL to a disposable local PostgreSQL instance.")
}
const connection = name => new pg.Client({
  connectionString:url.href,application_name:name,statement_timeout:8000,
})
const control = connection("last-walk-observer")
const blocker = connection("last-walk-blocker")
const first = connection("last-walk-race-a")
const second = connection("last-walk-race-b")
const group = [control,blocker,first,second]
const invoke = async (client,action,user,data) => {
  const { rows } = await client.query("select public.last_walk($1,$2,$3) as result",[action,user,JSON.stringify(data)])
  return rows[0].result
}

async function waitForLocks() {
  for (let i=0;i<80;i++) {
    const { rows } = await control.query(`select count(*)::int as total from pg_stat_activity
      where application_name like 'last-walk-race-%' and wait_event_type='Lock'`)
    if (rows[0].total===2) return
    await delay(40)
  }
  assert.fail("Both worker connections should be blocked on PostgreSQL locks")
}

async function fixture() {
  const user = randomUUID(), photoId = randomUUID()
  await control.query("insert into auth.users (id) values ($1)",[user])
  const { id:petId } = await invoke(control,"pet_add",user,{ name:"Native test dog" })
  await invoke(control,"photo_add",user,{
    id:photoId,petId,path:[user,petId,photoId].join("/") + ".webp",size:100,width:20,height:10,
  })
  await invoke(control,"consent",user,{ policyVersion:"2026-11-28" })
  return { user,petId,photoId }
}

function request({ petId,photoId }) {
  const payload = { petId,photoIds:[photoId],styleId:"44be8cc5-9c80-4aaf-8487-ef183c170701",
    options:{ pose:"sitting",expression:"natural",background:"solid",accessory:"none",preserveNotes:"" },parentId:null }
  return { ...payload,payload,requestKey:randomUUID(),model:"mock-photo-v1",provider:"mock",
    policyVersion:"2026-11-28",prompt:"Create a native test." }
}

async function race(lock, left, right) {
  await blocker.query("begin")
  try {
    await blocker.query(lock.text,lock.values)
    const settle = Promise.allSettled([left(),right()])
    await waitForLocks()
    await blocker.query("commit")
    return await settle
  } catch (error) {
    await blocker.query("rollback")
    throw error
  }
}

try {
  await Promise.all(group.map(client=>client.connect()))
  const { rows:[details] } = await control.query(`select current_setting('server_version') as pg_version,
    to_regnamespace('auth') is not null or to_regnamespace('storage') is not null or
    exists (select 1 from pg_roles where rolname in ('anon','authenticated','service_role')) as configured`)
  assert.equal(details.configured,false,"Use an empty, disposable PostgreSQL instance")
  const migrations = (await readdir("supabase/migrations")).filter(file=>file.endsWith(".sql")).sort()
  await control.query(localPlatformSql)
  for(const file of migrations) await control.query(await readFile("supabase/migrations/"+file,"utf8"))
  await control.query(await readFile("supabase/seed.sql","utf8"))
  await Promise.all([first.query("set role service_role"),second.query("set role service_role")])
  const a = await fixture()
  const b = await fixture()
  const c = await fixture()
  const d = await fixture()
  await control.query("insert into public.usage_global_daily(day) values((now() at time zone 'UTC')::date)")
  const day = { text:"select * from public.usage_global_daily where day=(now() at time zone 'UTC')::date for update" }

  await control.query("update public.ai_settings set global_daily_limit=1")
  const quota = await race(day,()=>invoke(first,"reserve",a.user,request(a)),()=>invoke(second,"reserve",b.user,request(b)))
  await control.query("update public.ai_settings set global_daily_limit=30")
  assert.equal(quota.filter(result=>result.status==="fulfilled").length,1)
  assert.equal(quota.find(result=>result.status==="rejected").reason.message,"QUOTA")

  const payload = request(c)
  const duplicate = await race(day,()=>invoke(first,"reserve",c.user,payload),()=>invoke(second,"reserve",c.user,payload))
  assert.equal(duplicate[0].status,"fulfilled")
  assert.deepEqual(duplicate[0],duplicate[1])

  const distinct = await race(day,()=>invoke(first,"reserve",d.user,request(d)),()=>invoke(second,"reserve",d.user,request(d)))
  assert.equal(distinct.filter(result=>result.status==="fulfilled").length,1)
  assert.equal(distinct.find(result=>result.status==="rejected").reason.message,"BUSY")
  const distinctId = distinct.find(result=>result.status==="fulfilled").value.id
  await invoke(first,"claim",d.user,{ id:distinctId,policyVersion:"2026-11-28" })
  await invoke(first,"finalize",d.user,{ id:distinctId,status:"failed" })
  await control.query("update public.ai_settings set user_daily_limit=1")
  await assert.rejects(invoke(first,"reserve",d.user,request(d)),{ message:"QUOTA" })
  await control.query("update public.ai_settings set user_daily_limit=5")

  const id = duplicate[0].value.id
  const pet = { text:"select * from public.pets where id=$1 for update",values:[c.petId] }
  const claims = await race(pet,()=>invoke(first,"claim",c.user,{ id,policyVersion:"2026-11-28" }),()=>invoke(second,"claim",c.user,{ id,policyVersion:"2026-11-28" }))
  assert.equal(claims.filter(result=>result.status==="fulfilled").length,2)
  assert.equal(claims.filter(result=>result.value.claimed).length,1)

  const { rows:[global] } = await control.query("select attempts from public.usage_global_daily")
  assert.equal(global.attempts,3)
  console.log(JSON.stringify({ server:details.pg_version,assertions:[
    "two waiters observed on PostgreSQL locks in each test",
    "global quota stops second request", "same key returns one generation",
    "different keys reserve one active generation", "only one worker claims execution", "exactly three attempts",
  ] }))
} finally {
  await Promise.allSettled(group.map(client=>client.end()))
}
