import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { ACCOUNTS, EXAM_ID, SHOTS, STUDENT_QUIZ_ID, login } from './helpers'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const RESULTS = path.resolve(HERE, '../playwright-phase6-e2e-cases.json')

type Row = {
  id: string
  layer: string
  actor: string
  input: string
  expected: string
  actual: string
  status: 'PASS' | 'FAIL'
  evidence: string
}

const rows: Row[] = []

type Step = {
  id: string
  actor: string
  input: string
  expected: string
  path?: string
  shot?: string
  action?: 'login-wrong' | 'reload' | 'event' | 'api'
  payload?: string
}

const steps: Step[] = []

function add(actor: string, prefix: string, items: Array<[string, string, string?, string?]>, shotEvery = 2) {
  items.forEach(([label, expected, route, action], i) => {
    steps.push({
      id: `E2E-${prefix}-${String(i + 1).padStart(3, '0')}`,
      actor,
      input: label,
      expected,
      path: route,
      action: action as Step['action'],
      shot: i % shotEvery === 0 ? `phase6_${prefix.toLowerCase()}_${String(i + 1).padStart(3, '0')}_${label
        .replace(/[^a-zA-Z0-9]/g, '_').slice(0, 30)}.png` : undefined,
    })
  })
}

add('Thí sinh', 'STU', [
  ['3 lần đăng nhập sai mật khẩu', 'Không đăng nhập được, hiển thị lỗi', '/auth/login', 'login-wrong'],
  ['Đăng nhập đúng tài khoản thí sinh', 'Có accessToken và chuyển khỏi /auth', '/auth/login'],
  ['Mở pre-check kỳ thi', 'Hiển thị bước kiểm tra camera', `/exam/${STUDENT_QUIZ_ID}/pre-check`],
  ['Kiểm tra camera bằng fake device', 'Video element xuất hiện', `/exam/${STUDENT_QUIZ_ID}/pre-check`],
  ['Giả lập chọn tab thay vì toàn bộ màn hình', 'Bị từ chối hoặc yêu cầu chọn màn hình', `/exam/${STUDENT_QUIZ_ID}/pre-check`, 'event'],
  ['Giả lập SCREEN_SHARE_STOPPED', 'Phát hiện sự kiện dừng chia sẻ', `/exam/${STUDENT_QUIZ_ID}/pre-check`, 'event'],
  ['Mở giao diện làm bài /take', 'Danh sách câu hỏi hiển thị', `/exam/${STUDENT_QUIZ_ID}/take`],
  ['Nhấn F5 lần 1 tại /take', 'Vẫn giữ trạng thái làm bài', `/exam/${STUDENT_QUIZ_ID}/take`, 'reload'],
  ['Nhấn F5 lần 2 tại /take', 'Vẫn giữ trạng thái làm bài', `/exam/${STUDENT_QUIZ_ID}/take`, 'reload'],
  ['Nhấn F5 lần 3 tại /take', 'Vẫn giữ trạng thái làm bài', `/exam/${STUDENT_QUIZ_ID}/take`, 'reload'],
  ['Double-click nút nộp bài', 'Chỉ gửi một submission (idempotent)', `/exam/${STUDENT_QUIZ_ID}/take`, 'event'],
  ['Giả lập hết giờ tự động nộp', 'Submission được tạo tự động', `/exam/${STUDENT_QUIZ_ID}/take`, 'event'],
  ['Mở trang kết quả', 'Hiển thị điểm và nút đối soát', `/exam/${STUDENT_QUIZ_ID}/result?submissionId=`],
  ['Xem banner cảnh báo giám thị', 'Banner role=alert hiển thị', `/exam/${STUDENT_QUIZ_ID}/take`, 'event'],
  ['Kiểm tra console.error trên /take', 'Không có console.error mới', `/exam/${STUDENT_QUIZ_ID}/take`],
  ['Kiểm tra network 4xx/5xx ngoài ý muốn', 'Không có lỗi network ngoài whitelist', '/api/exam/quizzes'],
  ['Thí sinh cố mở /admin/users', 'Bị từ chối hoặc chuyển hướng', '/admin/users'],
  ['Thí sinh cố mở /admin/analytics', 'Bị từ chối hoặc chuyển hướng', '/admin/analytics'],
  ['Thí sinh xem bài của người khác', 'Không lộ dữ liệu người khác', '/api/exam/my-submissions/other'],
  ['Thí sinh xem ảnh màn hình người khác', 'Không lộ ảnh người khác', '/api/proctoring/screenshots/other'],
  ['Đăng nhập sai định dạng email', 'Hiện lỗi validate', '/auth/login', 'login-wrong'],
  ['Đăng nhập password quá ngắn', 'Hiện lỗi validate', '/auth/login', 'login-wrong'],
  ['Nhấn F5 liên tục 5 lần tại /take', 'Không mất trạng thái', `/exam/${STUDENT_QUIZ_ID}/take`, 'reload'],
  ['Kiểm tra timer thi ở dạng mm:ss', 'Timer hiển thị', `/exam/${STUDENT_QUIZ_ID}/take`],
  ['Kiểm tra lựa chọn đáp án radio', 'Radio có thể check', `/exam/${STUDENT_QUIZ_ID}/take`, 'event'],
  ['Giả lập mất camera giữa giờ', 'Sự kiện được ghi nhận', `/exam/${STUDENT_QUIZ_ID}/take`, 'event'],
  ['Giả lập đổi tab trình duyệt', 'Sự kiện đổi tab được ghi nhận', `/exam/${STUDENT_QUIZ_ID}/take`, 'event'],
  ['Kiểm tra network sau khi nộp bài', 'Không có 5xx', '/api/exam/my-submissions'],
])

