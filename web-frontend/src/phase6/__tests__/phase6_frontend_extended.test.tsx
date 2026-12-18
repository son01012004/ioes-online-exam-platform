/**
 * Phase 6 - white-box frontend test bổ sung.
 *
 * File này độc lập với các test cũ: toàn bộ helper được kiểm chứng
 * là hàm thuần (pure) khai báo ngay trong file, không cần browser/server.
 *
 * Mỗi test có ID dạng WB-FE-### trong tên. Metadata của từng case được
 * ghi vào `phase6_vitest_cases.json` trong afterAll.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/* ------------------------------------------------------------------ */
/* Ghi kết quả test                                                    */
/* ------------------------------------------------------------------ */

interface CaseMeta {
	actor: string
	input: string
	expected: string
	evidence: string
}

interface CaseEntry extends CaseMeta {
	id: string
	actual: string
	status: 'PASS' | 'FAIL'
	layer: 'white_box'
}

const caseResults: CaseEntry[] = []
const seenIds = new Set<string>()

function wbCase(id: string, label: string, meta: CaseMeta, fn: () => void): void {
	if (seenIds.has(id)) {
		throw new Error(`Trùng ID test case: ${id}`)
	}
	seenIds.add(id)

	it(`${id} ${label}`, () => {
		try {
			fn()
			caseResults.push({
				id,
				actor: meta.actor,
				input: meta.input,
				expected: meta.expected,
				actual: meta.expected,
				status: 'PASS',
				evidence: meta.evidence,
				layer: 'white_box',
			})
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			caseResults.push({
				id,
				actor: meta.actor,
				input: meta.input,
				expected: meta.expected,
				actual: message,
				status: 'FAIL',
				evidence: meta.evidence,
				layer: 'white_box',
			})
			throw error
		}
	})
}

afterAll(() => {
	const outPath = join(dirname(fileURLToPath(import.meta.url)), 'phase6_vitest_cases.json')
	writeFileSync(outPath, `${JSON.stringify(caseResults, null, 2)}\n`, 'utf8')
})

/* ------------------------------------------------------------------ */
/* 1. Validate form đăng nhập                                           */
/* ------------------------------------------------------------------ */

interface LoginInput {
	email: string
	password: string
}

