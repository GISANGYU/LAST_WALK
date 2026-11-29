import "server-only"
import { randomUUID } from "node:crypto"
import { link, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { environment, localRoot } from "./config.ts"
import { AppError } from "./errors.ts"
import { admin } from "./supabase/admin.ts"

export type Bucket = "pet-originals" | "pet-generations" | "style-references" | "memory-media" | "memory-thumbnails" | "user-exports"
export const userBuckets = ["pet-originals", "pet-generations", "memory-media", "memory-thumbnails", "user-exports"] as const
export type UserBucket = (typeof userBuckets)[number]

const id = "[a-f0-9-]{36}"
const patterns: Record<Bucket, RegExp> = {
  "pet-originals": new RegExp(`^${id}/${id}/${id}\\.webp$`),
  "pet-generations": new RegExp(`^${id}/${id}/${id}\\.png$`),
  "style-references": /^[a-z][a-z0-9-]{0,39}\/[1-9][0-9]*\/[a-f0-9-]{36}\.png$/,
  "memory-media": new RegExp(`^${id}/${id}/${id}/${id}\\.webp$`),
  "memory-thumbnails": new RegExp(`^${id}/${id}/${id}/${id}\\.webp$`),
  "user-exports": new RegExp(`^${id}/${id}\\.json$`),
}
const contentTypes: Record<Bucket, string> = {
  "pet-originals": "image/webp", "pet-generations": "image/png", "style-references": "image/png",
  "memory-media": "image/webp", "memory-thumbnails": "image/webp", "user-exports": "application/json",
}

export function originalPath(user: string, pet: string, photo: string) {
  return [user,pet,photo].join("/") + ".webp"
}

export function outputPath(user: string, pet: string, generation: string) {
  return [user,pet,generation].join("/") + ".png"
}

export function memoryMediaPath(user: string, pet: string, memory: string, media: string) {
  return [user,pet,memory,media].join("/") + ".webp"
}

export function exportPath(user: string, exportId: string) {
  return user + "/" + exportId + ".json"
}

export function checkedPath(bucket: Bucket, path: string) {
  if (!patterns[bucket].test(path)) throw new AppError("UNAVAILABLE")
  return path
}

function filename(bucket: Bucket, path: string) {
  return join(localRoot(), "files", bucket, checkedPath(bucket, path))
}

export async function readObject(bucket: Bucket, path: string): Promise<Buffer> {
  checkedPath(bucket,path)
  if (environment().remote) {
    const { data, error } = await admin().storage.from(bucket).download(path)
    if (error) throw new AppError("UNAVAILABLE")
    return Buffer.from(await data.arrayBuffer())
  }
  return readFile(filename(bucket,path))
}

export async function saveObject(bucket: Bucket, path: string, bytes: Buffer) {
  checkedPath(bucket,path)
  if (environment().remote) {
    const { error } = await admin().storage.from(bucket).upload(path, bytes, {
      contentType: contentTypes[bucket], upsert: false,
    })
    if (error) throw new AppError("UNAVAILABLE")
    return
  }
  const file = filename(bucket,path)
  await mkdir(dirname(file), { recursive: true })
  const temp = file + "." + randomUUID() + ".tmp"
  try {
    await writeFile(temp, bytes, { flag: "wx" })
    await link(temp, file)
  } finally {
    await rm(temp, { force: true })
  }
}

export async function removeObjects(bucket: Bucket, paths: (string | null | undefined)[]) {
  const unique = [...new Set(paths.filter((path): path is string => Boolean(path)))]
  if (!unique.length) return
  for (const path of unique) checkedPath(bucket,path)
  if (environment().remote) {
    const storage = admin().storage.from(bucket)
    for (let i = 0; i < unique.length; i += 100) {
      const { error } = await storage.remove(unique.slice(i,i+100))
      if (error) throw new AppError("UNAVAILABLE")
    }
    return
  }
  for (const path of unique) await rm(filename(bucket,path), { force: true })
}

/** Lists every object under a user's prefix through the Storage API (never the storage tables). */
export async function listUserObjects(bucket: UserBucket, user: string): Promise<string[]> {
  if (!new RegExp("^" + id + "$").test(user)) throw new AppError("UNAVAILABLE")
  if (environment().remote) {
    const storage = admin().storage.from(bucket)
    const found: string[] = []
    const walk = async (prefix: string, depth: number) => {
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await storage.list(prefix, { limit: 1000, offset })
        if (error) throw new AppError("UNAVAILABLE")
        for (const entry of data) {
          const path = prefix + "/" + entry.name
          // Folders are returned without an id.
          if (entry.id === null && depth < 4) await walk(path, depth + 1)
          else found.push(path)
        }
        if (data.length < 1000) break
      }
    }
    await walk(user, 1)
    return found
  }
  const root = join(localRoot(), "files", bucket, user)
  try {
    const entries = await readdir(root, { recursive: true, withFileTypes: true })
    return entries.filter(entry => entry.isFile())
      .map(entry => (user + "/" + join(entry.parentPath, entry.name).slice(root.length + 1)).replaceAll("\\", "/"))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
    throw error
  }
}

export type SignedBucket = "pet-originals" | "pet-generations" | "memory-media" | "memory-thumbnails" | "user-exports"
const localRoutes: Record<SignedBucket, (id: string, download: boolean) => string> = {
  "pet-originals": id => "/api/photos/" + id + "/file",
  "pet-generations": (id, download) => "/api/generations/" + id + (download ? "/download" : "/file"),
  "memory-media": id => "/api/memory-media/" + id + "/file",
  "memory-thumbnails": id => "/api/memory-media/" + id + "/file?thumb=1",
  "user-exports": id => "/api/privacy/exports/" + id + "/file",
}

export async function signedAsset(bucket: SignedBucket, path: string, id: string, download = false) {
  checkedPath(bucket,path)
  if (!environment().remote) return localRoutes[bucket](id, download)
  const name = bucket === "user-exports" ? "last-walk-export-" + id + ".json" : "last-walk-" + id + ".png"
  const { data, error } = await admin().storage.from(bucket).createSignedUrl(path, 300,
    download ? { download: name } : {})
  if (error) throw new AppError("UNAVAILABLE")
  return data.signedUrl
}

export function contentType(bucket: Bucket) {
  return contentTypes[bucket]
}
