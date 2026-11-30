import { AppError } from "./errors.ts"

export function limitedBody(request: Request, limit: number) {
  if (Number(request.headers.get("content-length")) > limit) throw new AppError("TOO_LARGE")
  let size = 0
  const stream = request.body?.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
    transform(chunk,controller) {
      size += chunk.byteLength
      if (size > limit) throw new AppError("TOO_LARGE")
      controller.enqueue(chunk)
    },
  }))
  const contentType = request.headers.get("content-type") || ""
  return new Response(stream,{ headers:{ "Content-Type":contentType } })
}

export function readJson(request: Request): Promise<unknown> {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "")) {
    throw new AppError("INVALID")
  }
  return limitedBody(request,16 * 1024).json()
}
