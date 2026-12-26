import { expect, test } from "@playwright/test"

const empty = { videos: [], channels: [], musics: [], tags: [] }
const creator = { id: "creator", login: "Demo creator" }
const video = (id: string) => ({
  id,
  Title: "Story " + id,
  authorVideo: creator,
  embed_link: "/demo.mp4",
  createdAt: "2026-01-01",
  tag: [],
})
const endpoint = "**/api/Video/found/**"

test("search retains independent sections and retries the same offset without duplicates", async ({
  page,
}) => {
  const requests: string[] = []
  let first = true
  await page.route(endpoint, (route) => {
    const { searchParams } = new URL(route.request().url())
    requests.push(searchParams.toString())
    if (searchParams.get("offset") === "12") {
      if (first) {
        first = false
        return route.fulfill({ status: 503, json: {} })
      }
      return route.fulfill({
        json: {
          ...empty,
          videos: [video("11"), video("12")],
          channels: [{ id: "12", login: "Person 12" }],
        },
      })
    }
    const ids = Array.from({ length: 13 }, (_, index) => String(index))
    return route.fulfill({
      json: {
        ...empty,
        videos: ids.map(video),
        channels: ids.map((id) => ({ id, login: "Person " + id })),
        tags: ids.slice(0, 12).map(video),
      },
    })
  })
  await page.goto("/founded/Demo")
  const main = page.getByRole("main")
  const articles = main.getByRole("article")
  const more = main.getByRole("button", { name: "Показать ещё" })
  await expect(articles).toHaveCount(12)
  await more.click()
  await expect(main.getByRole("alert")).toContainText("следующую страницу")
  await expect(articles).toHaveCount(12)
  await main.getByRole("button", { name: "Повторить загрузку" }).click()
  await expect(articles).toHaveCount(13)
  await expect(more).toHaveCount(0)
  await main.getByRole("button", { name: "Каналы" }).click()
  await expect(main.getByText("Person 12", { exact: true })).toHaveCount(0)
  await expect(articles).toHaveCount(12)
  await more.click()
  await expect(articles).toHaveCount(13)
  await expect(main.getByText("Person 12", { exact: true })).toBeVisible()
  await expect(
    main.getByRole("link", { name: "Подписаться" }).first()
  ).toHaveAttribute("href", "/authorization")
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    )
    .toBe(true)
  await main.getByRole("button", { name: "Теги" }).click()
  await expect(articles).toHaveCount(12)
  await expect(more).toHaveCount(0)
  await main.getByRole("button", { name: "Музыка" }).click()
  await expect(main.getByText(/ничего не найдено/)).toBeVisible()
  await main.getByRole("button", { name: "Видео", exact: true }).click()
  await expect(articles).toHaveCount(13)
  expect(requests).toEqual([
    "limit=13&offset=0",
    "limit=13&offset=12",
    "limit=13&offset=12",
  ])
})

test("search rejects incomplete responses, handles offline retry and routes Unicode safely", async ({
  page,
}) => {
  const term = "Чай & #10?"
  let attempts = 0
  await page.route(endpoint, (route) => {
    const url = new URL(route.request().url())
    expect(decodeURIComponent(url.pathname)).toBe("/api/Video/found/:" + term)
    if (++attempts === 1)
      return route.fulfill({ json: { ...empty, videos: [{ id: "broken" }] } })
    if (attempts === 2) return route.abort()
    return route.fulfill({ json: { ...empty, videos: [video("valid")] } })
  })
  await page.goto("/founded/" + encodeURIComponent(term))
  const main = page.getByRole("main")
  await expect(main.getByRole("heading", { level: 1 })).toContainText(term)
  const retry = main.getByRole("button", { name: "Повторить загрузку" })
  await expect(main.getByRole("alert")).toContainText("выполнить поиск")
  await retry.click()
  await expect.poll(() => attempts).toBe(2)
  await retry.click()
  await expect(main.getByLabel("Story valid", { exact: true })).toBeVisible()
  await expect(main.getByRole("alert")).toHaveCount(0)
  await page.reload()
  await expect(main.getByRole("heading", { level: 1 })).toContainText(term)
  await expect(main.getByLabel("Story valid", { exact: true })).toBeVisible()
})

test("an older search cannot replace a newer result", async ({ page }) => {
  let release: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(endpoint, async (route) => {
    if (route.request().url().includes(":old")) {
      await gate
      return route.fulfill({ json: { ...empty, videos: [video("old")] } })
    }
    return route.fulfill({ json: { ...empty, videos: [video("new")] } })
  })
  const pending = page.waitForRequest("**/api/Video/found/:old?*")
  await page.goto("/founded/old")
  await pending
  const search = page.getByRole("searchbox")
  await search.fill("new")
  await search.press("Enter")
  await expect(page.getByLabel("Story new", { exact: true })).toBeVisible()
  const done = page.waitForResponse("**/api/Video/found/:old?*")
  release()
  await done
  await expect(page.getByLabel("Story new", { exact: true })).toBeVisible()
  await expect(page.getByLabel("Story old", { exact: true })).toHaveCount(0)
})

test("following from results needs a successful API response and syncs across sections", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("token", "synthetic-viewer")
  )
  await page.route("**/api/auth/authByJwt", (route) =>
    route.fulfill({ json: { id: "viewer", login: "Viewer", folowing: [] } })
  )
  await page.route(endpoint, (route) =>
    route.fulfill({
      json: { ...empty, channels: [creator], videos: [video("first")] },
    })
  )
  let attempts = 0
  await page.route("**/api/user/followChannel", (route) => {
    expect(route.request().postDataJSON()).toEqual({ authorId: creator.id })
    if (++attempts === 1) return route.fulfill({ status: 503, json: {} })
    return route.fulfill({ json: { id: "relation", authorId: creator.id } })
  })
  await page.goto("/founded/creator")
  const main = page.getByRole("main")
  await main.getByRole("button", { name: "Каналы" }).click()
  const follow = main.getByRole("button", { name: "Подписаться", exact: true })
  await follow.click()
  await expect(main.getByRole("alert")).toContainText("изменить подписку")
  await follow.click()
  await expect(main.getByRole("button", { name: "Отписаться" })).toBeVisible()
  await main.getByRole("button", { name: "Видео", exact: true }).click()
  await expect(main.getByRole("button", { name: "Отписаться" })).toBeVisible()
})
