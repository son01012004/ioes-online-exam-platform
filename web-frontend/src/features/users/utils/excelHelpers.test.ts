import { describe, it, expect, afterEach } from 'vitest'
import * as XLSX from 'xlsx'
import { importUsersFromExcel } from './excelHelpers'

const originalFileReader = globalThis.FileReader

/** Đọc file bằng FileReader.readAsBinaryString và trả về nội dung dạng binary string. */
function stubFileReaderWithBinaryString(content: string) {
	globalThis.FileReader = class {
		onload: ((e: unknown) => void) | null = null
		onerror: ((e: unknown) => void) | null = null
		readAsBinaryString() {
			const onload = this.onload as (e: unknown) => void
			onload({ target: { result: content } })
		}
	} as unknown as typeof FileReader
}

function makeExcelBinaryString(rows: Record<string, string>[]): string {
	const ws = XLSX.utils.json_to_sheet(rows)
	const wb = XLSX.utils.book_new()
	XLSX.utils.book_append_sheet(wb, ws, 'Người dùng')
	const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
	const bytes = new Uint8Array(buffer)
	let binary = ''
	for (let i = 0; i < bytes.length; i++) {
		binary += String.fromCharCode(bytes[i])
	}
	return binary
}

describe('importUsersFromExcel', () => {
	afterEach(() => {
		globalThis.FileReader = originalFileReader
	})

	it('lọc bỏ dòng thiếu tên hoặc email', async () => {
		stubFileReaderWithBinaryString(
			makeExcelBinaryString([
				{ 'Họ và tên': 'A', 'Email': 'a@x.com', 'Vai trò': 'Học viên', 'Trạng thái': 'Hoạt động' },
				{ 'Họ và tên': '', 'Email': 'b@x.com' },
				{ 'Họ và tên': 'C', 'Email': '' },
			]),
		)

		const users = await importUsersFromExcel(new File([], 'users.xlsx'))

		expect(users).toHaveLength(1)
		expect(users[0]).toMatchObject({
			name: 'A',
			email: 'a@x.com',
			role: 'student',
			status: 'active',
			phone: '',
		})
	})

	it('đọc được nhãn tiếng Việt của vai trò và trạng thái', async () => {
		stubFileReaderWithBinaryString(
			makeExcelBinaryString([
				{ 'Họ và tên': 'B', 'Email': 'b@x.com', 'Vai trò': 'Quản trị viên', 'Trạng thái': 'Bị khóa' },
			]),
		)

		const users = await importUsersFromExcel(new File([], 'users.xlsx'))

		expect(users[0]).toMatchObject({ role: 'admin', status: 'suspended' })
	})

	it('đọc được tên cột tiếng Anh khi file dùng header mặc định', async () => {
		stubFileReaderWithBinaryString(
			makeExcelBinaryString([
				{ Name: 'D', Email: 'd@x.com', Role: 'teacher', Status: 'inactive', Phone: '0987654321' },
			]),
		)

		const users = await importUsersFromExcel(new File([], 'users.xlsx'))

		expect(users[0]).toMatchObject({
			name: 'D',
			email: 'd@x.com',
			role: 'teacher',
			status: 'inactive',
			phone: '0987654321',
		})
	})
})
