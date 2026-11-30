import { randomUUID } from "node:crypto"
import sharp from "sharp"
import { beforeEach,describe,expect,it,vi } from "vitest"
import { AppError } from "../../src/lib/errors"
import { defaultOptions,policyVersion } from "../../src/lib/contracts"
import { run } from "../../src/lib/service"
import { db } from "../../src/lib/db"
import { imageProvider } from "../../src/lib/ai/provider"
import { readObject,saveObject } from "../../src/lib/storage"

vi.mock("server-only",() => ({}))
vi.mock("../../src/lib/config.ts",() => ({ environment:() => ({ provider:"mock" }) }))
vi.mock("../../src/lib/db.ts",() => ({ db:vi.fn() }))
vi.mock("../../src/lib/ai/provider.ts",() => ({ imageProvider:vi.fn() }))
vi.mock("../../src/lib/storage.ts",() => ({
  readObject:vi.fn(), saveObject:vi.fn(), outputPath:() => "output.png",
}))

const database = vi.mocked(db)
const save = vi.mocked(saveObject)
const edit = vi.fn<ReturnType<typeof imageProvider>["edit"]>()
const user = randomUUID()
const id = randomUUID()
const requestId = randomUUID()
const claim = { claimed:true,status:"running",petId:randomUUID(),provider:"mock",model:"mock-photo-v1",
  photos:["source.webp"],references:[],options:defaultOptions,prompt:"test" }

beforeEach(async () => {
  vi.resetAllMocks()
  database.mockImplementation(async action => (action === "claim" ? claim : { status:"succeeded" }) as never)
  vi.mocked(readObject).mockResolvedValue(Buffer.from("source"))
  vi.mocked(imageProvider).mockReturnValue({ edit })
  edit.mockResolvedValue({ bytes:await sharp({ create:{ width:10,height:10,channels:3,background:"tan" } }).png().toBuffer(),
    provider:"mock",model:"mock-photo-v1",mimeType:"image/png" })
})

describe("실행 실패 및 복구",() => {
  it("실행권이 없을 때 제공자를 호출하지 않는다",async () => {
    database.mockResolvedValueOnce({ claimed:false,status:"unknown" })
    expect(await run(user,id,requestId)).toEqual({ status:"unknown" })
    expect(edit).not.toHaveBeenCalled()
  })

  it.each([["PROVIDER_REJECTED","failed"],["PROVIDER_UNKNOWN","unknown"]] as const)(
    "%s 오류를 %s로 기록한다",async (code,status) => {
      edit.mockRejectedValueOnce(new AppError(code))
      await expect(run(user,id,requestId)).rejects.toMatchObject({ code })
      expect(database).toHaveBeenCalledWith("finalize",user,expect.objectContaining({ status,errorCode:code }))
      expect(edit).toHaveBeenCalledTimes(1)
      expect(save).not.toHaveBeenCalled()
    },
  )

  it("실행 직전 정책 버전으로 재검증하고, 제공자 호출 전 실패는 미과금(sent:false)으로 기록한다",async () => {
    vi.mocked(readObject).mockRejectedValueOnce(new Error("storage read failed"))
    await expect(run(user,id,requestId)).rejects.toMatchObject({ code:"UNAVAILABLE" })
    expect(database).toHaveBeenNthCalledWith(1,"claim",user,{ id,policyVersion })
    expect(database).toHaveBeenCalledWith("finalize",user,expect.objectContaining({ status:"failed",sent:false }))
    expect(edit).not.toHaveBeenCalled()
  })

  it("제공자 사용량을 비용 추정용으로 전달한다",async () => {
    edit.mockResolvedValueOnce({ bytes:await sharp({ create:{ width:10,height:10,channels:3,background:"tan" } }).png().toBuffer(),
      provider:"mock",model:"mock-photo-v1",mimeType:"image/png",usage:{ inputTokens:10,outputTokens:20 } })
    await run(user,id,requestId)
    expect(database).toHaveBeenLastCalledWith("finalize",user,expect.objectContaining({
      status:"succeeded",sent:true,usage:{ inputTokens:10,outputTokens:20 } }))
  })

  it("결과 저장 실패 시 불확실 상태를 남긴다",async () => {
    save.mockRejectedValueOnce(new Error("storage transport failed"))
    await expect(run(user,id,requestId)).rejects.toMatchObject({ code:"PROVIDER_UNKNOWN" })
    expect(database).toHaveBeenCalledWith("finalize",user,expect.objectContaining({ status:"unknown" }))
    expect(edit).toHaveBeenCalledTimes(1)
  })

  it("결과 저장 후 DB 갱신 실패 시 결과를 보존하고 재호출하지 않는다",async () => {
    database.mockResolvedValueOnce(claim).mockRejectedValueOnce(new AppError("UNAVAILABLE"))
    const logger = vi.spyOn(console,"error").mockImplementation(() => {})
    try {
      await expect(run(user,id,requestId)).rejects.toMatchObject({ code:"UNAVAILABLE" })
      expect(save).toHaveBeenCalledTimes(1)
      expect(edit).toHaveBeenCalledTimes(1)
      expect(database).toHaveBeenCalledTimes(2)
      expect(logger).toHaveBeenCalledWith(expect.stringContaining("generation_recovery_required"))
    } finally { logger.mockRestore() }
  })
})
