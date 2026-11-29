import { PGlite } from "@electric-sql/pglite"
import { readdir, readFile } from "node:fs/promises"

export const localPlatformSql = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create schema storage;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create table storage.buckets (id text primary key, name text not null, public boolean not null,
    file_size_limit bigint, allowed_mime_types text[]);
  grant usage on schema auth to authenticated;
  create schema local_demo;
  create table local_demo.sessions (
    token_hash text primary key,
    user_id uuid not null references auth.users(id),
    expires_at timestamptz not null default now() + interval '7 days'
  );
`

// Objects added after v1 that only exist in the local demo platform.
const localPlatformExtrasSql = `
  create table if not exists local_demo.migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  );
  create table if not exists local_demo.reauth_codes (
    user_id uuid primary key references auth.users(id) on delete cascade,
    code_hash text not null,
    expires_at timestamptz not null
  );
`

export const firstMigration = "20261128132006_last_walk.sql"
const migrationDir = "supabase/migrations"

export async function migrationFiles() {
  return (await readdir(migrationDir)).filter(file => /^\d{14}_[a-z0-9_]+\.sql$/.test(file)).sort()
}

/** Applies pending migrations in file name order and records each one in local_demo.migrations. */
export async function migrateLocal(db: PGlite) {
  const files = await migrationFiles()
  const { rows } = await db.query<{ platform: string | null; history: string | null }>(
    "select to_regclass('local_demo.sessions') as platform, to_regclass('local_demo.migrations') as history",
  )
  const fresh = !rows[0].platform
  const applied: string[] = []
  await db.transaction(async tx => {
    if (fresh) await tx.exec(localPlatformSql)
    await tx.exec(localPlatformExtrasSql)
    // Instances created by the prototype ran v1 at initialization without keeping a history.
    if (!fresh && !rows[0].history) {
      await tx.query("insert into local_demo.migrations(name) values($1) on conflict do nothing", [firstMigration])
    }
    const done = new Set((await tx.query<{ name: string }>("select name from local_demo.migrations")).rows.map(row => row.name))
    for (const file of files) {
      if (done.has(file)) continue
      await tx.exec(await readFile(migrationDir + "/" + file, "utf8"))
      await tx.query("insert into local_demo.migrations(name) values($1)", [file])
      applied.push(file)
    }
    if (fresh) await tx.exec(await readFile("supabase/seed.sql", "utf8"))
  })
  return applied
}

export async function initializeLocal(directory?: string) {
  const db = await PGlite.create(directory)
  try {
    await migrateLocal(db)
    return db
  } catch (error) {
    await db.close()
    throw error
  }
}