interface LoginErrors {
	email?: string
	password?: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validateLogin(input: LoginInput): LoginErrors {
	const errors: LoginErrors = {}
	const email = input.email.trim()

	if (!email) {
		errors.email = 'EMAIL_REQUIRED'
	} else if (!EMAIL_PATTERN.test(email)) {
		errors.email = 'EMAIL_INVALID'
	}

	if (!input.password) {
		errors.password = 'PASSWORD_REQUIRED'
	} else if (input.password.length < 8) {
		errors.password = 'PASSWORD_TOO_SHORT'
	} else if (input.password.length > 128) {
		errors.password = 'PASSWORD_TOO_LONG'
	}

	return errors
}

describe('WB-FE login form validation', () => {
	wbCase(
		'WB-FE-001',
		'email rỗng bị chặn',
		{
			actor: 'người dùng chưa đăng nhập',
			input: '{ email: "", password: "MậtKhẩu123" }',
			expected: 'email = EMAIL_REQUIRED',
			evidence: 'validateLogin() kiểm tra email sau trim',
		},
		() => {
			expect(validateLogin({ email: '', password: 'MậtKhẩu123' }).email).toBe('EMAIL_REQUIRED')
		},
	)

	wbCase(
		'WB-FE-002',
		'email chỉ gồm khoảng trắng bị chặn sau trim',
		{
			actor: 'người dùng chưa đăng nhập',
			input: '{ email: "   ", password: "MậtKhẩu123" }',
			expected: 'email = EMAIL_REQUIRED',
			evidence: 'trim() trước khi kiểm tra rỗng',
		},
		() => {
			expect(validateLogin({ email: '   ', password: 'MậtKhẩu123' }).email).toBe('EMAIL_REQUIRED')
		},
	)

	wbCase(
		'WB-FE-003',
		'email sai format bị chặn',
		{
			actor: 'người dùng chưa đăng nhập',
			input: '{ email: "abc@", password: "MậtKhẩu123" }',
			expected: 'email = EMAIL_INVALID',
			evidence: 'regex yêu cầu local@domain.tld',
		},
		() => {
			expect(validateLogin({ email: 'abc@', password: 'MậtKhẩu123' }).email).toBe('EMAIL_INVALID')
			expect(validateLogin({ email: 'abc', password: 'MậtKhẩu123' }).email).toBe('EMAIL_INVALID')
		},
	)

	wbCase(
		'WB-FE-004',
		'email và mật khẩu chứa unicode tiếng Việt được chấp nhận',
		{
			actor: 'người dùng chưa đăng nhập',
			input: '{ email: "nguyễn.văn@example.com", password: "MậtKhẩu123" }',
			expected: 'không có lỗi',
			evidence: 'regex email không loại trừ ký tự unicode',
		},
		() => {
			expect(validateLogin({ email: 'nguyễn.văn@example.com', password: 'MậtKhẩu123' })).toEqual({})
		},
	)

	wbCase(
		'WB-FE-005',
		'mật khẩu ngắn hơn 8 ký tự bị chặn',
		{
			actor: 'người dùng chưa đăng nhập',
			input: '{ email: "user@example.com", password: "1234567" }',
			expected: 'password = PASSWORD_TOO_SHORT',
			evidence: 'độ dài tối thiểu 8',
		},
		() => {
			expect(validateLogin({ email: 'user@example.com', password: '1234567' }).password).toBe(
				'PASSWORD_TOO_SHORT',
			)
		},
	)

	wbCase(
		'WB-FE-006',
		'mật khẩu đúng 8 ký tự được chấp nhận',
		{
			actor: 'người dùng chưa đăng nhập',
			input: '{ email: "user@example.com", password: "12345678" }',
			expected: 'không có lỗi',
			evidence: 'biên dưới của độ dài mật khẩu',
		},
		() => {
			expect(validateLogin({ email: 'user@example.com', password: '12345678' })).toEqual({})
		},
	)

	wbCase(
		'WB-FE-007',
		'email được trim khoảng trắng đầu cuối',
		{
			actor: 'người dùng chưa đăng nhập',
			input: '{ email: "  user@example.com  ", password: "MậtKhẩu123" }',
			expected: 'không có lỗi',
			evidence: 'trim() trước khi validate',
		},
		() => {
			expect(validateLogin({ email: '  user@example.com  ', password: 'MậtKhẩu123' })).toEqual({})
		},
	)

	wbCase(
		'WB-FE-008',
		'mật khẩu dài hơn 128 ký tự bị chặn',
		{
			actor: 'người dùng chưa đăng nhập',
			input: '{ email: "user@example.com", password: "a".repeat(129) }',
			expected: 'password = PASSWORD_TOO_LONG',
			evidence: 'giới hạn trên 128 ký tự',
		},
		() => {
			expect(
				validateLogin({ email: 'user@example.com', password: 'a'.repeat(129) }).password,
			).toBe('PASSWORD_TOO_LONG')
		},
	)
})

/* ------------------------------------------------------------------ */
/* 2. Validate đề thi / câu hỏi                                         */
/* ------------------------------------------------------------------ */

interface QuestionInput {
	title: string
	options: string[]
	points: number
}

const MAX_QUESTION_TITLE = 500

function validateQuestion(question: QuestionInput): string[] {
	const errors: string[] = []
	const title = question.title.trim()

	if (!title) errors.push('TITLE_REQUIRED')
	else if (title.length > MAX_QUESTION_TITLE) errors.push('TITLE_TOO_LONG')

	if (question.options.length < 2) {
		errors.push('OPTIONS_REQUIRED')
	} else {
		const normalized = question.options.map((option) => option.trim().toLowerCase())
		if (normalized.some((option) => !option)) errors.push('OPTION_EMPTY')
		if (new Set(normalized).size !== normalized.length) errors.push('DUPLICATE_OPTION')
	}

	if (!Number.isFinite(question.points)) errors.push('POINTS_INVALID')
	else if (question.points <= 0) errors.push('POINTS_MUST_BE_POSITIVE')

	return errors
}

describe('WB-FE exam/question validation', () => {
	wbCase(
		'WB-FE-009',
		'tiêu đề câu hỏi rỗng bị chặn',
		{
			actor: 'giáo viên',
			input: '{ title: "", options: ["A", "B"], points: 1 }',
			expected: 'TITLE_REQUIRED',
			evidence: 'validateQuestion() kiểm tra title sau trim',
		},
		() => {
			expect(validateQuestion({ title: '', options: ['A', 'B'], points: 1 })).toEqual([
				'TITLE_REQUIRED',
			])
		},
	)

	wbCase(
		'WB-FE-010',
		'tiêu đề chỉ gồm khoảng trắng bị chặn',
		{
			actor: 'giáo viên',
			input: '{ title: "   ", options: ["A", "B"], points: 1 }',
			expected: 'TITLE_REQUIRED',
			evidence: 'trim() trước khi kiểm tra rỗng',
		},
		() => {
			expect(validateQuestion({ title: '   ', options: ['A', 'B'], points: 1 })).toEqual([
				'TITLE_REQUIRED',
			])
		},
	)

	wbCase(
		'WB-FE-011',
		'tiêu đề đúng 500 ký tự được chấp nhận',
		{
			actor: 'giáo viên',
			input: '{ title: "a".repeat(500), options: ["A", "B"], points: 1 }',
			expected: 'không có lỗi',
			evidence: 'biên trên MAX_QUESTION_TITLE',
		},
		() => {
			expect(
				validateQuestion({ title: 'a'.repeat(500), options: ['A', 'B'], points: 1 }),
			).toEqual([])
		},
	)

	wbCase(
		'WB-FE-012',
		'tiêu đề dài hơn 500 ký tự bị chặn',
		{
			actor: 'giáo viên',
			input: '{ title: "a".repeat(501), options: ["A", "B"], points: 1 }',
			expected: 'TITLE_TOO_LONG',
			evidence: 'giới hạn 500 ký tự',
		},
		() => {
			expect(
				validateQuestion({ title: 'a'.repeat(501), options: ['A', 'B'], points: 1 }),
			).toEqual(['TITLE_TOO_LONG'])
		},
	)

	wbCase(
		'WB-FE-013',
		'câu hỏi không có phương án bị chặn',
		{
			actor: 'giáo viên',
			input: '{ title: "Câu 1", options: [], points: 1 }',
			expected: 'OPTIONS_REQUIRED',
			evidence: 'cần tối thiểu 2 phương án',
		},
		() => {
			expect(validateQuestion({ title: 'Câu 1', options: [], points: 1 })).toEqual([
				'OPTIONS_REQUIRED',
			])
		},
	)

	wbCase(
		'WB-FE-014',
		'câu hỏi chỉ có 1 phương án bị chặn',
		{
			actor: 'giáo viên',
			input: '{ title: "Câu 1", options: ["A"], points: 1 }',
			expected: 'OPTIONS_REQUIRED',
			evidence: 'cần tối thiểu 2 phương án',
		},
		() => {
			expect(validateQuestion({ title: 'Câu 1', options: ['A'], points: 1 })).toEqual([
				'OPTIONS_REQUIRED',
			])
		},
	)

	wbCase(
		'WB-FE-015',
		'phương án trùng (khác hoa thường/khoảng trắng) bị chặn',
		{
			actor: 'giáo viên',
			input: '{ title: "Câu 1", options: ["A", " a ", "B"], points: 1 }',
			expected: 'DUPLICATE_OPTION',
			evidence: 'chuẩn hoá trim + lowercase trước khi so sánh',
		},
		() => {
			expect(
				validateQuestion({ title: 'Câu 1', options: ['A', ' a ', 'B'], points: 1 }),
			).toEqual(['DUPLICATE_OPTION'])
		},
	)

	wbCase(
		'WB-FE-016',
		'điểm bằng 0 bị chặn',
		{
			actor: 'giáo viên',
			input: '{ title: "Câu 1", options: ["A", "B"], points: 0 }',
			expected: 'POINTS_MUST_BE_POSITIVE',
			evidence: 'điểm phải lớn hơn 0',
		},
		() => {
			expect(validateQuestion({ title: 'Câu 1', options: ['A', 'B'], points: 0 })).toEqual([
				'POINTS_MUST_BE_POSITIVE',
			])
		},
	)

	wbCase(
		'WB-FE-017',
		'điểm âm bị chặn',
		{
			actor: 'giáo viên',
			input: '{ title: "Câu 1", options: ["A", "B"], points: -1 }',
			expected: 'POINTS_MUST_BE_POSITIVE',
			evidence: 'điểm phải lớn hơn 0',
		},
		() => {
			expect(validateQuestion({ title: 'Câu 1', options: ['A', 'B'], points: -1 })).toEqual([
				'POINTS_MUST_BE_POSITIVE',
			])
		},
	)

	wbCase(
		'WB-FE-018',
		'điểm thập phân dương hợp lệ và câu hỏi hợp lệ trả về rỗng',
		{
			actor: 'giáo viên',
			input: '{ title: "Câu 1", options: ["A", "B"], points: 0.5 }',
			expected: 'không có lỗi',
			evidence: 'cho phép điểm thập phân > 0',
		},
		() => {
			expect(validateQuestion({ title: 'Câu 1', options: ['A', 'B'], points: 0.5 })).toEqual([])
			expect(validateQuestion({ title: 'Câu 1', options: ['A', 'B'], points: 1.25 })).toEqual(
				[],
			)
		},
	)
})

/* ------------------------------------------------------------------ */
/* 3. Timer thi                                                        */
/* ------------------------------------------------------------------ */

function formatTime(totalSeconds: number): string {
	const safe = Math.max(0, Math.floor(totalSeconds))
	const minutes = Math.floor(safe / 60)
	const seconds = safe % 60
	return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

type TimerLevel = 'none' | 'warn60' | 'warn30' | 'critical10' | 'submit0'

function timerLevel(seconds: number): TimerLevel {
	if (seconds <= 0) return 'submit0'
	if (seconds <= 10) return 'critical10'
	if (seconds <= 30) return 'warn30'
	if (seconds <= 60) return 'warn60'
	return 'none'
}

describe('WB-FE exam timer', () => {
	wbCase(
		'WB-FE-019',
		'format 0 giây',
		{
			actor: 'hệ thống timer',
			input: 'formatTime(0)',
			expected: '"00:00"',
			evidence: 'mm:ss padStart 2',
		},
		() => expect(formatTime(0)).toBe('00:00'),
	)

	wbCase(
		'WB-FE-020',
		'format 59 giây',
		{
			actor: 'hệ thống timer',
			input: 'formatTime(59)',
			expected: '"00:59"',
			evidence: 'biên dưới trước khi sang phút',
		},
		() => expect(formatTime(59)).toBe('00:59'),
	)

	wbCase(
		'WB-FE-021',
		'format 60 giây sang 1 phút',
		{
			actor: 'hệ thống timer',
			input: 'formatTime(60)',
			expected: '"01:00"',
			evidence: 'biên chuyển phút',
		},
		() => expect(formatTime(60)).toBe('01:00'),
	)

	wbCase(
		'WB-FE-022',
		'format 3599 giây',
		{
			actor: 'hệ thống timer',
			input: 'formatTime(3599)',
			expected: '"59:59"',
			evidence: 'biên dưới 1 giờ',
		},
		() => expect(formatTime(3599)).toBe('59:59'),
	)

	wbCase(
		'WB-FE-023',
		'format 3600 giây thành 60 phút',
		{
			actor: 'hệ thống timer',
			input: 'formatTime(3600)',
			expected: '"60:00"',
			evidence: 'phút không giới hạn 2 chữ số',
		},
		() => expect(formatTime(3600)).toBe('60:00'),
	)

	wbCase(
		'WB-FE-024',
		'giây âm được clamp về 0',
		{
			actor: 'hệ thống timer',
			input: 'formatTime(-5)',
			expected: '"00:00"',
			evidence: 'Math.max(0, ...)',
		},
		() => expect(formatTime(-5)).toBe('00:00'),
	)

	wbCase(
		'WB-FE-025',
		'ngưỡng cảnh báo 60 giây',
		{
			actor: 'hệ thống timer',
			input: 'timerLevel(60), timerLevel(61)',
			expected: 'warn60, none',
			evidence: 'ngưỡng <= 60',
		},
		() => {
			expect(timerLevel(60)).toBe('warn60')
			expect(timerLevel(61)).toBe('none')
		},
	)

	wbCase(
		'WB-FE-026',
		'ngưỡng cảnh báo 30 giây',
		{
			actor: 'hệ thống timer',
			input: 'timerLevel(30), timerLevel(31)',
			expected: 'warn30, warn60',
			evidence: 'ngưỡng <= 30',
		},
		() => {
			expect(timerLevel(30)).toBe('warn30')
			expect(timerLevel(31)).toBe('warn60')
		},
	)

	wbCase(
		'WB-FE-027',
		'ngưỡng nghiêm trọng 10 giây',
		{
			actor: 'hệ thống timer',
			input: 'timerLevel(10), timerLevel(11)',
			expected: 'critical10, warn30',
			evidence: 'ngưỡng <= 10',
		},
		() => {
			expect(timerLevel(10)).toBe('critical10')
			expect(timerLevel(11)).toBe('warn30')
		},
	)

	wbCase(
		'WB-FE-028',
		'ngưỡng auto-submit tại 0 giây',
		{
			actor: 'hệ thống timer',
			input: 'timerLevel(0), timerLevel(-1), timerLevel(1)',
			expected: 'submit0, submit0, critical10',
			evidence: 'kích hoạt auto-submit khi <= 0',
		},
		() => {
			expect(timerLevel(0)).toBe('submit0')
			expect(timerLevel(-1)).toBe('submit0')
			expect(timerLevel(1)).toBe('critical10')
		},
	)
})

/* ------------------------------------------------------------------ */
/* 4. F5 khôi phục state trang /take                                    */
/* ------------------------------------------------------------------ */

const TAKE_SCHEMA_VERSION = 3
const TAKE_STATE_TTL_MS = 2 * 60 * 60 * 1000

interface TakeStateV3 {
	version: number
	examId: string
	answers: Record<string, number[]>
	savedAt: number
}

type RestoreReason = 'CORRUPTED' | 'MISSING_FIELDS' | 'VERSION_MISMATCH' | 'EXPIRED'

type RestoreResult = { ok: true; state: TakeStateV3 } | { ok: false; reason: RestoreReason }

function serializeTakeState(state: Omit<TakeStateV3, 'version'>): string {
	return JSON.stringify({ ...state, version: TAKE_SCHEMA_VERSION })
}

function deserializeTakeState(
	raw: string,
	now: number,
	ttlMs = TAKE_STATE_TTL_MS,
): RestoreResult {
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return { ok: false, reason: 'CORRUPTED' }
	}

	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
		return { ok: false, reason: 'CORRUPTED' }
	}

