import { mkdir,writeFile } from "node:fs/promises"
import { initializeLocal } from "../src/lib/local-platform.ts"

const types: Record<string,string> = {
  uuid:"string",text:"string",timestamptz:"string",date:"string",int2:"number",int4:"number",
  bool:"boolean",jsonb:"Json",_text:"string[]",int8:"number",numeric:"number",void:"undefined",
}
type Column = { table_name:string; column_name:string; udt_name:string; is_nullable:string; column_default:string | null }
type Relation = { table_name:string; foreignKeyName:string; columns:string[]; isOneToOne:boolean; referencedRelation:string; referencedColumns:string[] }

async function main() {
  const db = await initializeLocal()
  try {
    const { rows:columns } = await db.query<Column>(
      "select table_name,column_name,udt_name,is_nullable,column_default from information_schema.columns " +
      "where table_schema='public' order by table_name,ordinal_position",
    )
    const { rows:relations } = await db.query<Relation>(`
      select src.relname as table_name, con.conname as "foreignKeyName",
        array(select a.attname from unnest(con.conkey) with ordinality as keys(n,i)
          join pg_attribute a on a.attrelid=con.conrelid and a.attnum=keys.n order by keys.i) as columns,
        exists(select 1 from pg_constraint pk where pk.conrelid=con.conrelid
          and pk.contype in ('p','u') and pk.conkey=con.conkey) as "isOneToOne",
        dst.relname as "referencedRelation",
        array(select a.attname from unnest(con.confkey) with ordinality as keys(n,i)
          join pg_attribute a on a.attrelid=con.confrelid and a.attnum=keys.n order by keys.i) as "referencedColumns"
      from pg_constraint con join pg_class src on src.oid=con.conrelid join pg_class dst on dst.oid=con.confrelid
      where con.contype='f' and src.relnamespace='public'::regnamespace and dst.relnamespace='public'::regnamespace
      order by src.relname,con.conname
    `)
    const { rows:functions } = await db.query<{ name:string; names:string[]; types:string[]; returned:string }>(`
      select proname as name, proargnames as names,
        array(select t.typname from unnest(proargtypes::oid[]) with ordinality as a(oid,pos)
          join pg_type t on t.oid=a.oid order by a.pos) as types,
        pg_type.typname as returned
      from pg_proc join pg_type on pg_type.oid=prorettype
      where pronamespace='public'::regnamespace and pg_type.typname<>'trigger' order by proname
    `)
    const lines = [
      "// Generated from the local migration. Run pnpm types:local to regenerate.",
      "export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]",
      "", "export type Database = {", "  public: {", "    Tables: {",
    ]
    const typeOf = (name: string) => {
      if (!types[name]) throw new Error("Unknown PostgreSQL type " + name)
      return types[name]
    }
    for (const table of new Set(columns.map(column => column.table_name))) {
      lines.push("      " + table + ": {")
      const fields = columns.filter(column => column.table_name === table)
      for (const operation of ["Row","Insert","Update"]) {
        lines.push("        " + operation + ": {")
        for (const column of fields) {
          const nullable = column.is_nullable === "YES"
          const optional = operation === "Update" || (operation === "Insert" && (nullable || column.column_default !== null))
          lines.push("          " + column.column_name + (optional ? "?" : "") + ": " +
            typeOf(column.udt_name) + (nullable ? " | null" : ""))
        }
        lines.push("        }")
      }
      const joins = relations.filter(item => item.table_name === table)
      lines.push(joins.length ? "        Relationships: [" : "        Relationships: []")
      for (const entry of joins) {
        lines.push("          {")
        for (const key of ["foreignKeyName","columns","isOneToOne","referencedRelation","referencedColumns"] as const) {
          lines.push("            " + key + ": " + JSON.stringify(entry[key]))
        }
        lines.push("          },")
      }
      if (joins.length) lines.push("        ]")
      lines.push("      }")
    }
    lines.push("    }", "    Views: Record<never, never>", "    Functions: {")
    for (const fn of functions) {
      lines.push("      " + fn.name + ": {", "        Args: {")
      fn.names.forEach((name,index) => {
        const adminAction = fn.name.startsWith("last_walk") && name === "p_user"
        lines.push("          " + name + ": " + typeOf(fn.types[index]) + (adminAction ? " | null" : ""))
      })
      lines.push("        }", "        Returns: " + typeOf(fn.returned), "      }")
    }
    lines.push("    }", "    Enums: Record<never, never>", "    CompositeTypes: Record<never, never>", "  }", "}", "")
    await mkdir("src/types",{ recursive:true })
    await writeFile("src/types/database.ts",lines.join("\n"))
  } finally { await db.close() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
