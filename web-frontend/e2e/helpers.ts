import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
import { expect, Page, test } from '@playwright/test'

export const SHOTS = path.resolve(HERE, '../../Code-spark/docs/report_pack/07_Screenshots')
export const EXAM_ID = '59c3703a-abe2-46f2-8725-c7f5622da783'
export const STUDENT_QUIZ_ID = 'f7e08502-7be2-4d48-b8dd-348b8ecf685d'

export const ACCOUNTS = {
  admin: { email: 'admin@codespark.com', password: 'Admin123!' },
  teacher: { email: 'teacher@codespark.com', password: 'Teacher123!' },
  proctor: { email: 'proctor@codespark.com', password: 'Proctor123!' },
  student: { email: 'user@codespark.com', password: 'User123!' },
}

export async function shot(page: Page, category: string, name: string) {
  const dir = path.join(SHOTS, category)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, name)
  await page.screenshot({ path: file, animations: 'disabled' })
  const size = fs.statSync(file).size
  expect(size, `screenshot ${name} must not be empty`).toBeGreaterThan(1000)
  return file
}

export async function login(page: Page, role: keyof typeof ACCOUNTS) {
  const account = ACCOUNTS[role]
  await page.goto('/auth/login')
  await page.locator('#email').fill(account.email)
  await page.locator('#password').fill(account.password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.waitForFunction(() => !!localStorage.getItem('accessToken'), null, { timeout: 20_000 })
  await page.waitForURL((url) => !url.pathname.startsWith('/auth/'), { timeout: 20_000 })
  return page.evaluate(() => localStorage.getItem('accessToken') as string)
}

export async function mockMonitorShare(page: Page) {
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices
    const originalGetUserMedia = devices.getUserMedia.bind(devices)
    Object.defineProperty(devices, 'getUserMedia', {
      configurable: true,
      value: async (constraints: MediaStreamConstraints) => {
        const stream = await originalGetUserMedia({
          video: { width: 640, height: 360 },
          audio: false,
        } as MediaStreamConstraints)
        for (const track of stream.getVideoTracks()) {
          const original = track.getSettings.bind(track)
          track.getSettings = () => ({ ...original(), displaySurface: 'monitor' }) as MediaTrackSettings
        }
        return stream
      },
    })
    Object.defineProperty(devices, 'getDisplayMedia', {
      configurable: true,
      value: (constraints: MediaStreamConstraints) =>
        (navigator.mediaDevices as MediaDevices & { getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream> })
          .getUserMedia(constraints),
    })
  })
}

type CaseResult = {
  id: string
  actor: string
  input: string
  expected: string
  actual: string
  status: 'PASS' | 'FAIL'
  screenshot: string
}

const CASES_FILE = path.resolve(HERE, '../playwright-black-box-cases.json')

export async function recordCase(
  id: string,
  actor: string,
  input: string,
  expected: string,
  fn: () => Promise<string>,
) {
  let actual: string
  let status: 'PASS' | 'FAIL' = 'PASS'
  let screenshot = ''
  try {
    screenshot = await fn()
    actual = `Đã thực thi, ảnh lưu tại ${path.relative(SHOTS, screenshot)}`
    test.info().attach(`${id}-screenshot`, { path: screenshot, contentType: 'image/png' })
  } catch (error) {
    status = 'FAIL'
    actual = error instanceof Error ? error.message.slice(0, 300) : String(error)
  }
  const all: CaseResult[] = fs.existsSync(CASES_FILE)
    ? JSON.parse(fs.readFileSync(CASES_FILE, 'utf-8'))
    : []
  all.push({ id, actor, input, expected, actual, status, screenshot })
  fs.writeFileSync(CASES_FILE, JSON.stringify(all, null, 2))
  if (status === 'FAIL') throw new Error(`${id}: ${actual}`)
}

export function blackBoxResults(): CaseResult[] {
  return fs.existsSync(CASES_FILE) ? JSON.parse(fs.readFileSync(CASES_FILE, 'utf-8')) : []
}