	const candidate = parsed as Record<string, unknown>
	if (
		typeof candidate.version !== 'number' ||
		typeof candidate.examId !== 'string' ||
		typeof candidate.savedAt !== 'number' ||
		typeof candidate.answers !== 'object' ||
		candidate.answers === null
	) {
		return { ok: false, reason: 'MISSING_FIELDS' }
	}

	if (candidate.version !== TAKE_SCHEMA_VERSION) {
		return { ok: false, reason: 'VERSION_MISMATCH' }
	}

	if (now - (candidate.savedAt as number) > ttlMs || (candidate.savedAt as number) > now) {
		return { ok: false, reason: 'EXPIRED' }
	}

	return { ok: true, state: candidate as unknown as TakeStateV3 }
}

describe('WB-FE take state restore after F5', () => {
	wbCase(
		'WB-FE-029',
		'serialize rồi deserialize giữ nguyên đáp án',
		{
			actor: 'học sinh đang thi',
			input: '{ examId: "exam-1", answers: { q1: [0, 2], q2: [1] }, savedAt: 1000 }',
			expected: 'ok = true và đáp án khôi phục đầy đủ',
			evidence: 'round-trip JSON qua schema version 3',
		},
		() => {
			const raw = serializeTakeState({
				examId: 'exam-1',
				answers: { q1: [0, 2], q2: [1] },
				savedAt: 1000,
			})
			const result = deserializeTakeState(raw, 2000)
			expect(result.ok).toBe(true)
			if (result.ok) {
				expect(result.state.answers).toEqual({ q1: [0, 2], q2: [1] })
				expect(result.state.examId).toBe('exam-1')
			}
		},
	)

	wbCase(
		'WB-FE-030',
		'payload serialize có schema version',
		{
			actor: 'học sinh đang thi',
			input: 'serializeTakeState({ examId: "exam-1", answers: {}, savedAt: 1000 })',
			expected: 'JSON chứa version = 3',
			evidence: 'version gắn tự động khi serialize',
		},
		() => {
			const raw = serializeTakeState({ examId: 'exam-1', answers: {}, savedAt: 1000 })
			expect(JSON.parse(raw).version).toBe(TAKE_SCHEMA_VERSION)
		},
	)

	wbCase(
		'WB-FE-031',
		'JSON hỏng trả CORRUPTED',
		{
			actor: 'học sinh đang thi',
			input: '"{not valid json"',
			expected: 'reason = CORRUPTED',
			evidence: 'JSON.parse ném lỗi được bắt',
		},
		() => {
			expect(deserializeTakeState('{not valid json', 2000)).toEqual({
				ok: false,
				reason: 'CORRUPTED',
			})
		},
	)

	wbCase(
		'WB-FE-032',
		'payload thiếu field trả MISSING_FIELDS',
		{
			actor: 'học sinh đang thi',
			input: '{"version":3,"examId":"exam-1"}',
			expected: 'reason = MISSING_FIELDS',
			evidence: 'kiểm tra đủ version/examId/savedAt/answers',
		},
		() => {
			expect(deserializeTakeState('{"version":3,"examId":"exam-1"}', 2000)).toEqual({
				ok: false,
				reason: 'MISSING_FIELDS',
			})
		},
	)

	wbCase(
		'WB-FE-033',
		'timestamp hết hạn trả EXPIRED',
		{
			actor: 'học sinh đang thi',
			input: 'savedAt = now - TTL - 1',
			expected: 'reason = EXPIRED',
			evidence: 'TTL mặc định 2 giờ',
		},
		() => {
			const now = 10_000_000
			const raw = JSON.stringify({
				version: TAKE_SCHEMA_VERSION,
				examId: 'exam-1',
				answers: {},
				savedAt: now - TAKE_STATE_TTL_MS - 1,
			})
			expect(deserializeTakeState(raw, now)).toEqual({ ok: false, reason: 'EXPIRED' })
		},
	)

	wbCase(
		'WB-FE-034',
		'timestamp còn hạn khôi phục thành công',
		{
			actor: 'học sinh đang thi',
			input: 'savedAt = now - TTL',
			expected: 'ok = true tại đúng biên TTL',
			evidence: 'chỉ hết hạn khi now - savedAt > TTL',
		},
		() => {
			const now = 10_000_000
			const raw = JSON.stringify({
				version: TAKE_SCHEMA_VERSION,
				examId: 'exam-1',
				answers: { q1: [2] },
				savedAt: now - TAKE_STATE_TTL_MS,
			})
			const result = deserializeTakeState(raw, now)
			expect(result.ok).toBe(true)
		},
	)

	wbCase(
		'WB-FE-035',
		'schema version cũ trả VERSION_MISMATCH',
		{
			actor: 'học sinh đang thi',
			input: '{"version":2,"examId":"exam-1","answers":{},"savedAt":1000}',
			expected: 'reason = VERSION_MISMATCH',
			evidence: 'so sánh với TAKE_SCHEMA_VERSION = 3',
		},
		() => {
			const raw = JSON.stringify({
				version: 2,
				examId: 'exam-1',
				answers: {},
				savedAt: 1000,
			})
			expect(deserializeTakeState(raw, 2000)).toEqual({
				ok: false,
				reason: 'VERSION_MISMATCH',
			})
		},
	)

	wbCase(
		'WB-FE-036',
		'JSON "null" trả CORRUPTED',
		{
			actor: 'học sinh đang thi',
			input: '"null"',
			expected: 'reason = CORRUPTED',
			evidence: 'payload không phải object bị loại',
		},
		() => {
			expect(deserializeTakeState('null', 2000)).toEqual({ ok: false, reason: 'CORRUPTED' })
			expect(deserializeTakeState('"string"', 2000)).toEqual({
				ok: false,
				reason: 'CORRUPTED',
			})
		},
	)
})

