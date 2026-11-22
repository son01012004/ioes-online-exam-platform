import { describe, it, expect } from 'vitest'
import * as XLSX from 'xlsx'
import { importExamsFromExcel } from './examExcelHelpers'

function makeExcelFile(rows: string[][]): File {
	const ws = XLSX.utils.aoa_to_sheet(rows)
	const wb = XLSX.utils.book_new()
	XLSX.utils.book_append_sheet(wb, ws, 'De thi')
	const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
	return new File([buffer], 'de-thi.xlsx', {
		type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	})
}

const HEADER = [
	'Tieu de',
	'Mo ta',
	'Mon hoc',
	'Loai bai thi',
	'So cau hoi',
	'Thoi gian (phut)',
	'Tong diem',
	'Diem dat',
	'Do kho',
	'Trang thai',
	'So lan thi toi da',
	'Xem lai cau hoi',
	'Tron cau hoi',
	'Hien thi ket qua',
]

describe('importExamsFromExcel', () => {
	it('từ chối file không có dữ liệu', async () => {
		await expect(importExamsFromExcel(makeExcelFile([HEADER]))).rejects.toThrow(
			/File Excel khong co du lieu/,
		)
	})

	it('map header tiếng Việt sang field của Exam', async () => {
		const file = makeExcelFile([
			HEADER,
			['Bài thi Web', 'Mô tả', 'Lập trình Web', 'Kiem tra', '30', '60', '300', '150', 'Trung binh', 'Da xuat ban', '3', 'Co', 'Khong', 'Co'],
		])

		const exams = await importExamsFromExcel(file)

		expect(exams).toHaveLength(1)
		expect(exams[0]).toMatchObject({
			title: 'Bài thi Web',
			description: 'Mô tả',
			subject: 'Lập trình Web',
			type: 'quiz',
			totalQuestions: 30,
			duration: 60,
			totalPoints: 300,
			passingScore: 150,
			difficulty: 'medium',
			status: 'published',
			maxAttempts: 3,
			allowReview: true,
			shuffleQuestions: false,
			showResults: true,
		})
	})

	it('bỏ qua dòng thiếu trường bắt buộc', async () => {
		const file = makeExcelFile([
			HEADER,
			['Bài thi hợp lệ', '', 'Lập trình Web', 'Luyen tap', '10', '30'],
			['', '', 'Lập trình Web', 'Luyen tap', '10', '30'],
		])

		const exams = await importExamsFromExcel(file)

		expect(exams).toHaveLength(1)
		expect(exams[0].title).toBe('Bài thi hợp lệ')
	})

	it('tự điền giá trị mặc định khi file thiếu điểm và điểm đạt', async () => {
		const file = makeExcelFile([
			HEADER,
			['Bài thi mặc định', '', 'Toán', '', '10', '30'],
		])

		const exams = await importExamsFromExcel(file)

		expect(exams).toHaveLength(1)
		expect(exams[0]).toMatchObject({
			type: 'practice',
			difficulty: 'medium',
			status: 'draft',
			totalPoints: 100,
			passingScore: 50,
			maxAttempts: 3,
			allowReview: true,
			shuffleQuestions: true,
			showResults: true,
			createdBy: 'Import',
		})
	})
})
