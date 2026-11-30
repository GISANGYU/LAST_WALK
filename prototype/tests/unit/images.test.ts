import sharp from "sharp"
import { describe, expect, it } from "vitest"
import { normalizePhoto, normalizeResult, photoTransferLimit } from "../../src/lib/images"

describe("원본과 결과 이미지 검증", () => {
  const png = (width: number, height: number) => sharp({
    create:{ width,height,channels:3,background:"#895837" },
  }).png().toBuffer()

  it("웹용 WebP로 리사이즈하고 메타데이터를 제거한다", async () => {
    const jpeg = await sharp(await png(1700,850)).jpeg().withMetadata({ orientation:6 }).toBuffer()
    const result = await normalizePhoto(jpeg,"image/jpeg")
    const meta = await sharp(result.bytes).metadata()
    expect(meta).toMatchObject({ format:"webp",width:800,height:1600 })
    expect(meta.exif).toBeUndefined()
  })

  it("MIME 위장, 손상 파일, 25MP 초과 원본, 전송 한도 초과를 거절한다", async () => {
    await expect(normalizePhoto(await png(100,100),"image/jpeg")).rejects.toMatchObject({ code:"INVALID_IMAGE" })
    await expect(normalizePhoto((await png(100,100)).subarray(0,70),"image/png")).rejects.toMatchObject({ code:"INVALID_IMAGE" })
    await expect(normalizePhoto(await png(5001,5000),"image/png")).rejects.toMatchObject({ code:"INVALID_IMAGE" })
    await expect(normalizePhoto(Buffer.alloc(photoTransferLimit+1),"image/png")).rejects.toMatchObject({ code:"TOO_LARGE" })
  })

  it("유효한 제공자 응답을 PNG로 변환하고 비이미지 응답을 거절한다", async () => {
    const webp = await sharp(await png(10,10)).webp().toBuffer()
    expect((await sharp(await normalizeResult(webp)).metadata()).format).toBe("png")
    await expect(normalizeResult(Buffer.from("not an image"))).rejects.toThrow()
  })
})
