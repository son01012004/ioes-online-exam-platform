import { test } from '@playwright/test'
import { STUDENT_QUIZ_ID, login, recordCase, shot } from './helpers'

test.describe('Blockchain & DevSecOps E2E', () => {
  test('trạng thái module blockchain và đối soát kết quả bài thi', async ({ page }) => {
    await recordCase('BB-BLK-01', 'Admin', 'Mở /admin/security',
      'Hiển thị trạng thái các module blockchain', async () => {
        await login(page, 'admin')
        await page.goto('/admin/security')
        await page.waitForLoadState('domcontentloaded')
        await page.waitForTimeout(1500)
        return shot(page, '05_blockchain_devsecops', '01_blockchain_security_status.png')
      })

    await recordCase('BB-BLK-02', 'Student', 'Mở trang kết quả kèm submissionId và bấm Đối soát',
      'Panel xác thực blockchain hiển thị trạng thái đối soát và hash', async () => {
        await page.evaluate(() => localStorage.clear())
        const token = await login(page, 'student')
        const response = await page.request.get('http://localhost:8080/api/exam/my-submissions', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const payload = await response.json()
        const submissionId = (payload.data ?? payload)[0]?.id
        if (!submissionId) throw new Error('Không có submission để đối soát')
        await page.goto(`/exam/${STUDENT_QUIZ_ID}/result?submissionId=${submissionId}`)
        await page.getByRole('button', { name: 'Đối soát' }).click()
        await page.waitForTimeout(2500)
        return shot(page, '05_blockchain_devsecops', '02_blockchain_verification_panel.png')
      })
  })
})
