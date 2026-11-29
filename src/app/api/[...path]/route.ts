import { randomUUID } from "node:crypto"
import { z } from "zod"
import * as adminService from "@/lib/admin"
import { currentUser, login, logout, verifyOtp } from "@/lib/auth"
import { appOrigin, environment, storageLimit } from "@/lib/config"
import { adminGenerationsQuery, adminRange, adminSettingsPatch, consentInput, deleteAccountInput, feedbackInput,
  finalizeInput, generationInput, historyInput, letterInput, letterPatch, lettersQuery, meInput, memoriesQuery,
  memoryInput, memoryPatch, otpInput, petInput, reconcileInput, representativeInput, uuid } from "@/lib/contracts"
import { db } from "@/lib/db"
import { AppError, publicError } from "@/lib/errors"
import * as memories from "@/lib/memories"
import * as privacy from "@/lib/privacy"
import { readJson } from "@/lib/request-body"
import { addPhoto, asset, generation, history, pet, pets, remove, reserve, run, setRepresentative } from "@/lib/service"

export const runtime = "nodejs"
export const maxDuration = 300
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }
const json = (data: unknown, status = 200) => Response.json({ data },{ status,headers })
const empty = () => new Response(null,{ status:204,headers })
const id = (value: string | undefined) => {
  if (!value || !uuid.safeParse(value).success) throw new AppError("NOT_FOUND")
  return value
}
const queryOf = (url: URL) => Object.fromEntries(url.searchParams)

type Context = { request: Request; method: string; path: string[]; url: URL; requestId: string }

async function publicRoutes({ request, method, path }: Context): Promise<Response | undefined> {
  const [root,first,second] = path
  if (root === "auth" && path.length === 2) {
    if (first === "mode" && method === "GET") {
      const { remote, provider } = environment()
      return json({ demo:!remote, provider })
    }
    if ((first === "login" || first === "otp") && method === "POST") {
      return json(await login(environment().remote ? otpInput.parse(await readJson(request)) : {}))
    }
    if (first === "verify" && method === "POST") return json(await verifyOtp(await readJson(request)))
    if (first === "logout" && method === "POST") {
      await logout()
      return empty()
    }
    if (first === "session" && method === "GET") {
      const user = await currentUser()
      return json({ demo:user.demo, provider:environment().provider })
    }
  }
  // Receipt-based status for an account that no longer has a session.
  if (root === "privacy" && first === "deletion-status" && !second) {
    const receipt = request.headers.get("x-deletion-receipt")
    if (method === "GET") return json(await privacy.deletionStatus(receipt))
    if (method === "POST") return json(await privacy.resumeDeletion(receipt))
  }
}