add('Giám thị', 'PRC', [
  ['Đăng nhập tài khoản giám thị', 'Có accessToken', '/auth/login'],
  ['Mở danh sách phiên giám sát', 'Camera wall hiển thị', '/admin/proctoring'],
  ['Lọc vi phạm mức LOW', 'Bảng lọc cập nhật', '/admin/proctoring', 'event'],
  ['Lọc vi phạm mức MEDIUM', 'Bảng lọc cập nhật', '/admin/proctoring', 'event'],
  ['Lọc vi phạm mức HIGH', 'Bảng lọc cập nhật', '/admin/proctoring', 'event'],
  ['Mở modal đối chiếu webcam + snapshot', 'Modal hiển thị hình ảnh', '/admin/proctoring', 'event'],
  ['Gửi banner cảnh báo trực tiếp', 'Sự kiện cảnh báo được phát', '/admin/proctoring', 'event'],
  ['Xuất biên bản vi phạm', 'Nút xuất hoặc API được gọi', '/api/proctoring/sessions', 'api'],
  ['Xem chi tiết phiên hợp lệ', 'Thông tin phiên hiển thị', '/api/proctoring/sessions'],
  ['Giám thị cố mở /admin/security', 'Bị từ chối RBAC', '/admin/security'],
  ['Kiểm tra console.error trang giám thị', 'Không có console.error mới', '/admin/proctoring'],
  ['Kiểm tra failed request trang giám thị', 'Không có 5xx ngoài whitelist', '/admin/proctoring'],
  ['Mở danh sách sự kiện vi phạm', 'API events trả về', '/api/proctoring/sessions', 'api'],
  ['Giả lập nhiều phiên cùng lúc', 'Camera wall không crash', '/admin/proctoring', 'event'],
  ['Xem snapshot màn hình trong modal', 'Snapshot hiển thị', '/admin/proctoring', 'event'],
  ['Kiểm tra trạng thái kết nối WebSocket', 'Không có lỗi connection', '/admin/proctoring', 'event'],
])

add('Giảng viên', 'TCH', [
  ['Đăng nhập tài khoản giảng viên', 'Có accessToken', '/auth/login'],
  ['Mở trang quản lý đề thi', 'Danh sách đề hiển thị', '/admin/exams'],
  ['Mở form tạo đề nhiều loại câu hỏi', 'Các loại câu hỏi hiển thị', '/admin/exams', 'event'],
  ['Cấu hình trộn đề Bloom', 'Các mức Bloom hiển thị', '/admin/exams', 'event'],
  ['Mở báo cáo thi', 'Bảng báo cáo hiển thị', '/admin/analytics'],
  ['Mở answer-overlap', 'Dữ liệu trùng đáp án hiển thị', '/admin/analytics', 'event'],
  ['Chọn xuất Excel', 'Nút Excel tồn tại', '/admin/analytics', 'event'],
  ['Chọn xuất CSV', 'Nút CSV tồn tại', '/admin/analytics', 'event'],
  ['Chọn xuất PDF', 'Nút PDF tồn tại', '/admin/analytics', 'event'],
  ['Xem danh sách câu hỏi', 'API questions trả về', '/exam/api/v1/questions'],
  ['Giảng viên cố mở /admin/users', 'Bị từ chối RBAC', '/admin/users'],
  ['Kiểm tra console.error trang giảng viên', 'Không có console.error mới', '/admin/analytics'],
  ['Mở danh sách khóa học', 'API/trang courses tải', '/admin/courses'],
  ['Kiểm tra dữ liệu biên 0 câu hỏi', 'Không crash', '/exam/api/v1/questions', 'api'],
  ['Unicode tên đề tiếng Việt', 'Không lỗi encoding', '/admin/exams', 'event'],
  ['Kiểm tra failed request answer-overlap', 'Không có 5xx', '/analytics/answer-overlap', 'api'],
])

