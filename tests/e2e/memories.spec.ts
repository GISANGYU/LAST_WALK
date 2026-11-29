import { test, expect, type Page } from "@playwright/test"
import sharp from "sharp"

const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

test("360px에서 추억·타임라인·편지, 관리자 차단, 내보내기와 계정 삭제", async ({ page,baseURL }) => {
  const sample = await sharp("public/last-walk-cover.webp").resize(300).png().toBuffer()
  page.on("dialog",dialog => dialog.accept())
  await page.setViewportSize({ width:360,height:780 })
  await page.goto("/login")
  await page.getByRole("button",{ name:"로컬 체험 시작" }).click()
  await page.getByRole("button",{ name:"나중에 할게요" }).click({ timeout:30_000 })
  await expect(page.getByText("등록한 반려동물이 없어요")).toBeVisible()
  await expect(page.getByRole("navigation",{ name:"하단 메뉴" })).toBeVisible()
  await noHorizontalScroll(page)

  await page.getByRole("link",{ name:"반려동물 등록" }).click()
  await page.getByLabel("이름").fill("초코")
  await page.getByLabel("지금의 상태").selectOption("deceased")
  await page.getByLabel("기억하는 날").fill("2025-10-01")
  await page.getByRole("button",{ name:"반려동물 등록" }).click()
  await expect(page.getByRole("heading",{ name:"초코",exact:true })).toBeVisible()
  await expect(page.getByText("무지개다리를 건넜어요")).toBeVisible()
  await page.waitForURL(/\/pets\/[0-9a-f-]{36}$/)
  const petId = page.url().split("/").at(-1)!

  // Album + photo, then edit keeps the record and bumps the version.
  await page.goto("/memories/new?petId=" + petId)
  await page.getByLabel("제목").fill("처음 함께 간 공원")
  await page.getByLabel("날짜",{ exact:true }).fill("2024-05-12")
  await page.getByLabel("내용").fill("햇살이 좋았던 날")
  await page.getByLabel("추억 사진 선택").setInputFiles({ name:"park.png",mimeType:"image/png",buffer:sample })
  await page.getByRole("button",{ name:"추억 저장" }).click()
  await expect(page.getByRole("heading",{ name:"처음 함께 간 공원" })).toBeVisible()
  await expect(page.getByRole("button",{ name:"사진 1 크게 보기" })).toBeVisible()
  await page.waitForURL(/\/memories\/[0-9a-f-]{36}$/)
  const memoryId = page.url().split("/").at(-1)!
  await noHorizontalScroll(page)
  await page.getByRole("link",{ name:"수정" }).click()
  await page.getByLabel("제목").fill("처음 함께 간 큰 공원")
  await page.getByRole("button",{ name:"추억 저장" }).click()
  await expect(page.getByRole("heading",{ name:"처음 함께 간 큰 공원" })).toBeVisible()

  // Text-only memory without a date lands in the undated section.
  await page.goto("/memories/new?petId=" + petId)
  await page.getByLabel("제목").fill("자주 가던 골목")
  await page.getByLabel("날짜를 정확히 몰라요").check()
  await page.getByLabel("내용").fill("언제였는지 기억나지 않지만 좋았던 산책")
  await page.getByRole("button",{ name:"추억 저장" }).click()
  await expect(page.getByRole("heading",{ name:"자주 가던 골목" })).toBeVisible()

  await page.goto("/memories")
  await expect(page.getByRole("link",{ name:/처음 함께 간 큰 공원/ })).toBeVisible()
  await expect(page.getByRole("link",{ name:/자주 가던 골목/ })).toBeVisible()
  await page.getByRole("tab",{ name:"타임라인" }).click()
  await expect(page.getByRole("heading",{ name:"날짜 미상" })).toBeVisible()
  await expect(page.getByText("2024년 5월 12일")).toBeVisible()
  await noHorizontalScroll(page)

  // Private letter: create, edit, then delete.
  await page.goto("/letters/new?petId=" + petId)
  await expect(page.getByText(/답장을 만들지 않으며/)).toBeVisible()
  await page.getByLabel("제목").fill("오늘의 편지")
  await page.getByRole("textbox",{ name:/^편지/ }).fill("<b>함께했던</b> 순간을 기억하고 있어.")
  await page.getByRole("button",{ name:"편지 저장" }).click()
  await expect(page.getByText("<b>함께했던</b> 순간을 기억하고 있어.")).toBeVisible()
  await page.waitForURL(/\/letters\/[0-9a-f-]{36}$/)
  const letterId = page.url().split("/").at(-1)!
  await page.getByRole("button",{ name:"수정" }).click()
  await page.getByLabel("제목").fill("오늘의 긴 편지")
  await page.getByRole("button",{ name:"편지 저장" }).click()
  await expect(page.getByRole("heading",{ name:"오늘의 긴 편지" })).toBeVisible()
  const stale = await page.request.patch("/api/letters/" + letterId,{ headers:{ origin:baseURL! },data:{ version:1,title:"늦은 수정" } })
  expect(stale.status()).toBe(409)
  await page.getByRole("button",{ name:"삭제" }).click()
  await page.getByRole("tab",{ name:"편지" }).waitFor()
  expect((await page.request.get("/api/letters/" + letterId)).status()).toBe(404)

  // Admin is server-gated.
  expect((await page.request.get("/api/admin/overview")).status()).toBe(403)
  await page.goto("/admin")
  await expect(page.getByText("이 화면을 볼 수 있는 권한이 없어요.")).toBeVisible()

  // Export contains only this account's data and is served to the owner only.
  await page.goto("/settings/privacy")
  await page.getByRole("button",{ name:"내보내기 만들기" }).click()
  await expect(page.getByRole("button",{ name:"받기" })).toBeVisible()
  const exports = (await (await page.request.get("/api/privacy/exports")).json()).data
  const file = await page.request.get("/api/privacy/exports/" + exports[0].id + "/file")
  const exported = await file.json()
  expect(exported.memories.map((item: { title:string }) => item.title)).toContain("처음 함께 간 큰 공원")
  expect(JSON.stringify(exported)).not.toContain("prompt")
  expect(exported.files.items.some((item: { kind:string }) => item.kind === "memory-photo")).toBe(true)
  const media = (await (await page.request.get("/api/memories/" + memoryId)).json()).data.media[0]

  // Account deletion needs a fresh code, then every session and file becomes unreachable.
  await page.getByRole("button",{ name:"본인 확인 코드 받기" }).click()
  const code = (await page.getByText(/로컬 체험용 확인 코드/).locator("strong").textContent())!
  await page.getByLabel("확인 코드").fill(code)
  await page.getByLabel(/확인을 위해/).fill("계정 삭제")
  await page.getByRole("button",{ name:"계정 영구 삭제" }).click()
  await expect(page.getByText("계정과 데이터 삭제가 완료됐어요.")).toBeVisible({ timeout:20_000 })
  expect((await page.request.get("/api/me")).status()).toBe(401)
  expect((await page.request.get(media.url)).status()).toBe(401)
  await page.getByRole("button",{ name:"처음 화면으로" }).click()
  await expect(page.getByRole("heading",{ level:1 })).toContainText("함께한 기억을")
})
