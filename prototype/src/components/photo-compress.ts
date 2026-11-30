"use client"

export const photoTypes = ["image/jpeg","image/png","image/webp"]
export type Picked = { file: File; url: string }

export async function compress(file: File) {
  const head = new Uint8Array(await file.slice(0,12).arrayBuffer())
  const sniffed = head[0] === 255 && head[1] === 216 && head[2] === 255 ? "image/jpeg"
    : [137,80,78,71,13,10,26,10].every((byte,i) => head[i] === byte) ? "image/png"
    : String.fromCharCode(...head.slice(0,4)) === "RIFF" && String.fromCharCode(...head.slice(8,12)) === "WEBP" ? "image/webp"
    : null
  if (sniffed !== file.type) throw new Error("사진 형식이 파일 내용과 맞지 않아요.")
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("열 수 없는 사진이에요.") })
  try {
    if (bitmap.width * bitmap.height > 25_000_000) throw new Error("2,500만 픽셀 이하의 사진을 선택해 주세요.")
    const ratio = Math.min(1,1600 / Math.max(bitmap.width,bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1,Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1,Math.round(bitmap.height * ratio))
    const context = canvas.getContext("2d")
    if (!context) throw new Error("이 브라우저에서는 사진을 처리할 수 없어요.")
    context.drawImage(bitmap,0,0,canvas.width,canvas.height)
    for (const quality of [0.9,0.78,0.64,0.5]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,"image/webp",quality))
      if (blob && blob.size <= 2 * 1024 * 1024 && photoTypes.includes(blob.type)) return blob
    }
    throw new Error("전송할 사진을 2MB 이하로 줄일 수 없어요.")
  } finally { bitmap.close() }
}
