import { test } from '@playwright/test'
import { STUDENT_QUIZ_ID, login, mockMonitorShare, recordCase, shot } from './helpers'

test.describe('Student E2E', () => {
  test.use({ permissions: ['camera', 'microphone'] })

  test('đăng nhập, pre-check camera/màn hình, làm bài và nộp bài', async ({ page }) => {
    await mockMonitorShare(page)

    await recordCase('BB-STU-01', 'Student', 'Đăng nhập user@codespark.com / User123!',
      'Đăng nhập thành công với vai trò STUDENT', async () => {
        await login(page, 'student')
        return shot(page, '04_student', '01_student_login.png')
      })

    await recordCase('BB-STU-02', 'Student', `Mở /exam/${STUDENT_QUIZ_ID}/pre-check và bấm Kiểm tra camera`,
      'Hiển thị bước kiểm tra camera', async () => {
        await page.goto(`/exam/${STUDENT_QUIZ_ID}/pre-check`)
        await page.getByRole('button', { name: 'Kiểm tra camera' }).click()
        await page.waitForTimeout(2000)
        return shot(page, '04_student', '02_student_precheck_camera.png')
      })

    await recordCase('BB-STU-03', 'Student', 'Tiếp tục sang bước chia sẻ màn hình, bấm Chọn toàn bộ màn hình',
      'data-testid screen-share-precheck hiển thị và trạng thái đã chia sẻ', async () => {
        await page.getByRole('button', { name: 'Tiếp tục' }).click()
        await page.locator('[data-testid="screen-share-precheck"]').waitFor()
        await shot(page, '04_student', '03_student_precheck_screenshare_prompt.png')
        await page.getByRole('button', { name: 'Chọn toàn bộ màn hình' }).click()
        await page.getByRole('button', { name: 'Đã chia sẻ toàn bộ màn hình' }).waitFor({ timeout: 15_000 })
        return shot(page, '04_student', '04_student_precheck_screenshare.png')
      })

    await recordCase('BB-STU-04', 'Student', 'Bấm Tiếp tục và Bắt đầu làm bài',
      'Vào giao diện /take với danh sách câu hỏi', async () => {
        await page.getByRole('button', { name: 'Tiếp tục' }).click()
        await page.getByRole('button', { name: 'Bắt đầu làm bài' }).click()
        await page.locator('input[type="radio"]').first().waitFor({ timeout: 20_000 })
        return shot(page, '04_student', '05_student_take_exam.png')
      })

    await recordCase('BB-STU-05', 'Student', 'Kích hoạt cảnh báo giám thị trên giao diện làm bài',
      'Banner cảnh báo role=alert hiển thị', async () => {
        await page.evaluate(() => window.dispatchEvent(new CustomEvent('exam-admin-warning', {
          detail: { message: 'Cảnh báo giám thị: hãy giữ camera và màn hình chia sẻ.' },
        })))
        await page.locator('[data-testid="admin-warning-banner"]').waitFor({ timeout: 10_000 })
        return shot(page, '04_student', '06_student_warning_banner.png')
      })

    await recordCase('BB-STU-06', 'Student', 'Trả lời các câu hỏi và bấm Nộp bài / Nộp bài ngay',
      'Nộp bài thành công, chuyển tới trang kết quả có điểm số', async () => {
        const groups = page.locator('input[type="radio"]')
        const total = await groups.count()
        for (let i = 0; i < total; i += 5) {
          await groups.nth(i).check()
        }
        await page.getByRole('button', { name: 'Nộp bài', exact: true }).click()
        const confirm = page.getByRole('button', { name: 'Nộp bài ngay' })
        if (await confirm.count()) await confirm.click()
        await page.waitForURL(/\/result/, { timeout: 25_000 })
        return shot(page, '04_student', '07_student_submit_result.png')
      })
  })
})
