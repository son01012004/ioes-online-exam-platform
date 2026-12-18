import { test } from '@playwright/test'
import { EXAM_ID, login, recordCase, shot } from './helpers'

test.describe('Teacher E2E', () => {
  test('quản lý đề thi, kết quả, trùng đáp án và xuất báo cáo', async ({ page }) => {
    let token = ''
    await recordCase('BB-TCH-01', 'Teacher', 'Đăng nhập teacher@codespark.com / Teacher123!',
      'Đăng nhập thành công, có token', async () => {
        token = await login(page, 'teacher')
        return shot(page, '02_teacher', '01_teacher_login.png')
      })

    await recordCase('BB-TCH-02', 'Teacher', 'Mở /admin/exams',
      'Hiển thị danh sách đề thi kèm nút Thêm đề thi', async () => {
        await page.goto('/admin/exams')
        await page.getByRole('button', { name: 'Thêm đề thi' }).waitFor()
        return shot(page, '02_teacher', '02_teacher_exam_management.png')
      })

    await recordCase('BB-TCH-03', 'Teacher', 'Mở /admin/analytics tab Báo cáo thi',
      'Hiển thị kết quả thi và các nút Excel/CSV/PDF', async () => {
        await page.goto('/admin/analytics')
        await page.getByRole('button', { name: 'Báo cáo thi' }).click()
        await page.getByRole('button', { name: 'PDF' }).waitFor()
        return shot(page, '02_teacher', '03_teacher_results_analytics.png')
      })

    await recordCase('BB-TCH-04', 'Teacher', `GET /analytics/answer-overlap?examId=${EXAM_ID}`,
      'API trả 200 và có dữ liệu phân tích trùng đáp án', async () => {
        const response = await page.request.get(
          `http://localhost:8080/analytics/answer-overlap?examId=${EXAM_ID}`,
          { headers: { Authorization: `Bearer ${token}` } },
        )
        if (response.status() !== 200) throw new Error(`HTTP ${response.status()}`)
        const body = await response.json()
        if (!body?.data) throw new Error('Thiếu data answer-overlap')
        return shot(page, '02_teacher', '04_teacher_answer_overlap.png')
      })

    await recordCase('BB-TCH-05', 'Teacher', 'Chọn xuất Excel/PDF trên báo cáo thi',
      'Nút xuất dữ liệu hiển thị đầy đủ (Excel/CSV/PDF)', async () => {
        await page.getByRole('button', { name: 'Excel' }).waitFor()
        await page.getByRole('button', { name: 'CSV' }).waitFor()
        return shot(page, '02_teacher', '05_teacher_exports.png')
      })
  })
})
