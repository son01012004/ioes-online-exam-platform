import { test } from '@playwright/test'
import { login, recordCase, shot } from './helpers'

test.describe('Proctor E2E', () => {
  test('danh sách phiên thi và modal chi tiết giám thị', async ({ page }) => {
    await recordCase('BB-PRC-01', 'Proctor', 'Đăng nhập proctor@codespark.com / Proctor123!',
      'Đăng nhập thành công và truy cập trang giám thị', async () => {
        await login(page, 'proctor')
        await page.goto('/admin/proctoring')
        await page.waitForLoadState('domcontentloaded')
        await page.waitForTimeout(2500)
        return shot(page, '03_proctor', '01_proctor_session_list.png')
      })

    await recordCase('BB-PRC-02', 'Proctor', 'Chọn phiên thi đầu tiên trong Camera wall',
      'Mở modal chi tiết có webcam, ảnh màn hình mới nhất và log vi phạm', async () => {
        const tiles = page.locator('div[style*="cursor: pointer"]').filter({ has: page.locator('video') })
        const count = Math.min(await tiles.count(), 8)
        let opened = false
        for (let i = 0; i < count; i++) {
          await tiles.nth(i).click({ timeout: 10_000 })
          await page.waitForTimeout(700)
          if (await page.locator('img[data-testid="screen-snapshot-preview"]').count()) {
            opened = true
            break
          }
          const close = page.getByRole('button', { name: /Đóng|Close/ }).first()
          if (await close.count()) await close.click()
        }
        if (!opened) throw new Error('Không tìm thấy phiên có ảnh chụp màn hình mới nhất')
        return shot(page, '03_proctor', '02_proctor_session_detail.png')
      })

    await recordCase('BB-PRC-03', 'Proctor', 'Quan sát bảng điều khiển trong modal chi tiết',
      'Các nút Gửi cảnh báo / Dừng phiên thi / Yêu cầu camera hiển thị', async () => {
        await page.getByRole('button', { name: 'Gửi cảnh báo' }).first().waitFor({ timeout: 10_000 })
        return shot(page, '03_proctor', '03_proctor_violation_logs.png')
      })
  })
})