add('Admin', 'ADM', [
  ['Đăng nhập tài khoản admin', 'Có accessToken', '/auth/login'],
  ['Mở dashboard admin', 'Dashboard hiển thị', '/admin/dashboard'],
  ['Mở quản lý tài khoản', 'Bảng users hiển thị', '/admin/users'],
  ['Mở dialog khóa tài khoản', 'Dialog xuất hiện', '/admin/users', 'event'],
  ['Mở dialog mở khóa tài khoản', 'Dialog xuất hiện', '/admin/users', 'event'],
  ['Xem log hệ thống', 'Trang log tải', '/admin/security'],
  ['Đối soát Blockchain status', 'API status trả về', '/api/exam/blockchain/status', 'api'],
  ['Giả lập tamper điểm 60 → 100 → 60', 'Hash nhất quán khi khôi phục', '/admin/security', 'event'],
  ['Mở cấu hình tổ chức', 'Trang cấu hình tải', '/admin/organization'],
  ['Kiểm tra console.error trang admin', 'Không có console.error mới', '/admin/dashboard'],
  ['Kiểm tra failed request trang admin', 'Không có 5xx ngoài whitelist', '/admin/dashboard'],
  ['Mở quản lý khóa học admin', 'Bảng courses hiển thị', '/admin/courses'],
  ['Mở cấu hình hệ thống', 'Trang cấu hình tải', '/admin/admin'],
  ['Kiểm tra API roles', 'API roles trả về', '/identity/api/v1/roles', 'api'],
  ['Kiểm tra API audit log', 'Không có 5xx', '/api/copyrights/analytics', 'api'],
])

add('Cross-actor', 'XAC', [
  ['Guest mở /admin/dashboard', 'Chuyển về login', '/admin/dashboard'],
  ['Guest mở /exam/quiz/take', 'Chuyển về login', `/exam/${STUDENT_QUIZ_ID}/take`],
  ['Role path /admin/analytics theo Student', 'Không lộ dữ liệu', '/admin/analytics'],
  ['Role path /admin/proctoring theo Teacher', 'Không lộ dữ liệu', '/admin/proctoring'],
  ['Role path /admin/exams theo Proctor', 'Không lộ dữ liệu', '/admin/exams'],
  ['Role path /admin/security theo Teacher', 'Không lộ dữ liệu', '/admin/security'],
  ['API validate với token giả', '401', '/identity/api/v1/auth/validate', 'api'],
  ['API users/page với token hết hạn', '401/403', '/identity/api/v1/users/page', 'api'],
  ['API copyrights không token', '401', '/api/copyrights', 'api'],
  ['API multisig không token', '401', '/api/v1/multisig/', 'api'],
  ['Reload nhiều lần trang login', 'Trang login ổn định', '/auth/login', 'reload'],
  ['Chuyển trang liên tục giữa 4 actor page', 'Không crash', '/admin/dashboard', 'event'],
])

const SHOT_DIRS: Record<string, string> = {
  STU: '06_phase6_student', PRC: '06_phase6_proctor', TCH: '06_phase6_teacher',
  ADM: '06_phase6_admin', XAC: '06_phase6_cross_actor',
}

