import "server-only"
import { randomUUID } from "node:crypto"
import { makePrompt } from "./ai/prompt.ts"
import { imageProvider, type Usage } from "./ai/provider.ts"
import { environment, storageLimit } from "./config.ts"
import { policyVersion, type Generation, type HistoryPage, type Pet, type Photo, type Representative, type Status,
  type generationInput, type historyInput } from "./contracts.ts"
import { db } from "./db.ts"
import { AppError } from "./errors.ts"
import { normalizePhoto, normalizeResult, photoTransferLimit } from "./images.ts"
import { limitedBody } from "./request-body.ts"
import { contentType, originalPath, outputPath, readObject, removeObjects, saveObject, signedAsset,
  type SignedBucket } from "./storage.ts"
import type { z } from "zod"

type StoredPhoto = Omit<Photo, "url"> & { path: string | null }
type StoredRepresentative = Omit<Representative, "url"> & { path: string }
type StoredPet = Omit<Pet, "photos" | "representative"> & { photos: StoredPhoto[]; representative: StoredRepresentative | null }
type StoredGeneration = Omit<Generation, "photos" | "outputUrl"> & { photos: StoredPhoto[]; outputPath: string | null }
type Claim = { claimed: false; status: Status } | {
  claimed: true; status: "running"; petId: string; photos: string[]; references: string[];
  provider: "mock" | "openai"; model: string; prompt: string; options: Generation["options"];
}
type DeleteAssets = { originals?: string[]; outputs?: string[]; memoryMedia?: string[]; memoryThumbnails?: string[] }

export async function presentPhoto({ path, ...photo }: StoredPhoto): Promise<Photo> {
  return { ...photo, url: path ? await signedAsset("pet-originals", path, photo.id) : null }
}

export async function presentPet(pet: StoredPet): Promise<Pet> {
  const { representative, ...rest } = pet
  const [photos, url] = await Promise.all([
    Promise.all(pet.photos.map(presentPhoto)),
    representative ? signedAsset("pet-generations", representative.path, representative.id) : null,
  ])
  return { ...rest, photos, representative: representative && url ? {
    id: representative.id, provider: representative.provider, styleName: representative.styleName,
    createdAt: representative.createdAt, url,
  } : null }
}

async function presentGeneration({ photos, outputPath: path, ...generation }: StoredGeneration): Promise<Generation> {
  const [signedPhotos, outputUrl] = await Promise.all([
    Promise.all(photos.map(presentPhoto)),
    path ? signedAsset("pet-generations", path, generation.id) : null,
  ])
  return { ...generation, photos: signedPhotos, outputUrl }
}

export async function pets(user: string) {
  return Promise.all((await db<StoredPet[]>("pets",user)).map(presentPet))
}

export async function pet(user: string, action: "pet" | "pet_add" | "pet_update", data: object) {
  return presentPet(await db<StoredPet>(action,user,data))
}

export async function setRepresentative(user: string, petId: string, generationId: string | null) {
  return presentPet(await db<StoredPet>("representative_set",user,{ id:petId, generationId }))
}

/** Reads one multipart image within the transfer limit. */
export async function readUpload(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) throw new AppError("INVALID")
  let form: FormData
  try {
    form = await limitedBody(request,photoTransferLimit + 64 * 1024).formData()
  } catch (error) {
    if (error instanceof AppError) throw error
    throw new AppError("INVALID")
  }
  const file = form.get("file")
  if (!(file instanceof File) || !file.size) throw new AppError("INVALID_IMAGE")
  if (file.size > photoTransferLimit) throw new AppError("TOO_LARGE")
  return { bytes: Buffer.from(await file.arrayBuffer()), type: file.type }
}

/** Fails early when the account has no room left; the DB re-checks under the profile lock. */
export async function checkStorage(user: string, bytes: number) {
  if (await db<number>("storage_usage",user) + bytes > storageLimit()) throw new AppError("STORAGE_LIMIT")
}

export async function addPhoto(user: string, petId: string, request: Request, requestId: string) {
  const upload = await readUpload(request)
  const { bytes, width, height } = await normalizePhoto(upload.bytes,upload.type)
  await db("pet",user,{ id: petId })
  await checkStorage(user,bytes.length)
  const id = randomUUID()
  const path = originalPath(user,petId,id)
  try {
    await saveObject("pet-originals",path,bytes)
    const url = await signedAsset("pet-originals",path,id)
    const photo = await db<StoredPhoto>("photo_add",user,{ id,petId,path,width,height,size:bytes.length,storageLimit:storageLimit() })
    return { id:photo.id,width:photo.width,height:photo.height,url }
  } catch (error) {
    try {
      if (!(await db<boolean>("cleanup_check",null,{ path }))) await removeObjects("pet-originals",[path])
    } catch {
      console.error(JSON.stringify({ event: "photo_cleanup_required", requestId, path }))
    }
    throw error
  }
}