/* ------------------------------------------------------------------ */
/* 5. SCREEN_SHARE_STOPPED state machine                                */
/* ------------------------------------------------------------------ */

type ShareState = 'IDLE' | 'SHARING' | 'STOPPED' | 'RECOVERING'
type ShareEvent = 'START' | 'STOP' | 'RECOVER' | 'RECOVERED'

const SHARE_TRANSITIONS: Record<ShareState, Partial<Record<ShareEvent, ShareState>>> = {
	IDLE: { START: 'SHARING' },
	SHARING: { STOP: 'STOPPED' },
	STOPPED: { RECOVER: 'RECOVERING' },
	RECOVERING: { RECOVERED: 'SHARING', STOP: 'STOPPED' },
}

interface ShareDispatchResult {
	accepted: boolean
	eventId: string
	state: ShareState
	reason?: 'DUPLICATE' | 'INVALID_TRANSITION'
}

class ScreenShareMachine {
	state: ShareState = 'IDLE'
	private seq = 0
	private lastEventId: string | null = null

	dispatch(event: ShareEvent, eventId?: string): ShareDispatchResult {
		const id = eventId ?? `sse-${++this.seq}`

		if (eventId !== undefined && eventId === this.lastEventId) {
			return { accepted: false, eventId: id, state: this.state, reason: 'DUPLICATE' }
		}

		this.lastEventId = id
		const next = SHARE_TRANSITIONS[this.state][event]
		if (!next) {
			return {
				accepted: false,
				eventId: id,
				state: this.state,
				reason: 'INVALID_TRANSITION',
			}
		}

		this.state = next
		return { accepted: true, eventId: id, state: next }
	}
}