async function userRoutes({ request, method, path, url, requestId }: Context, user: Awaited<ReturnType<typeof currentUser>>) {
  const uid = user.id
  const [root,a,b,c] = path
  const query = queryOf(url)
  const body = () => readJson(request)
  const n = path.length

  if (root === "me" && n === 1) {
    if (method === "GET") return json({ ...await db<object>("me",uid), email:user.email, demo:user.demo, storageLimit:storageLimit() })
    if (method === "PATCH") return json(await db("me_update",uid,meInput.parse(await body())))
  }
  if (root === "pets") {
    if (n === 1 && method === "GET") return json(await pets(uid))
    if (n === 1 && method === "POST") return json(await pet(uid,"pet_add",petInput.parse(await body())),201)
    const petId = id(a)
    if (n === 2 && method === "GET") return json(await pet(uid,"pet",{ id:petId }))
    if (n === 2 && method === "PATCH") return json(await pet(uid,"pet_update",{ ...petInput.parse(await body()), id:petId }))
    if (n === 2 && method === "DELETE") {
      await remove(uid,petId,"pet",requestId)
      return empty()
    }
    if (n === 3 && b === "photos" && method === "POST") return json(await addPhoto(uid,petId,request,requestId),201)
    if (n === 3 && b === "representative" && method === "PUT") {
      return json(await setRepresentative(uid,petId,representativeInput.parse(await body()).generationId))
    }
  }
  if (root === "photos") {
    const photoId = id(a)
    if (n === 3 && b === "file" && method === "GET") return asset(uid,photoId,"photo")
    if (n === 2 && method === "DELETE") {
      const cascade = z.enum(["true","false"]).optional().parse(url.searchParams.get("cascade") ?? undefined)
      await remove(uid,photoId,"photo",requestId,cascade === "true")
      return empty()
    }
  }
  if (root === "styles" && n === 1 && method === "GET") {
    return json(await db(url.searchParams.get("history") === "true" ? "history_styles" : "styles",uid))
  }
  if (root === "consents") {
    if (n === 1 && method === "GET") return json(await privacy.consentStatus(uid))
    if (n === 1 && method === "POST") return json(await db("consent",uid,consentInput.parse(await body())),201)
    if (n === 2 && a === "ai" && method === "DELETE") return json(await privacy.withdrawConsent(uid))
  }
  if (root === "generations") {
    if (n === 1 && method === "GET") return json(await history(uid,historyInput.parse(query)))
    if (n === 1 && method === "POST") return json(await reserve(uid,generationInput.parse(await body())),202)
    const generationId = id(a)
    if (n === 2 && method === "GET") return json(await generation(uid,generationId))
    if (n === 2 && method === "DELETE") {
      await remove(uid,generationId,"generation",requestId)
      return empty()
    }
    if (n === 3 && b === "run" && method === "POST") return json(await run(uid,generationId,requestId))
    if (n === 3 && b === "download" && method === "GET") return asset(uid,generationId,"generation",true)
    if (n === 3 && b === "file" && method === "GET") return asset(uid,generationId,"generation")
    if (n === 3 && b === "feedback" && method === "POST") {
      return json(await db("feedback",uid,{ ...feedbackInput.parse(await body()), id:generationId }))
    }
  }
  if (root === "memories") {
    if (n === 1 && method === "GET") return json(await memories.listMemories(uid,memoriesQuery.parse(query)))
    if (n === 1 && method === "POST") return json(await memories.createMemory(uid,memoryInput.parse(await body())),201)
    if (n === 2 && a === "years" && method === "GET") {
      return json(await memories.memoryYears(uid,uuid.optional().parse(url.searchParams.get("petId") ?? undefined)))
    }
    const memoryId = id(a)
    if (n === 2 && method === "GET") return json(await memories.getMemory(uid,memoryId,url.searchParams.get("staged") === "true"))
    if (n === 2 && method === "PATCH") return json(await memories.finalizeMemory(uid,memoryId,memoryPatch.parse(await body()),requestId))
    if (n === 2 && method === "DELETE") {
      await memories.deleteMemory(uid,memoryId,requestId)
      return empty()
    }
    if (n === 3 && b === "media" && method === "POST") return json(await memories.addMemoryMedia(uid,memoryId,request,requestId),201)
    if (n === 3 && b === "finalize" && method === "POST") {
      return json(await memories.finalizeMemory(uid,memoryId,finalizeInput.parse(await body()),requestId))
    }
    if (n === 4 && b === "media" && method === "DELETE") {
      await memories.removeStagedMedia(uid,memoryId,id(c),requestId)
      return empty()
    }
  }
  if (root === "memory-media" && n === 3 && b === "file" && method === "GET") {
    return memories.memoryFile(uid,id(a),url.searchParams.get("thumb") === "1")
  }
  if (root === "letters") {
    if (n === 1 && method === "GET") return json(await memories.listLetters(uid,lettersQuery.parse(query)))
    if (n === 1 && method === "POST") return json(await memories.createLetter(uid,letterInput.parse(await body())),201)
    const letterId = id(a)
    if (n === 2 && method === "GET") return json(await memories.getLetter(uid,letterId))
    if (n === 2 && method === "PATCH") return json(await memories.updateLetter(uid,letterId,letterPatch.parse(await body())))
    if (n === 2 && method === "DELETE") {
      await memories.deleteLetter(uid,letterId)
      return empty()
    }
  }
  if (root === "admin") {
    // Every admin RPC re-checks admin_roles on the server; the UI never decides access.
    if (n === 2 && a === "me" && method === "GET") return json(await adminService.adminRole(uid))
    if (n === 2 && a === "overview" && method === "GET") return json(await adminService.overview(uid,adminRange.parse(query)))
    if (n === 2 && a === "generations" && method === "GET") {
      return json(await adminService.generations(uid,adminGenerationsQuery.parse(query)))
    }
    if (n === 2 && a === "settings" && method === "GET") return json(await adminService.settings(uid))
    if (n === 2 && a === "settings" && method === "PATCH") {
      return json(await adminService.updateSettings(uid,adminSettingsPatch.parse(await body())))
    }
    if (n === 4 && a === "generations" && c === "reconcile" && method === "POST") {
      return json(await adminService.reconcile(uid,id(b),reconcileInput.parse(await body())))
    }
  }
  if (root === "privacy") {
    if (n === 2 && a === "export" && method === "POST") return json(await privacy.createExport(uid),201)
    if (n === 2 && a === "exports" && method === "GET") return json(await privacy.listExports(uid))
    if (n === 3 && a === "exports" && method === "GET") return json(await privacy.getExport(uid,id(b)))
    if (n === 4 && a === "exports" && c === "file" && method === "GET") return privacy.exportFile(uid,id(b))
    if (n === 2 && a === "reauth" && method === "POST") return json(await privacy.startReauth(user))
    if (n === 2 && a === "delete-account" && method === "POST") {
      return json(await privacy.deleteAccount(user,deleteAccountInput.parse(await body())),202)
    }
  }
  if (root === "deletion-jobs" && n === 2 && method === "GET") return json(await privacy.deletionJob(uid,id(a)))
}

async function dispatch(context: Context) {
  if (context.path.length > 4) throw new AppError("NOT_FOUND")
  if (context.method !== "GET" && context.request.headers.get("origin") !== appOrigin()) throw new AppError("ORIGIN")
  const open = await publicRoutes(context)
  if (open) return open
  const response = await userRoutes(context,await currentUser())
  if (!response) throw new AppError("NOT_FOUND")
  return response
}

async function handle(request: Request, route: { params: Promise<{ path: string[] }> }) {
  const requestId = randomUUID()
  const { path } = await route.params
  try {
    const response = await dispatch({ request, method:request.method, path, url:new URL(request.url), requestId })
    response.headers.set("X-Request-ID",requestId)
    return response
  } catch (error) {
    const { code, message, status } = publicError(error)
    console[status >= 500 ? "error" : "info"](JSON.stringify({
      event:"api_error", requestId, method:request.method, resource:path[0], code, status,
    }))
    return Response.json({ error:{ code,message,requestId } },{ status,headers:{ ...headers,"X-Request-ID":requestId } })
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as PUT, handle as DELETE }
