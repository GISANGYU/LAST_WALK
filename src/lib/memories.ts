import "server-only"
import { randomUUID } from "node:crypto"
import type { z } from "zod"
import { storageLimit } from "./config.ts"
import type { Letter, LetterPage, Memory, MemoryMedia, MemoryPage, finalizeInput, letterInput, letterPatch,
  lettersQuery, memoriesQuery, memoryInput, memoryPatch } from "./contracts.ts"
import { rpc } from "./db.ts"
import { normalizeMemoryPhoto } from "./images.ts"
import { checkStorage, fileResponse, readUpload } from "./service.ts"
import { memoryMediaPath, removeObjects, saveObject, signedAsset } from "./storage.ts"

type StoredMedia = Omit<MemoryMedia, "url" | "thumbUrl"> & { path: string; thumbPath: string | null }
type StoredMemory = Omit<Memory, "media"> & { media: StoredMedia[] }
type Removed = { media: string[]; thumbnails: (string | null)[] }

const memory = <T>(action: string, user: string, data: object = {}) => rpc<T>("last_walk_memory", action, user, data)

async function presentMedia({ path, thumbPath, ...media }: StoredMedia): Promise<MemoryMedia> {
  const [url, thumbUrl] = await Promise.all([
    signedAsset("memory-media", path, media.id),
    thumbPath ? signedAsset("memory-thumbnails", thumbPath, media.id) : signedAsset("memory-media", path, media.id),
  ])
  return { ...media, url, thumbUrl }
}

async function presentMemory(record: StoredMemory): Promise<Memory> {
  return { ...record, media: await Promise.all(record.media.map(presentMedia)) }
}

async function purge(user: string, memoryId: string, removed: Removed, requestId: string) {
  try {
    await removeObjects("memory-media", removed.media)
    await removeObjects("memory-thumbnails", removed.thumbnails)
    await memory("media_purge", user, { id: memoryId })
  } catch {
    // The rows stay in the deleting state; `pnpm cleanup --apply` removes them later.
    console.error(JSON.stringify({ event: "memory_media_cleanup_required", requestId, memoryId }))
  }
}

export async function listMemories(user: string, query: z.infer<typeof memoriesQuery>): Promise<MemoryPage> {
  const limit = query.limit ?? 20
  const records = await memory<StoredMemory[]>("memories", user, { ...query, limit, cursorNull: query.cursorNull === "true" })
  const last = records.length > limit ? records[limit - 1] : null
  return {
    items: await Promise.all(records.slice(0, limit).map(presentMemory)),
    nextCursor: last ? { cursorDate: last.eventDate, cursorId: last.id, cursorNull: last.eventDate === null } : null,
  }
}

export async function memoryYears(user: string, petId?: string) {
  return memory<(number | null)[]>("memory_years", user, { petId })
}

export async function getMemory(user: string, id: string, staged = false) {
  return presentMemory(await memory<StoredMemory>("memory", user, { id, staged }))
}

export async function createMemory(user: string, input: z.infer<typeof memoryInput>) {
  return presentMemory(await memory<StoredMemory>("memory_create", user, input))
}

export async function addMemoryMedia(user: string, memoryId: string, request: Request, requestId: string) {
  const upload = await readUpload(request)
  const photo = await normalizeMemoryPhoto(upload.bytes, upload.type)
  const record = await memory<StoredMemory>("memory", user, { id: memoryId, staged: true })
  await checkStorage(user, photo.bytes.length + photo.thumbnail.length)
  const mediaId = randomUUID()
  const path = memoryMediaPath(user, record.petId, memoryId, mediaId)
  try {
    await saveObject("memory-media", path, photo.bytes)
    await saveObject("memory-thumbnails", path, photo.thumbnail)
    const stored = await memory<StoredMedia>("media_add", user, {
      id: memoryId, mediaId, path, thumbPath: path, size: photo.bytes.length, thumbSize: photo.thumbnail.length,
      width: photo.width, height: photo.height, storageLimit: storageLimit(),
    })
    return presentMedia({ ...stored, position: null })
  } catch (error) {
    try {
      await removeObjects("memory-media", [path])
      await removeObjects("memory-thumbnails", [path])
    } catch {
      console.error(JSON.stringify({ event: "memory_media_cleanup_required", requestId, memoryId }))
    }
    throw error
  }
}

export async function removeStagedMedia(user: string, memoryId: string, mediaId: string, requestId: string) {
  const removed = await memory<Removed>("media_remove_staged", user, { id: memoryId, mediaId })
  await purge(user, memoryId, removed, requestId)
}

export async function finalizeMemory(user: string, id: string,
  input: z.infer<typeof finalizeInput> | z.infer<typeof memoryPatch>, requestId: string) {
  const result = await memory<{ memory: StoredMemory; removed: Removed }>("finalize", user, { ...input, id })
  await purge(user, id, result.removed, requestId)
  return presentMemory(result.memory)
}

export async function deleteMemory(user: string, id: string, requestId: string) {
  const assets = await memory<Removed>("memory_delete_begin", user, { id })
  try {
    await removeObjects("memory-media", assets.media)
    await removeObjects("memory-thumbnails", assets.thumbnails)
    await memory("memory_delete_finish", user, { id })
  } catch (error) {
    console.error(JSON.stringify({ event: "delete_retry_required", requestId, kind: "memory", id }))
    throw error
  }
}

export async function memoryFile(user: string, mediaId: string, thumb: boolean) {
  const path = await memory<string>("memory_file", user, { mediaId, thumb })
  return fileResponse(thumb ? "memory-thumbnails" : "memory-media", path, mediaId)
}

export async function listLetters(user: string, query: z.infer<typeof lettersQuery>): Promise<LetterPage> {
  const records = await memory<Letter[]>("letters", user, { ...query, limit: 20 })
  const last = records.length > 20 ? records[19] : null
  return { items: records.slice(0, 20), nextCursor: last ? { cursorDate: last.writtenOn, cursorId: last.id } : null }
}

export const getLetter = (user: string, id: string) => memory<Letter>("letter", user, { id })
export const createLetter = (user: string, input: z.infer<typeof letterInput>) => memory<Letter>("letter_create", user, input)
export const updateLetter = (user: string, id: string, input: z.infer<typeof letterPatch>) =>
  memory<Letter>("letter_update", user, { ...input, id })
export const deleteLetter = (user: string, id: string) => memory("letter_delete", user, { id })