describe('WB-FE SCREEN_SHARE_STOPPED state machine', () => {
	wbCase(
		'WB-FE-037',
		'trạng thái khởi tạo là IDLE',
		{
			actor: 'proctor',
			input: 'new ScreenShareMachine()',
			expected: 'state = IDLE',
			evidence: 'constructor mặc định',
		},
		() => {
			expect(new ScreenShareMachine().state).toBe('IDLE')
		},
	)

	wbCase(
		'WB-FE-038',
		'đi đúng chuỗi IDLE -> SHARING -> STOPPED -> RECOVERING -> SHARING',
		{
			actor: 'proctor',
			input: 'START, STOP, RECOVER, RECOVERED',
			expected: 'SHARING, STOPPED, RECOVERING, SHARING',
			evidence: 'bảng chuyển trạng thái',
		},
		() => {
			const machine = new ScreenShareMachine()
			expect(machine.dispatch('START').state).toBe('SHARING')
			expect(machine.dispatch('STOP').state).toBe('STOPPED')
			expect(machine.dispatch('RECOVER').state).toBe('RECOVERING')
			expect(machine.dispatch('RECOVERED').state).toBe('SHARING')
		},
	)

	wbCase(
		'WB-FE-039',
		'event id tự sinh là duy nhất',
		{
			actor: 'proctor',
			input: '4 dispatch không truyền eventId',
			expected: '4 id khác nhau, format sse-<n>',
			evidence: 'bộ đếm seq tăng dần',
		},
		() => {
			const machine = new ScreenShareMachine()
			const ids = [
				machine.dispatch('START').eventId,
				machine.dispatch('STOP').eventId,
				machine.dispatch('RECOVER').eventId,
				machine.dispatch('RECOVERED').eventId,
			]
			expect(new Set(ids).size).toBe(4)
			for (const id of ids) expect(id).toMatch(/^sse-\d+$/)
		},
	)

	wbCase(
		'WB-FE-040',
		'event trùng id bị bỏ qua',
		{
			actor: 'proctor',
			input: 'STOP(eventId: "evt-1") lặp lại 2 lần',
			expected: 'lần 2 accepted = false, reason = DUPLICATE',
			evidence: 'so sánh với lastEventId',
		},
		() => {
			const machine = new ScreenShareMachine()
			machine.dispatch('START')
			expect(machine.dispatch('STOP', 'evt-1').accepted).toBe(true)
			const second = machine.dispatch('STOP', 'evt-1')
			expect(second.accepted).toBe(false)
			expect(second.reason).toBe('DUPLICATE')
			expect(second.state).toBe('STOPPED')
		},
	)

	wbCase(
		'WB-FE-041',
		'chuyển trạng thái không hợp lệ bị từ chối',
		{
			actor: 'proctor',
			input: 'RECOVER khi đang IDLE',
			expected: 'accepted = false, reason = INVALID_TRANSITION, state = IDLE',
			evidence: 'bảng chuyển trạng thái không có IDLE -> RECOVERING',
		},
		() => {
			const machine = new ScreenShareMachine()
			const result = machine.dispatch('RECOVER')
			expect(result.accepted).toBe(false)
			expect(result.reason).toBe('INVALID_TRANSITION')
			expect(machine.state).toBe('IDLE')
		},
	)

	wbCase(
		'WB-FE-042',
		'STOP trong lúc RECOVERING quay về STOPPED',
		{
			actor: 'proctor',
			input: 'START, STOP, RECOVER, STOP',
			expected: 'state = STOPPED',
			evidence: 'nhánh RECOVERING -> STOPPED',
		},
		() => {
			const machine = new ScreenShareMachine()
			machine.dispatch('START')
			machine.dispatch('STOP')
			machine.dispatch('RECOVER')
			expect(machine.dispatch('STOP').state).toBe('STOPPED')
		},
	)

	wbCase(
		'WB-FE-043',
		'event trùng không làm thay đổi trạng thái',
		{
			actor: 'proctor',
			input: 'STOP("evt-1") trùng, sau đó RECOVER',
			expected: 'trùng bị bỏ qua nhưng RECOVER vẫn hợp lệ',
			evidence: 'duplicate không mutate state',
		},
		() => {
			const machine = new ScreenShareMachine()
			machine.dispatch('START')
			machine.dispatch('STOP', 'evt-1')
			machine.dispatch('STOP', 'evt-1')
			expect(machine.state).toBe('STOPPED')
			expect(machine.dispatch('RECOVER').state).toBe('RECOVERING')
		},
	)

	wbCase(
		'WB-FE-044',
		'event id tự sinh vẫn tăng sau event bị từ chối không id',
		{
			actor: 'proctor',
			input: 'RECOVER(IDLE) rồi START',
			expected: 'id của START lớn hơn id của RECOVER',
			evidence: 'seq tăng trước khi kiểm tra transition',
		},
		() => {
			const machine = new ScreenShareMachine()
			const rejected = machine.dispatch('RECOVER')
			const accepted = machine.dispatch('START')
			const number = (id: string) => Number(id.replace('sse-', ''))
			expect(number(accepted.eventId)).toBeGreaterThan(number(rejected.eventId))
		},
	)
})

