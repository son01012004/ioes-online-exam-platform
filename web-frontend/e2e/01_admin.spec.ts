import { test } from '@playwright/test'
import { login, recordCase, shot } from './helpers'

test.describe('Admin E2E', () => {
  test('dashboard, quản lý người dùng/khóa học và cấu hình', async ({ page }) => {
    await recordCase('BB-ADM-01', 'Admin', 'Đăng nhập admin@codespark.com / Admin123!',
      'Vào Dashboard Admin và hiển thị tên người dùng', async () => {
        await login(page, 'admin')
        await page.goto('/admin/dashboard')
        await page.waitForLoadState('networkidle')
        return shot(page, '01_admin', '01_admin_dashboard.png')
      })

    await recordCase('BB-ADM-02', 'Admin', 'Mở /admin/users',
      'Hiển thị danh sách người dùng kèm nút Thêm người dùng', async () => {
        await page.goto('/admin/users')
        await page.getByRole('button', { name: 'Thêm người dùng' }).waitFor()
        return shot(page, '01_admin', '02_admin_users.png')
      })

    await recordCase('BB-ADM-03', 'Admin', 'Mở /admin/courses',
      'Hiển thị danh sách khóa học kèm nút Thêm khóa học', async () => {
        await page.goto('/admin/courses')
        await page.getByRole('button', { name: 'Thêm khóa học' }).waitFor()
        return shot(page, '01_admin', '03_admin_courses.png')
      })

    await recordCase('BB-ADM-04', 'Admin', 'Mở tab Cài đặt tại /admin/admin',
      'Hiển thị cấu hình hệ thống', async () => {
        await page.goto('/admin/admin')
        await page.getByRole('button', { name: 'Cài đặt' }).click()
        return shot(page, '01_admin', '04_admin_settings.png')
      })
  })
})
