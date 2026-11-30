import { expect, test } from "@playwright/test"

test("the app controls the media wall preview from arrival through farewell", async ({ page, context }) => {
  await page.setViewportSize({ width:390, height:844 })
  await page.goto("/")
  await page.getByRole("link",{ name:"미디어월 체험 미리보기" }).click()
  await expect(page.getByRole("heading",{ name:"마지막 산책을 준비해요" })).toBeVisible()
  const wallOpening = context.waitForEvent("page")
  await page.getByRole("button",{ name:"미디어월 창 열기" }).click()
  const wall = await wallOpening
  await expect(page.getByRole("status")).toHaveText("미디어월 데모 창이 열렸어요")

  const caption = wall.locator("figcaption strong")
  for (const [action, scene] of [
    ["입장 체험","산책의 시작"],
    ["산책 시작","함께 걷기"],
    ["마지막 인사로","마지막 인사"],
    ["산책 마무리","산책을 마쳤어요"],
  ]) {
    await page.getByRole("button",{ name:action, exact:true }).click()
    await expect(caption).toHaveText(scene)
  }
  await expect(page.getByRole("link",{ name:"로그인하고 추억 남기기" })).toHaveAttribute("href","/login")

  await wall.close()
  await page.reload()
  await page.getByRole("button",{ name:"입장 체험" }).click()
  await page.getByRole("button",{ name:"건너뛰기" }).click()
  await expect(page.getByRole("heading",{ name:"산책을 마쳤어요" })).toBeVisible()
})