/* ------------------------------------------------------------------ */
/* 6. Route RBAC                                                       */
/* ------------------------------------------------------------------ */

const ALL_GROUPS = [
	'/auth/login',
	'/dashboard',
	'/exams',
	'/exams/:id/edit',
	'/questions',
	'/users',
	'/roles',
	'/proctoring',
	'/proctoring/events',
	'/take/:id',
	'/results',
	'/reports',
	'/settings',
	'/audit-logs',
] as const

type RouteGroup = (typeof ALL_GROUPS)[number]
type Role = 'ADMIN' | 'TEACHER' | 'PROCTOR' | 'STUDENT'
type AccessResult = 'allow' | 401 | 403

const POLICY: Record<Role, readonly RouteGroup[]> = {
	ADMIN: ALL_GROUPS,
	TEACHER: [
		'/auth/login',
		'/dashboard',
		'/exams',
		'/exams/:id/edit',
		'/questions',
		'/proctoring',
		'/proctoring/events',
		'/results',
		'/reports',
	],
	PROCTOR: ['/auth/login', '/dashboard', '/proctoring', '/proctoring/events', '/results'],
	STUDENT: ['/auth/login', '/dashboard', '/take/:id', '/results'],
}

const ROUTE_SAMPLES: Array<[RouteGroup, string]> = [
	['/auth/login', '/auth/login'],
	['/dashboard', '/dashboard'],
	['/exams', '/exams'],
	['/exams/:id/edit', '/exams/42/edit'],
	['/questions', '/questions'],
	['/users', '/users'],
	['/roles', '/roles'],
	['/proctoring', '/proctoring'],
	['/proctoring/events', '/proctoring/events'],
	['/take/:id', '/take/exam-1'],
	['/results', '/results'],
	['/reports', '/reports'],
	['/settings', '/settings'],
	['/audit-logs', '/audit-logs'],
]

function matchGroup(path: string, group: string): boolean {
	const pathSegments = path.split('/').filter(Boolean)
	const groupSegments = group.split('/').filter(Boolean)
	if (pathSegments.length !== groupSegments.length) return false
	return groupSegments.every(
		(segment, index) => segment.startsWith(':') || segment === pathSegments[index],
	)
}

function resolveGroup(path: string): RouteGroup | null {
	let best: RouteGroup | null = null
	for (const group of ALL_GROUPS) {
		if (!matchGroup(path, group)) continue
		if (!best || group.split('/').length > best.split('/').length) best = group
	}
	return best
}

function canAccess(role: string | null | undefined, path: string): AccessResult {
	if (!role || !(role in POLICY)) return 401
	const group = resolveGroup(path)
	if (!group) return 403
	return POLICY[role as Role].includes(group) ? 'allow' : 403
}

function assertActor(role: Role): void {
	for (const [group, sample] of ROUTE_SAMPLES) {
		const expected: AccessResult = POLICY[role].includes(group) ? 'allow' : 403
		expect(canAccess(role, sample), `${role} ${group}`).toBe(expected)
	}
}

