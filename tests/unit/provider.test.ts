import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { imageProvider } from "../../src/lib/ai/provider"
import { defaultOptions } from "../../src/lib/contracts"

vi.mock("server-only",() => ({}))
const fetcher = vi.fn<typeof fetch>()
const nativeFetch = globalThis.fetch
beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY","test-key")
  vi.stubGlobal("fetch",(url: RequestInfo | URL,init?: RequestInit) =>
    String(url) === "data:," ? nativeFetch(url,init) : fetcher(url,init),
  )
  fetcher.mockReset()
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

const input = { photos:[Buffer.from("photo A"),Buffer.from("photo B")], styleReferences:[Buffer.from("style A")],
  prompt:"Use the photo for identity and the style reference for treatment", options:defaultOptions }
const model = "gpt-image-2.6-sunburst"
const response = (status: number, body: object) => Response.json(body,{ status,headers:{ "x-request-id":"edit-123" } })

describe("OpenAI SDK 이미지 편집 전송", () => {
  it("원본과 레퍼런스의 바이너리를 순서대로 전송하고 SDK 결과를 읽는다", async () => {
    fetcher.mockResolvedValueOnce(response(200,{ data:[{ b64_json:Buffer.from("image result").toString("base64") }] }))
    const result = await imageProvider("openai",model).edit(input)
    expect(result).toMatchObject({ provider:"openai",model,requestId:"edit-123",bytes:Buffer.from("image result") })
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url,init] = fetcher.mock.calls[0]
    expect(String(url)).toMatch(/\/images\/edits$/)
    const form = init?.body as FormData
    expect(form).toBeInstanceOf(FormData)
    const files = [...form.entries()].filter(([key]) => key.startsWith("image")).map(([,value]) => value as File)
    expect(files.map(file => file.type)).toEqual(["image/webp","image/webp","image/png"])
    expect(await Promise.all(files.map(file => file.text()))).toEqual(["photo A","photo B","style A"])
    expect(form.get("input_fidelity")).toBeNull()
    expect(form.get("n")).toBe("1")
  })

  it.each([[429,"PROVIDER_REJECTED"],[503,"PROVIDER_UNKNOWN"]])("HTTP %d을 분류하고 자동으로 재호출하지 않는다",async (status,code) => {
    fetcher.mockResolvedValueOnce(response(status,{ error:{ message:"test failure" } }))
    await expect(imageProvider("openai",model).edit(input)).rejects.toMatchObject({ code })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it("응답을 받지 못하면 처리 결과가 불명확한 상태로 반환한다",async () => {
    fetcher.mockRejectedValueOnce(Object.assign(new Error("timeout"),{ name:"AbortError" }))
    await expect(imageProvider("openai",model).edit(input)).rejects.toMatchObject({ code:"PROVIDER_UNKNOWN" })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
