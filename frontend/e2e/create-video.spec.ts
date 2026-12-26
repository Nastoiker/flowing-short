import { expect, test } from '@playwright/test'

test('a failed music catalog can be retried without losing the video draft', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  let attempts = 0
  await page.route(/\/api\/music\/?$/, route => {
    attempts++
    if (attempts === 1) return route.fulfill({ status: 503, json: {} })
    if (attempts === 2) return route.abort()
    return route.fulfill({ json: [{ id: 'demo-track', name: 'Demo track' }] })
  })
  await page.goto('/createVideo')
  const alert = page.getByRole('alert').filter({ hasText: 'Не удалось загрузить музыку' })
  const retry = alert.getByRole('button', { name: 'Повторить загрузку музыки' })
  await expect(alert).toBeVisible()
  await page.locator('#name').fill('Черновик видео')
  await retry.click()
  await expect.poll(() => attempts).toBe(2)
  await expect(alert).toBeVisible()
  await retry.click()
  await expect(alert).toHaveCount(0)
  await expect(page.locator('#name')).toHaveValue('Черновик видео')
  await page.getByRole('combobox', { name: 'Выберите музыку' }).click()
  await page.getByRole('option', { name: 'Demo track' }).click()
  await expect(page.locator('#musicId')).toContainText('Demo track')
  expect(errors).toEqual([])
})

test('an empty music catalog leaves the video form available', async ({ page }) => {
  await page.route(/\/api\/music\/?$/, route => route.fulfill({ json: [] }))
  await page.goto('/createVideo')
  await expect(page.getByText('Музыки пока нет. Видео можно создать без неё.')).toBeVisible()
  await expect(page.locator('#name')).toBeEditable()
  await expect(page.getByRole('button', { name: 'Повторить загрузку музыки' })).toHaveCount(0)
})