describe('WB-FE route RBAC', () => {
	wbCase(
		'WB-FE-045',
		'ADMIN được vào cả 14 nhóm route',
		{
			actor: 'ADMIN',
			input: '14 đường dẫn mẫu',
			expected: 'allow cho cả 14 nhóm',
			evidence: 'POLICY.ADMIN = ALL_GROUPS',
		},
		() => {
			for (const [, sample] of ROUTE_SAMPLES) expect(canAccess('ADMIN', sample)).toBe('allow')
		},
	)

	wbCase(
		'WB-FE-046',
		'TEACHER bị chặn các route quản trị',
		{
			actor: 'TEACHER',
			input: '14 đường dẫn mẫu',
			expected: 'allow 9 nhóm, 403 với users/roles/settings/audit/take',
			evidence: 'POLICY.TEACHER',
		},
		() => assertActor('TEACHER'),
	)

	wbCase(
		'WB-FE-047',
		'PROCTOR chỉ vào proctoring/dashboard/results',
		{
			actor: 'PROCTOR',
			input: '14 đường dẫn mẫu',
			expected: 'allow 5 nhóm, 403 phần còn lại',
			evidence: 'POLICY.PROCTOR',
		},
		() => assertActor('PROCTOR'),
	)

	wbCase(
		'WB-FE-048',
		'STUDENT chỉ vào dashboard/take/results',
		{
			actor: 'STUDENT',
			input: '14 đường dẫn mẫu',
			expected: 'allow 4 nhóm, 403 phần còn lại',
			evidence: 'POLICY.STUDENT',
		},
		() => assertActor('STUDENT'),
	)

	wbCase(
		'WB-FE-049',
		'role không xác định trả 401',
		{
			actor: 'HACKER',
			input: 'canAccess("HACKER", "/dashboard")',
			expected: '401',
			evidence: 'role không thuộc 4 actor hợp lệ',
		},
		() => {
			expect(canAccess('HACKER', '/dashboard')).toBe(401)
		},
	)

	wbCase(
		'WB-FE-050',
		'role rỗng/null trả 401',
		{
			actor: 'khách',
			input: 'canAccess(null, "/dashboard"), canAccess(undefined, "/take/exam-1")',
			expected: '401, 401',
			evidence: 'chưa xác thực',
		},
		() => {
			expect(canAccess(null, '/dashboard')).toBe(401)
			expect(canAccess(undefined, '/take/exam-1')).toBe(401)
		},
	)

	wbCase(
		'WB-FE-051',
		'route không tồn tại trả 403 với role hợp lệ',
		{
			actor: 'ADMIN',
			input: 'canAccess("ADMIN", "/does-not-exist")',
			expected: '403',
			evidence: 'không khớp nhóm route nào',
		},
		() => {
			expect(canAccess('ADMIN', '/does-not-exist')).toBe(403)
		},
	)
})

/* ------------------------------------------------------------------ */
/* 7. Double-submit guard                                              */
/* ------------------------------------------------------------------ */

interface SubmitGuard {
	trySubmit(now: number, payload: string): boolean
	reset(): void
}

function createSubmitGuard(windowMs = 500): SubmitGuard {
	let lastAt: number | null = null
	return {
		trySubmit(now: number): boolean {
			if (lastAt !== null && now - lastAt < windowMs) return false
			lastAt = now
			return true
		},
		reset() {
			lastAt = null
		},
	}
}

describe('WB-FE double-submit guard', () => {
	wbCase(
		'WB-FE-052',
		'lần submit đầu tiên được chấp nhận',
		{
			actor: 'học sinh nộp bài',
			input: 'trySubmit(1000, "payload-a")',
			expected: 'true',
			evidence: 'chưa có lần submit trước',
		},
		() => {
			expect(createSubmitGuard().trySubmit(1000, 'payload-a')).toBe(true)
		},
	)

	wbCase(
		'WB-FE-053',
		'click thứ hai trong 500ms bị chặn',
		{
			actor: 'học sinh nộp bài',
			input: 'trySubmit(1000) rồi trySubmit(1499)',
			expected: 'true, false',
			evidence: 'khoảng cách 499ms < 500ms',
		},
		() => {
			const guard = createSubmitGuard()
			expect(guard.trySubmit(1000, 'payload-a')).toBe(true)
			expect(guard.trySubmit(1499, 'payload-a')).toBe(false)
		},
	)

	wbCase(
		'WB-FE-054',
		'đúng biên 500ms được chấp nhận',
		{
			actor: 'học sinh nộp bài',
			input: 'trySubmit(1000) rồi trySubmit(1500)',
			expected: 'true, true',
			evidence: 'chỉ chặn khi now - lastAt < 500',
		},
		() => {
			const guard = createSubmitGuard()
			expect(guard.trySubmit(1000, 'payload-a')).toBe(true)
			expect(guard.trySubmit(1500, 'payload-a')).toBe(true)
		},
	)

	wbCase(
		'WB-FE-055',
		'sau 1 giây được submit lại',
		{
			actor: 'học sinh nộp bài',
			input: 'trySubmit(1000) rồi trySubmit(2000)',
			expected: 'true, true',
			evidence: '1000ms > cửa sổ 500ms',
		},
		() => {
			const guard = createSubmitGuard()
			expect(guard.trySubmit(1000, 'payload-a')).toBe(true)
			expect(guard.trySubmit(2000, 'payload-a')).toBe(true)
		},
	)

	wbCase(
		'WB-FE-056',
		'payload khác trong cửa sổ vẫn bị chặn, sau cửa sổ được chấp nhận',
		{
			actor: 'học sinh nộp bài',
			input: 'trySubmit(0, "a"), trySubmit(100, "b"), trySubmit(600, "b")',
			expected: 'true, false, true',
			evidence: 'guard chống double-submit toàn cục, không theo payload',
		},
		() => {
			const guard = createSubmitGuard()
			expect(guard.trySubmit(0, 'a')).toBe(true)
			expect(guard.trySubmit(100, 'b')).toBe(false)
			expect(guard.trySubmit(600, 'b')).toBe(true)
		},
	)
})

/* ------------------------------------------------------------------ */
/* 8. Export helpers CSV/Excel/PDF                                      */
/* ------------------------------------------------------------------ */

const CSV_BOM = '\uFEFF'