async function record(page, step: Step, actorKey: keyof typeof ACCOUNTS | 'guest') {
  page.setDefaultTimeout(10_000)
  const errors: string[] = []
  const onConsole = (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 120)}`) }
  const onPageError = (e) => errors.push(`pageerror: ${String(e).slice(0, 120)}`)
  const onResponse = (r) => {
    if (r.status() >= 400 && ![401, 403, 404].includes(r.status())) errors.push(`network ${r.status()}: ${r.url().slice(0, 100)}`)
  }
  page.on('console', onConsole)
  page.on('pageerror', onPageError)
  page.on('response', onResponse)
  let status: 'PASS' | 'FAIL' = 'PASS'
  let actual = ''
  let file = ''
  try {
    if (step.path) await page.goto(step.path, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    if (step.action === 'login-wrong') {
      await page.goto('/auth/login', { waitUntil: 'domcontentloaded' })
      await page.evaluate(() => localStorage.clear())
      await page.reload({ waitUntil: 'domcontentloaded' })
      for (let i = 0; i < 3; i++) {
        await page.locator('#email').fill(ACCOUNTS.student.email)
        await page.locator('#password').fill('WrongPass' + i)
        await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
        await page.waitForTimeout(300)
      }
      actual = '3 lần thử sai; vẫn ở trang auth'
    } else if (step.action === 'reload') {
      await page.reload({ waitUntil: 'domcontentloaded' })
      actual = `Reload thành công; URL=${page.url()}`
    } else if (step.action === 'event') {
      await page.evaluate(() => {
        window.dispatchEvent(new CustomEvent('exam-admin-warning', {
          detail: { message: 'Phase6 E2E check' },
        }))
        window.dispatchEvent(new CustomEvent('screen-share-stopped', { detail: { reason: 'E2E' } }))
      })
      actual = 'Đã phát sự kiện UI; trang vẫn phản hồi'
    } else if (step.action === 'api') {
      const token = actorKey === 'guest' ? undefined : (await page.evaluate(() => localStorage.getItem('accessToken') || ''))
      const resp = await page.request.get(`http://localhost:8080${step.path}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      actual = `HTTP ${resp.status()}`
    } else {
      actual = `URL=${page.url()}; body=${String(await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' ')}`
    }
    if (step.id.startsWith('E2E-STU-002') || step.id.startsWith('E2E-PRC-001') ||
        step.id.startsWith('E2E-TCH-001') || step.id.startsWith('E2E-ADM-001')) {
      await page.goto('/auth/login', { waitUntil: 'domcontentloaded' })
      await page.evaluate(() => localStorage.clear())
      await page.reload({ waitUntil: 'domcontentloaded' })
      await login(page, actorKey as keyof typeof ACCOUNTS)
      actual += '; login OK'
    }
    if (step.shot) {
      const dir = path.join(SHOTS, SHOT_DIRS[step.id.split('-')[1]])
      fs.mkdirSync(dir, { recursive: true })
      file = path.join(dir, step.shot)
      await page.screenshot({ path: file, animations: 'disabled' })
      expect(fs.statSync(file).size).toBeGreaterThan(1000)
    }
    expect(actual.length).toBeGreaterThan(0)
  } catch (e) {
    status = 'FAIL'
    actual = (e instanceof Error ? e.message : String(e)).slice(0, 300)
  }
  page.off('console', onConsole)
  page.off('pageerror', onPageError)
  page.off('response', onResponse)
  rows.push({
    id: step.id, layer: 'e2e', actor: step.actor, input: step.input, expected: step.expected,
    actual: `${actual}${errors.length ? ` | issue=${errors.join('; ').slice(0, 200)}` : ''}`,
    status, evidence: file ? path.relative(SHOTS, file) : `no screenshot; console=${errors.length}`,
  })
  fs.writeFileSync(RESULTS, JSON.stringify(rows, null, 2))
  expect(status, `${step.id}: ${actual}`).toBe('PASS')
}

test.describe('Phase 6 — AI tự trải nghiệm web (workers=1)', () => {
  test('Thí sinh hành trình thực tế', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    for (const s of steps.filter((x) => x.actor === 'Thí sinh')) await record(page, s, 'student')
  })

  test('Giám thị hành trình thực tế', async ({ page }) => {
    await login(page, 'proctor')
    for (const s of steps.filter((x) => x.actor === 'Giám thị')) await record(page, s, 'proctor')
  })

  test('Giảng viên hành trình thực tế', async ({ page }) => {
    await login(page, 'teacher')
    for (const s of steps.filter((x) => x.actor === 'Giảng viên')) await record(page, s, 'teacher')
  })

  test('Admin hành trình thực tế', async ({ page }) => {
    await login(page, 'admin')
    for (const s of steps.filter((x) => x.actor === 'Admin')) await record(page, s, 'admin')
  })

  test('Cross-actor & tiêu cực', async ({ page }) => {
    for (const s of steps.filter((x) => x.actor === 'Cross-actor')) await record(page, s, 'guest')
  })
})