export async function reserve(user: string, input: z.infer<typeof generationInput>) {
  const { provider, model } = environment()
  const { requestKey, ...payload } = input
  const style = await db<{ prompt_template: string }>("style_prompt",user,{ styleId:input.styleId })
  // Only the selected photos and the generation options ever reach the provider; letters and memories never do.
  return db<{ id: string; status: Status }>("reserve",user,{
    ...payload, requestKey, payload, provider, model, policyVersion,
    prompt: makePrompt(style.prompt_template,payload.options),
  })
}

export async function run(user: string, id: string, requestId: string) {
  const configured = environment()
  const claimed = await db<Claim>("claim",user,{ id, policyVersion })
  if (!claimed.claimed) return { status: claimed.status }
  let providerRequestId: string | undefined
  let usage: Usage | undefined
  let sent = false
  let uncertain = false
  let path: string
  try {
    if (claimed.provider !== configured.provider) throw new AppError("UNAVAILABLE")
    const [photos, styleReferences] = await Promise.all([
      Promise.all(claimed.photos.map(path => readObject("pet-originals",path))),
      Promise.all(claimed.references.map(path => readObject("style-references",path))),
    ])
    sent = true
    const result = await imageProvider(claimed.provider,claimed.model).edit({
      photos, styleReferences, prompt: claimed.prompt, options: claimed.options, signal: AbortSignal.timeout(240_000),
    })
    providerRequestId = result.requestId
    usage = result.usage
    const bytes = await normalizeResult(result.bytes)
    path = outputPath(user,claimed.petId,id)
    uncertain = true
    await saveObject("pet-generations",path,bytes)
  } catch (error) {
    const status = uncertain || (error instanceof AppError && error.code === "PROVIDER_UNKNOWN") ? "unknown" : "failed"
    const code = status === "unknown" ? "PROVIDER_UNKNOWN"
      : error instanceof AppError && error.code === "PROVIDER_REJECTED" ? "PROVIDER_REJECTED" : "PROCESSING_FAILED"
    await db("finalize",user,{ id, status, providerRequestId, errorCode:code, sent, usage }).catch(() => {
      console.error(JSON.stringify({ event: "generation_recovery_required", requestId, generationId:id }))
    })
    if (code === "PROCESSING_FAILED") throw new AppError("UNAVAILABLE")
    throw new AppError(code)
  }
  try {
    return await db<{ status: Status }>("finalize",user,{ id, status:"succeeded", path, providerRequestId, sent, usage })
  } catch (error) {
    console.error(JSON.stringify({ event: "generation_recovery_required", requestId, generationId:id }))
    throw error
  }
}

export async function generation(user: string, id: string) {
  return presentGeneration(await db<StoredGeneration>("generation",user,{ id }))
}

export async function history(user: string, query: z.infer<typeof historyInput>): Promise<HistoryPage> {
  const records = await db<StoredGeneration[]>("history",user,query)
  const last = records.length > 20 ? records[19] : null
  return {
    items: await Promise.all(records.slice(0,20).map(presentGeneration)),
    nextCursor: last ? { cursor:last.createdAt, beforeId:last.id } : null,
  }
}

export async function remove(user: string, id: string, kind: "pet" | "photo" | "generation", requestId: string, cascade = false) {
  const assets = await db<DeleteAssets>(kind + "_delete_begin",user,{ id,cascade })
  try {
    await removeObjects("pet-generations",assets.outputs || [])
    await removeObjects("pet-originals",assets.originals || [])
    await removeObjects("memory-media",assets.memoryMedia || [])
    await removeObjects("memory-thumbnails",assets.memoryThumbnails || [])
    await db(kind + "_delete_finish",user,{ id })
  } catch (error) {
    console.error(JSON.stringify({ event: "delete_retry_required", requestId, kind, id }))
    throw error
  }
}

/** Streams a private file locally, or redirects to a 300 second signed URL in remote mode. */
export async function fileResponse(bucket: SignedBucket, path: string, id: string, download = false, filename?: string) {
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" }
  if (environment().remote) {
    return new Response(null,{ status:302, headers:{ ...headers, Location:await signedAsset(bucket,path,id,download) } })
  }
  const bytes = await readObject(bucket,path)
  return new Response(new Uint8Array(bytes),{ headers:{
    ...headers,
    "Content-Type": contentType(bucket),
    ...(download ? { "Content-Disposition": 'attachment; filename="' + (filename || "last-walk-" + id + ".png") + '"' } : {}),
  } })
}

export async function asset(user: string, id: string, kind: "photo" | "generation", download = false) {
  const path = await db<string>(kind === "photo" ? "photo_file" : "output_file",user,{ id })
  return fileResponse(kind === "photo" ? "pet-originals" : "pet-generations",path,id,download)
}