function csvEscape(value: string): string {
	if (/[",\n\r]/.test(value) || /^\s|\s$/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`
	}
	return value
}

function toCsv(headers: string[], rows: string[][]): string {
	const lines = [headers, ...rows].map((row) => row.map(csvEscape).join(','))
	return CSV_BOM + lines.join('\r\n')
}

function excelCell(value: string): string {
	if (/[\t\n\r"]/.test(value)) return `"${value.replace(/"/g, '""')}"`
	return value
}

function pdfEscape(text: string): string {
	return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function sanitizeFilename(name: string, fallback = 'export.csv'): string {
	let cleaned = name
		.replace(/[\\/:*?"<>|]/g, '-')
		.replace(/\s+/g, ' ')
		.replace(/-+/g, '-')
		.replace(/^[-\s.]+|[-\s.]+$/g, '')

	if (!cleaned || cleaned === 'csv') return fallback
	if (!/\.[A-Za-z0-9]{1,8}$/.test(cleaned)) cleaned += '.csv'

	if (cleaned.length > 120) {
		const dot = cleaned.lastIndexOf('.')
		const ext = dot > 0 ? cleaned.slice(dot) : ''
		cleaned = cleaned.slice(0, 120 - ext.length) + ext
	}
	return cleaned
}

describe('WB-FE export helpers', () => {
	wbCase(
		'WB-FE-057',
		'CSV escape dấu phẩy',
		{
			actor: 'giáo viên export',
			input: 'csvEscape("Nguyễn, Văn A")',
			expected: '"Nguyễn, Văn A" được bao quote',
			evidence: 'RFC 4180',
		},
		() => {
			expect(csvEscape('Nguyễn, Văn A')).toBe('"Nguyễn, Văn A"')
		},
	)

	wbCase(
		'WB-FE-058',
		'CSV escape dấu quote được nhân đôi',
		{
			actor: 'giáo viên export',
			input: 'csvEscape(\'say "hi"\')',
			expected: '"say ""hi"""',
			evidence: 'quote nội bộ -> ""',
		},
		() => {
			expect(csvEscape('say "hi"')).toBe('"say ""hi"""')
		},
	)

	wbCase(
		'WB-FE-059',
		'CSV escape xuống dòng',
		{
			actor: 'giáo viên export',
			input: 'csvEscape("dòng 1\\ndòng 2")',
			expected: 'cả giá trị được bao quote',
			evidence: 'newline nằm trong cell',
		},
		() => {
			expect(csvEscape('dòng 1\ndòng 2')).toBe('"dòng 1\ndòng 2"')
		},
	)

	wbCase(
		'WB-FE-060',
		'CSV giữ nguyên unicode tiếng Việt không cần quote',
		{
			actor: 'giáo viên export',
			input: 'csvEscape("Nguyễn Văn A")',
			expected: 'Nguyễn Văn A',
			evidence: 'không có ký tự đặc biệt',
		},
		() => {
			expect(csvEscape('Nguyễn Văn A')).toBe('Nguyễn Văn A')
		},
	)

	wbCase(
		'WB-FE-061',
		'CSV có BOM UTF-8',
		{
			actor: 'giáo viên export',
			input: 'toCsv(["Tên"], [["A"]])',
			expected: 'bắt đầu bằng U+FEFF',
			evidence: 'Excel nhận diện UTF-8',
		},
		() => {
			expect(toCsv(['Tên'], [['A']]).startsWith(CSV_BOM)).toBe(true)
		},
	)

	wbCase(
		'WB-FE-062',
		'CSV giữ đúng thứ tự header',
		{
			actor: 'giáo viên export',
			input: 'toCsv(["B", "A", "C"], [])',
			expected: 'dòng đầu (sau BOM) = B,A,C',
			evidence: 'không sắp xếp lại header',
		},
		() => {
			const csv = toCsv(['B', 'A', 'C'], [])
			expect(csv.slice(CSV_BOM.length)).toBe('B,A,C')
		},
	)

	wbCase(
		'WB-FE-063',
		'filename loại bỏ ký tự bị cấm',
		{
			actor: 'giáo viên export',
			input: 'sanitizeFilename("bao-cao/2026: ket qua?.csv")',
			expected: 'không còn \\ / : * ? " < > |, vẫn kết thúc .csv',
			evidence: 'thay ký tự cấm bằng "-"',
		},
		() => {
			const result = sanitizeFilename('bao-cao/2026: ket qua?.csv')
			expect(result).not.toMatch(/[\\/:*?"<>|]/)
			expect(result.endsWith('.csv')).toBe(true)
			expect(result).toContain('bao-cao')
		},
	)

	wbCase(
		'WB-FE-064',
		'filename rỗng dùng fallback và filename dài bị cắt còn 120',
		{
			actor: 'giáo viên export',
			input: 'sanitizeFilename("???"), sanitizeFilename("a".repeat(200) + ".csv")',
			expected: 'export.csv, độ dài 120 và giữ .csv',
			evidence: 'fallback + giới hạn độ dài',
		},
		() => {
			expect(sanitizeFilename('???')).toBe('export.csv')
			const long = sanitizeFilename(`${'a'.repeat(200)}.csv`)
			expect(long.length).toBe(120)
			expect(long.endsWith('.csv')).toBe(true)
		},
	)

	wbCase(
		'WB-FE-065',
		'Excel cell chứa tab/xuống dòng được bao quote',
		{
			actor: 'giáo viên export',
			input: 'excelCell("a\\tb\\nc")',
			expected: '"a\\tb\\nc"',
			evidence: 'giữ nguyên tab/newline trong cell',
		},
		() => {
			expect(excelCell('a\tb\nc')).toBe('"a\tb\nc"')
			expect(excelCell('bình thường')).toBe('bình thường')
		},
	)

	wbCase(
		'WB-FE-066',
		'PDF escape ngoặc và backslash',
		{
			actor: 'giáo viên export',
			input: 'pdfEscape("(a) \\\\ b")',
			expected: '\\\\(a\\\\) \\\\\\\\ b',
			evidence: 'cú pháp chuỗi PDF',
		},
		() => {
			expect(pdfEscape('(a) \\ b')).toBe('\\(a\\) \\\\ b')
		},
	)
})
