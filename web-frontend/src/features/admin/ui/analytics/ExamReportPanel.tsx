import React, { useState, useEffect, useCallback } from 'react'
import * as XLSX from 'xlsx'
import Card from '@/features/admin/ui/common/Card'
import {
	ShieldAlert,
	ShieldCheck,
	Link2,
	RefreshCw,
	FileSpreadsheet,
	FileText,
	Download,
	AlertTriangle,
	CheckCircle,
	Clock,
	Users,
	Target,
	GraduationCap
} from 'lucide-react'
import { buildTextPdf } from '@/shared/utils/pdf'
import type {
	ExamReportResponse,
	BenchmarkResponse
} from '@/features/analytics/api'

interface ExamReportPanelProps {
	/** Danh sách đề thi để chọn báo cáo. */
	exams: { id: string; title: string }[]
	/** Nạp báo cáo tổng hợp của một đề thi. */
	loadReport: (examId: string) => Promise<ExamReportResponse | null>
	/** Nạp bảng xếp hạng / thống kê so sánh của một đề thi. */
	loadBenchmark: (examId: string) => Promise<BenchmarkResponse | null>
}

const BLOOM_LABELS: Record<string, string> = {
	REMEMBER: 'Ghi nhớ',
	UNDERSTAND: 'Thông hiểu',
	APPLY: 'Vận dụng',
	ANALYZE: 'Phân tích'
}

const BLOCKCHAIN_STATUS_LABELS: Record<string, string> = {
	CONFIRMED: 'Đã xác nhận',
	PENDING: 'Đang chờ',
	FAILED: 'Thất bại'
}

/** Tải file CSV từ nội dung text, có BOM để Excel đọc đúng tiếng Việt. */
const downloadTextFile = (filename: string, content: string, mime = 'text/csv;charset=utf-8;') => {
	const blob = new Blob([`\uFEFF${content}`], { type: mime })
	const url = URL.createObjectURL(blob)
	const link = document.createElement('a')
	link.href = url
	link.download = filename
	document.body.appendChild(link)
	link.click()
	document.body.removeChild(link)
	URL.revokeObjectURL(url)
}

const escapeCsv = (value: unknown): string => {
	const text = value === null || value === undefined ? '' : String(value)
	return `"${text.replace(/"/g, '""')}"`
}

/**
 * Dựng nội dung báo cáo tổng hợp dạng CSV:
 * điểm số, số vi phạm, trạng thái xác thực blockchain.
 */
const buildReportCsv = (report: ExamReportResponse): string => {
	const rows: string[] = []
	const push = (...cells: unknown[]) => rows.push(cells.map(escapeCsv).join(','))

	push('BÁO CÁO TỔNG HỢP BÀI THI')
	push('Đề thi', report.examTitle)
	push('Trạng thái', report.examStatus)
	push('Điểm đạt', report.passScore)
	push('Sinh lúc', report.generatedAt)
	push('')

	push('PHẦN 1 — KẾT QUẢ ĐIỂM SỐ')
	push('Lượt thi', report.summary.totalAttempts)
	push('Số thí sinh', report.summary.totalStudents)
	push('Đạt', report.summary.passedStudents)
	push('Không đạt', report.summary.failedStudents)
	push('Tỉ lệ đạt (%)', report.summary.passRate)
	push('Điểm trung bình', report.summary.averageScore)
	push('Điểm trung vị', report.summary.medianScore)
	push('Điểm cao nhất', report.summary.highestScore)
	push('Điểm thấp nhất', report.summary.lowestScore)
	push('Thời gian trung bình (phút)', report.summary.averageDurationMinutes)
	push('Số câu đúng trung bình', report.summary.averageCorrectAnswers)
	push('Số câu sai trung bình', report.summary.averageWrongAnswers)
	push('')

	push('PHẦN 2 — PHÂN TÍCH CÂU HỎI')
	push('Mức độ nhận thức', 'Số câu', 'Số đúng', 'Tỉ lệ đúng (%)')
	report.questionAnalysis.byCognitiveLevel.forEach(row => {
		push(row.label, row.count, row.correctCount, row.correctRate)
	})
	push('Độ khó', 'Số câu', 'Số đúng', 'Tỉ lệ đúng (%)')
	report.questionAnalysis.byDifficulty.forEach(row => {
		push(row.label, row.count, row.correctCount, row.correctRate)
	})
	push('Loại câu hỏi', 'Số câu', 'Số đúng', 'Tỉ lệ đúng (%)')
	report.questionAnalysis.byQuestionType.forEach(row => {
		push(row.label, row.count, row.correctCount, row.correctRate)
	})
	push('')

	push('PHẦN 3 — VI PHẠM GIÁM SÁT')
	push('Tổng phiên thi', report.integrity.totalSessions)
	push('Phiên đang chạy', report.integrity.activeSessions)
	push('Phiên hoàn thành', report.integrity.completedSessions)
	push('Phiên bị kết thúc', report.integrity.terminatedSessions)
	push('Phiên tự đóng', report.integrity.autoClosedSessions)
	push('Tổng sự kiện giám sát', report.integrity.totalProctoringEvents)
	push('Tỉ lệ vi phạm (%)', report.integrity.violationRate)
	push('Loại sự kiện', 'Số lần')
	report.integrity.eventTypeDistribution.forEach(row => {
		push(row.eventType, row.count)
	})
	push('Bài nộp đáng ngờ', 'Thí sinh', 'Mức độ', 'Vi phạm nặng', 'Tự đóng', 'Lý do', 'Sự kiện')
	report.integrity.suspiciousSubmissions.forEach(row => {
		push(
			row.submissionId,
			row.studentId,
			row.severityLevel,
			row.highSeverityViolations,
			row.autoClosed ? 'Có' : 'Không',
			row.autoFailReason ?? '',
			row.proctoringEventCount
		)
	})
	push('')

	push('PHẦN 4 — XÁC THỰC BLOCKCHAIN')
	push('Tổng bản ghi', report.blockchain.totalRecords)
	push('Đã xác nhận', report.blockchain.confirmedRecords)
	push('Đang chờ', report.blockchain.pendingRecords)
	push('Thất bại', report.blockchain.failedRecords)
	push('Tỉ lệ xác thực (%)', report.blockchain.verificationRate)
	push('Mã bài nộp', 'Thí sinh', 'Trạng thái', 'Tx hash', 'Block', 'Hash kết quả', 'Thời điểm ghi')
	report.blockchain.records.forEach(row => {
		push(
			row.submissionId,
			row.studentId,
			BLOCKCHAIN_STATUS_LABELS[row.status] ?? row.status,
			row.txHash ?? '',
			row.blockNumber ?? '',
			row.resultHash ?? '',
			row.recordedAt ?? ''
		)
	})
	push('')

	push('PHẦN 5 — KẾT QUẢ TỪNG THÍ SINH')
	push('Mã bài nộp', 'Thí sinh', 'Tên', 'Điểm', 'Tỉ lệ (%)', 'Đạt', 'Đúng', 'Sai', 'Tổng câu', 'Thời gian (giây)', 'Nộp lúc')
	report.students.forEach(row => {
		push(
			row.submissionId,
			row.studentId,
			row.studentName,
			row.score,
			row.percentage,
			row.passed ? 'Đạt' : 'Không đạt',
			row.correctAnswers,
			row.wrongAnswers,
			row.totalQuestions,
			row.timeSpentSeconds ?? '',
			row.submittedAt ?? ''
		)
	})

	return rows.join('\n')
}

/** Dựng nội dung báo cáo dạng văn bản để in / xuất PDF. */
const buildReportText = (report: ExamReportResponse): string => {
	const lines: string[] = []
	lines.push('BÁO CÁO TỔNG HỢP BÀI THI')
	lines.push('='.repeat(60))
	lines.push(`Đề thi      : ${report.examTitle}`)
	lines.push(`Trạng thái  : ${report.examStatus}`)
	lines.push(`Điểm đạt    : ${report.passScore}`)
	lines.push(`Sinh lúc    : ${report.generatedAt}`)
	lines.push('')

	lines.push('1. KẾT QUẢ ĐIỂM SỐ')
	lines.push('-'.repeat(60))
	lines.push(`Lượt thi            : ${report.summary.totalAttempts}`)
	lines.push(`Số thí sinh         : ${report.summary.totalStudents}`)
	lines.push(`Đạt / không đạt    : ${report.summary.passedStudents} / ${report.summary.failedStudents}`)
	lines.push(`Tỉ lệ đạt           : ${report.summary.passRate}%`)
	lines.push(`Điểm TB / trung vị  : ${report.summary.averageScore} / ${report.summary.medianScore}`)
	lines.push(`Cao nhất / thấp nhất : ${report.summary.highestScore} / ${report.summary.lowestScore}`)
	lines.push(`Thời gian TB        : ${report.summary.averageDurationMinutes} phút`)
	lines.push('')

	lines.push('2. PHÂN TÍCH CÂU HỎI')
	lines.push('-'.repeat(60))
	report.questionAnalysis.byCognitiveLevel.forEach(row => {
		lines.push(`- ${row.label}: ${row.count} câu, tỉ lệ đúng ${row.correctRate}%`)
	})
	report.questionAnalysis.byDifficulty.forEach(row => {
		lines.push(`- Độ khó ${row.label}: ${row.count} câu, tỉ lệ đúng ${row.correctRate}%`)
	})
	lines.push('')

	lines.push('3. VI PHẠM GIÁM SÁT')
	lines.push('-'.repeat(60))
	lines.push(`Tổng phiên thi      : ${report.integrity.totalSessions}`)
	lines.push(`Tổng sự kiện        : ${report.integrity.totalProctoringEvents}`)
	lines.push(`Tỉ lệ vi phạm       : ${report.integrity.violationRate}%`)
	lines.push(`Bài nộp đáng ngờ    : ${report.integrity.suspiciousSubmissions.length}`)
	lines.push('')

	lines.push('4. XÁC THỰC BLOCKCHAIN')
	lines.push('-'.repeat(60))
	lines.push(`Tổng bản ghi        : ${report.blockchain.totalRecords}`)
	lines.push(`Đã xác nhận         : ${report.blockchain.confirmedRecords}`)
	lines.push(`Đang chờ           : ${report.blockchain.pendingRecords}`)
	lines.push(`Thất bại            : ${report.blockchain.failedRecords}`)
	lines.push(`Tỉ lệ xác thực      : ${report.blockchain.verificationRate}%`)
	lines.push('')

	lines.push('5. KẾT QUẢ TỪNG THÍ SINH')
	lines.push('-'.repeat(60))
	report.students.forEach(row => {
		lines.push(
			`- ${row.studentName || row.studentId}: ${row.score} điểm ` +
			`(${row.percentage}%) — ${row.passed ? 'Đạt' : 'Không đạt'}, ` +
			`đúng ${row.correctAnswers}/${row.totalQuestions}`
		)
	})

	return lines.join('\n')
}

export const ExamReportPanel: React.FC<ExamReportPanelProps> = ({
	exams,
	loadReport,
	loadBenchmark
}) => {
	const [selectedExamId, setSelectedExamId] = useState<string>('')
	const [report, setReport] = useState<ExamReportResponse | null>(null)
	const [benchmark, setBenchmark] = useState<BenchmarkResponse | null>(null)
	const [loading, setLoading] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const fetchReport = useCallback(async (examId: string) => {
		if (!examId) {
			setReport(null)
			setBenchmark(null)
			return
		}
		setLoading(true)
		setError(null)
		try {
			const [reportData, benchmarkData] = await Promise.all([
				loadReport(examId),
				loadBenchmark(examId)
			])
			setReport(reportData)
			setBenchmark(benchmarkData)
		} catch (err) {
			console.error('Error loading exam report:', err)
			setError(err instanceof Error ? err.message : 'Không thể tải báo cáo')
			setReport(null)
			setBenchmark(null)
		} finally {
			setLoading(false)
		}
	}, [loadReport, loadBenchmark])

	// Tự động chọn đề thi đầu tiên khi có danh sách
	useEffect(() => {
		if (!selectedExamId && exams.length > 0) {
			setSelectedExamId(exams[0].id)
		}
	}, [exams, selectedExamId])

	useEffect(() => {
		fetchReport(selectedExamId)
	}, [selectedExamId, fetchReport])

	const handleExportCsv = () => {
		if (!report) return
		downloadTextFile(
			`bao-cao-${report.examId}.csv`,
			buildReportCsv(report)
		)
	}

	const handleExportExcel = async () => {
		if (!report) return
		const { utils, write } = XLSX
		const workbook = utils.book_new()

		const summaryRows: unknown[][] = [
			['Đề thi', report.examTitle],
			['Trạng thái', report.examStatus],
			['Điểm đạt', report.passScore],
			['Sinh lúc', report.generatedAt],
			[],
			['KẾT QUẢ ĐIỂM SỐ'],
			['Lượt thi', report.summary.totalAttempts],
			['Số thí sinh', report.summary.totalStudents],
			['Đạt', report.summary.passedStudents],
			['Không đạt', report.summary.failedStudents],
			['Tỉ lệ đạt (%)', report.summary.passRate],
			['Điểm trung bình', report.summary.averageScore],
			['Điểm trung vị', report.summary.medianScore],
			['Điểm cao nhất', report.summary.highestScore],
			['Điểm thấp nhất', report.summary.lowestScore]
		]
		utils.book_append_sheet(workbook, utils.aoa_to_sheet(summaryRows), 'Tổng quan')

		const integrityRows: unknown[][] = [
			['Loại sự kiện', 'Số lần'],
			...report.integrity.eventTypeDistribution.map(r => [r.eventType, r.count]),
			[],
			['Mã bài nộp', 'Thí sinh', 'Mức độ', 'Vi phạm nặng', 'Tự đóng', 'Lý do', 'Sự kiện'],
			...report.integrity.suspiciousSubmissions.map(r => [
				r.submissionId,
				r.studentId,
				r.severityLevel,
				r.highSeverityViolations,
				r.autoClosed ? 'Có' : 'Không',
				r.autoFailReason ?? '',
				r.proctoringEventCount
			])
		]
		utils.book_append_sheet(workbook, utils.aoa_to_sheet(integrityRows), 'Vi phạm')

		const blockchainRows: unknown[][] = [
			['Mã bài nộp', 'Thí sinh', 'Trạng thái', 'Tx hash', 'Block', 'Hash kết quả', 'Thời điểm ghi'],
			...report.blockchain.records.map(r => [
				r.submissionId,
				r.studentId,
				BLOCKCHAIN_STATUS_LABELS[r.status] ?? r.status,
				r.txHash ?? '',
				r.blockNumber ?? '',
				r.resultHash ?? '',
				r.recordedAt ?? ''
			])
		]
		utils.book_append_sheet(workbook, utils.aoa_to_sheet(blockchainRows), 'Blockchain')

		const studentRows: unknown[][] = [
			['Mã bài nộp', 'Thí sinh', 'Tên', 'Điểm', 'Tỉ lệ (%)', 'Kết quả', 'Đúng', 'Sai', 'Tổng câu', 'Thời gian (giây)', 'Nộp lúc'],
			...report.students.map(r => [
				r.submissionId,
				r.studentId,
				r.studentName,
				r.score,
				r.percentage,
				r.passed ? 'Đạt' : 'Không đạt',
				r.correctAnswers,
				r.wrongAnswers,
				r.totalQuestions,
				r.timeSpentSeconds ?? '',
				r.submittedAt ?? ''
			])
		]
		utils.book_append_sheet(workbook, utils.aoa_to_sheet(studentRows), 'Kết quả thi')

		const arrayBuffer = write(workbook, { bookType: 'xlsx', type: 'array' })
		const blob = new Blob([arrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
		const url = URL.createObjectURL(blob)
		const link = document.createElement('a')
		link.href = url
		link.download = `bao-cao-${report.examId}.xlsx`
		document.body.appendChild(link)
		link.click()
		document.body.removeChild(link)
		URL.revokeObjectURL(url)
	}

	const handleExportPdf = () => {
		if (!report) return
		const bytes = buildTextPdf(buildReportText(report).split('\n'))
		const blob = new Blob([bytes], { type: 'application/pdf' })
		const url = URL.createObjectURL(blob)
		const link = document.createElement('a')
		link.href = url
		link.download = `bao-cao-${report.examId}.pdf`
		document.body.appendChild(link)
		link.click()
		document.body.removeChild(link)
		URL.revokeObjectURL(url)
	}

	const statCard = (
		icon: React.ReactNode,
		label: string,
		value: string,
		color: string
	) => (
		<div style={{
			display: 'flex',
			alignItems: 'center',
			gap: '12px',
			padding: '16px',
			background: 'var(--card)',
			border: '1px solid var(--border)',
			borderRadius: 'var(--radius-md)'
		}}>
			<div style={{
				width: '38px',
				height: '38px',
				borderRadius: 'var(--radius-md)',
				display: 'flex',
				alignItems: 'center',
				justifyContent: 'center',
				background: color,
				color: 'white',
				flexShrink: 0
			}}>
				{icon}
			</div>
			<div>
				<div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--foreground)', lineHeight: 1.2 }}>
					{value}
				</div>
				<div style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>{label}</div>
			</div>
		</div>
	)

	const renderBreakdownTable = (
		title: string,
		rows: { label: string; count: number; correctCount: number; correctRate: number }[]
	) => (
		<Card className="report-card">
			<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>{title}</h3>
			{rows.length === 0 ? (
				<p style={{ color: 'var(--muted-foreground)', fontSize: '13px' }}>Không có dữ liệu.</p>
			) : (
				<table className="report-table">
					<thead>
						<tr>
							<th>Nhãn</th>
							<th>Số câu</th>
							<th>Số đúng</th>
							<th>Tỉ lệ đúng</th>
						</tr>
					</thead>
					<tbody>
						{rows.map(row => (
							<tr key={row.label}>
								<td>{row.label}</td>
								<td>{row.count}</td>
								<td>{row.correctCount}</td>
								<td>{row.correctRate.toFixed(1)}%</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</Card>
	)

	return (
		<div className="exam-report-panel">
			{/* Bộ chọn đề thi + xuất báo cáo */}
			<div className="section">
				<div className="section-header">
					<h2>Báo cáo tổng hợp bài thi</h2>
					<div className="section-controls">
						<select
							className="form-select"
							value={selectedExamId}
							onChange={(e) => setSelectedExamId(e.target.value)}
							style={{ minWidth: '280px' }}
						>
							{exams.length === 0 && <option value="">Chưa có đề thi</option>}
							{exams.map(exam => (
								<option key={exam.id} value={exam.id}>{exam.title}</option>
							))}
						</select>
						<button
							className="btn btn-secondary btn-sm"
							onClick={() => fetchReport(selectedExamId)}
							disabled={loading || !selectedExamId}
						>
							<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
							Làm mới
						</button>
						<button
							className="btn btn-secondary btn-sm"
							onClick={handleExportExcel}
							disabled={!report}
						>
							<FileSpreadsheet className="w-4 h-4" />
							Excel
						</button>
						<button
							className="btn btn-secondary btn-sm"
							onClick={handleExportCsv}
							disabled={!report}
						>
							<Download className="w-4 h-4" />
							CSV
						</button>
						<button
							className="btn btn-secondary btn-sm"
							onClick={handleExportPdf}
							disabled={!report}
						>
							<FileText className="w-4 h-4" />
							PDF
						</button>
					</div>
				</div>

				{error && (
					<div className="error-banner" style={{
						background: '#fee2e2',
						border: '1px solid #fecaca',
						borderRadius: '8px',
						padding: '12px',
						display: 'flex',
						alignItems: 'center',
						gap: '12px',
						color: '#991b1b',
						fontSize: '14px'
					}}>
						<AlertTriangle className="w-5 h-5" />
						<span>{error}</span>
					</div>
				)}

				{loading && !report && (
					<div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted-foreground)' }}>
						<RefreshCw className="w-8 h-8 animate-spin" style={{ margin: '0 auto 12px' }} />
						<p>Đang tải báo cáo...</p>
					</div>
				)}

				{!loading && !report && !error && (
					<div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted-foreground)' }}>
						<p>Chọn một đề thi để xem báo cáo tổng hợp.</p>
					</div>
				)}

				{report && (
					<>
						{/* Tóm tắt */}
						<div style={{
							display: 'grid',
							gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
							gap: '16px',
							marginBottom: '20px'
						}}>
							{statCard(<Users className="w-5 h-5" />, 'Lượt thi / thí sinh',
								`${report.summary.totalAttempts} / ${report.summary.totalStudents}`, 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)')}
							{statCard(<Target className="w-5 h-5" />, 'Tỉ lệ đạt',
								`${report.summary.passRate.toFixed(1)}%`, 'linear-gradient(135deg, #10b981 0%, #059669 100%)')}
							{statCard(<GraduationCap className="w-5 h-5" />, 'Điểm trung bình',
								report.summary.averageScore.toFixed(1), 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)')}
							{statCard(<ShieldAlert className="w-5 h-5" />, 'Sự kiện vi phạm',
								String(report.integrity.totalProctoringEvents), 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)')}
							{statCard(<Link2 className="w-5 h-5" />, 'Xác thực blockchain',
								`${report.blockchain.verificationRate.toFixed(1)}%`, 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)')}
						</div>

						{/* Điểm số */}
						<div className="section">
							<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>
								<GraduationCap className="w-4 h-4" style={{ verticalAlign: 'middle', marginRight: '6px' }} />
								Kết quả điểm số
							</h3>
							<div style={{
								display: 'grid',
								gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
								gap: '12px'
							}}>
								{[
									{ label: 'Đạt', value: report.summary.passedStudents },
									{ label: 'Không đạt', value: report.summary.failedStudents },
									{ label: 'Điểm trung vị', value: report.summary.medianScore },
									{ label: 'Điểm cao nhất', value: report.summary.highestScore },
									{ label: 'Điểm thấp nhất', value: report.summary.lowestScore },
									{ label: 'Thời gian TB (phút)', value: report.summary.averageDurationMinutes }
								].map(item => (
									<div key={item.label} style={{
										padding: '12px 14px',
										background: 'var(--muted)',
										borderRadius: 'var(--radius-sm)'
									}}>
										<div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--foreground)' }}>
											{item.value}
										</div>
										<div style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>{item.label}</div>
									</div>
								))}
							</div>
						</div>

						{/* Phân tích câu hỏi */}
						<div className="section">
							<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>
								Phân tích câu hỏi
							</h3>
							<div style={{
								display: 'grid',
								gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
								gap: '16px'
							}}>
								{renderBreakdownTable(
									'Mức độ nhận thức (Bloom)',
									report.questionAnalysis.byCognitiveLevel
								)}
								{renderBreakdownTable(
									'Độ khó',
									report.questionAnalysis.byDifficulty
								)}
								{renderBreakdownTable(
									'Loại câu hỏi',
									report.questionAnalysis.byQuestionType
								)}
							</div>

							{report.questionAnalysis.hardestQuestions.length > 0 && (
								<Card className="report-card" style={{ marginTop: '16px' }}>
									<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>
										Câu hỏi thí sinh hay vấp
									</h3>
									<table className="report-table">
										<thead>
											<tr>
												<th>Câu hỏi</th>
												<th>Loại</th>
												<th>Độ khó</th>
												<th>Mức độ nhận thức</th>
												<th>Tỉ lệ đúng</th>
											</tr>
										</thead>
										<tbody>
											{report.questionAnalysis.hardestQuestions.map(question => (
												<tr key={question.questionId}>
													<td>{question.questionText}</td>
													<td>{question.questionType}</td>
													<td>{question.difficulty ?? '-'}</td>
													<td>
														{question.cognitiveLevel
															? BLOOM_LABELS[question.cognitiveLevel] ?? question.cognitiveLevel
															: '-'}
													</td>
													<td>{question.correctRate.toFixed(1)}%</td>
												</tr>
											))}
										</tbody>
									</table>
								</Card>
							)}
						</div>

						{/* Vi phạm */}
						<div className="section">
							<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>
								<ShieldAlert className="w-4 h-4" style={{ verticalAlign: 'middle', marginRight: '6px' }} />
								Vi phạm giám sát
							</h3>
							<div style={{
								display: 'grid',
								gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
								gap: '12px',
								marginBottom: '16px'
							}}>
								{[
									{ label: 'Tổng phiên thi', value: report.integrity.totalSessions },
									{ label: 'Hoàn thành', value: report.integrity.completedSessions },
									{ label: 'Bị kết thúc', value: report.integrity.terminatedSessions },
									{ label: 'Tự đóng', value: report.integrity.autoClosedSessions },
									{ label: 'Tỉ lệ vi phạm (%)', value: report.integrity.violationRate }
								].map(item => (
									<div key={item.label} style={{
										padding: '12px 14px',
										background: 'var(--muted)',
										borderRadius: 'var(--radius-sm)'
									}}>
										<div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--foreground)' }}>
											{item.value}
										</div>
										<div style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>{item.label}</div>
									</div>
								))}
							</div>

							<div style={{
								display: 'grid',
								gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
								gap: '16px'
							}}>
								<Card className="report-card">
									<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>
										Phân bố loại sự kiện
									</h3>
									{report.integrity.eventTypeDistribution.length === 0 ? (
										<p style={{ color: 'var(--muted-foreground)', fontSize: '13px' }}>Không có sự kiện.</p>
									) : (
										<table className="report-table">
											<thead>
												<tr><th>Loại sự kiện</th><th>Số lần</th></tr>
											</thead>
											<tbody>
												{report.integrity.eventTypeDistribution.map(row => (
													<tr key={row.eventType}>
														<td>{row.eventType}</td>
														<td>{row.count}</td>
													</tr>
												))}
											</tbody>
										</table>
									)}
								</Card>

								<Card className="report-card">
									<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>
										Bài nộp đáng ngờ
									</h3>
									{report.integrity.suspiciousSubmissions.length === 0 ? (
										<p style={{ color: 'var(--muted-foreground)', fontSize: '13px' }}>
											Không có bài nộp đáng ngờ.
										</p>
									) : (
										<table className="report-table">
											<thead>
												<tr>
													<th>Thí sinh</th>
													<th>Mức độ</th>
													<th>Vi phạm nặng</th>
													<th>Tự đóng</th>
												</tr>
											</thead>
											<tbody>
												{report.integrity.suspiciousSubmissions.map(row => (
													<tr key={row.submissionId}>
														<td>{row.studentId}</td>
														<td>{row.severityLevel}</td>
														<td>{row.highSeverityViolations}</td>
														<td>{row.autoClosed ? 'Có' : 'Không'}</td>
													</tr>
												))}
											</tbody>
										</table>
									)}
								</Card>
							</div>
						</div>

						{/* Blockchain */}
						<div className="section">
							<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>
								<ShieldCheck className="w-4 h-4" style={{ verticalAlign: 'middle', marginRight: '6px' }} />
								Trạng thái xác thực Blockchain
							</h3>
							<div style={{
								display: 'grid',
								gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
								gap: '12px',
								marginBottom: '16px'
							}}>
								{[
									{ label: 'Tổng bản ghi', value: report.blockchain.totalRecords },
									{ label: 'Đã xác nhận', value: report.blockchain.confirmedRecords },
									{ label: 'Đang chờ', value: report.blockchain.pendingRecords },
									{ label: 'Thất bại', value: report.blockchain.failedRecords },
									{ label: 'Tỉ lệ xác thực (%)', value: report.blockchain.verificationRate }
								].map(item => (
									<div key={item.label} style={{
										padding: '12px 14px',
										background: 'var(--muted)',
										borderRadius: 'var(--radius-sm)'
									}}>
										<div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--foreground)' }}>
											{item.value}
										</div>
										<div style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>{item.label}</div>
									</div>
								))}
							</div>

							<Card className="report-card">
								{report.blockchain.records.length === 0 ? (
									<p style={{ color: 'var(--muted-foreground)', fontSize: '13px' }}>
										Chưa có bản ghi blockchain nào cho đề thi này.
									</p>
								) : (
									<table className="report-table">
										<thead>
											<tr>
												<th>Thí sinh</th>
												<th>Trạng thái</th>
												<th>Tx hash</th>
												<th>Block</th>
											</tr>
										</thead>
										<tbody>
											{report.blockchain.records.map(row => (
												<tr key={row.submissionId}>
													<td>{row.studentId}</td>
													<td>
														<span style={{
															display: 'inline-flex',
															alignItems: 'center',
															gap: '4px',
															color: row.status === 'CONFIRMED'
																? 'var(--success)'
																: row.status === 'FAILED'
																	? 'var(--danger)'
																	: 'var(--warning)'
														}}>
															{row.status === 'CONFIRMED'
																? <CheckCircle className="w-4 h-4" />
																: row.status === 'FAILED'
																	? <AlertTriangle className="w-4 h-4" />
																	: <Clock className="w-4 h-4" />}
															{BLOCKCHAIN_STATUS_LABELS[row.status] ?? row.status}
														</span>
													</td>
													<td style={{ fontFamily: 'monospace', fontSize: '11px' }}>
														{row.txHash ?? '-'}
													</td>
													<td>{row.blockNumber ?? '-'}</td>
												</tr>
											))}
										</tbody>
									</table>
								)}
							</Card>
						</div>

						{/* Bảng xếp hạng */}
						{benchmark && benchmark.leaderboard.length > 0 && (
							<div className="section">
								<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>
									Bảng xếp hạng
								</h3>
								<Card className="report-card">
									<table className="report-table">
										<thead>
											<tr>
												<th>Hạng</th>
												<th>Thí sinh</th>
												<th>Điểm</th>
												<th>Tỉ lệ</th>
												<th>Kết quả</th>
											</tr>
										</thead>
										<tbody>
											{benchmark.leaderboard.map(entry => (
												<tr key={entry.userId}>
													<td>{entry.rank}</td>
													<td>{entry.userName || entry.userId}</td>
													<td>{entry.score}</td>
													<td>{entry.percentage.toFixed(1)}%</td>
													<td>{entry.passed ? 'Đạt' : 'Không đạt'}</td>
												</tr>
											))}
										</tbody>
									</table>
								</Card>
							</div>
						)}

						{/* Kết quả từng thí sinh */}
						<div className="section">
							<h3 style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--foreground)' }}>
								Kết quả từng thí sinh
							</h3>
							<Card className="report-card">
								{report.students.length === 0 ? (
									<p style={{ color: 'var(--muted-foreground)', fontSize: '13px' }}>
										Chưa có bài nộp nào cho đề thi này.
									</p>
								) : (
									<table className="report-table">
										<thead>
											<tr>
												<th>Thí sinh</th>
												<th>Điểm</th>
												<th>Đúng</th>
												<th>Sai</th>
												<th>Kết quả</th>
												<th>Nộp lúc</th>
											</tr>
										</thead>
										<tbody>
											{report.students.map(row => (
												<tr key={row.submissionId}>
													<td>{row.studentName || row.studentId}</td>
													<td>{row.score} ({row.percentage.toFixed(1)}%)</td>
													<td>{row.correctAnswers}</td>
													<td>{row.wrongAnswers}</td>
													<td>{row.passed ? 'Đạt' : 'Không đạt'}</td>
													<td>{row.submittedAt ? new Date(row.submittedAt).toLocaleString('vi-VN') : '-'}</td>
												</tr>
											))}
										</tbody>
									</table>
								)}
							</Card>
						</div>
					</>
				)}
			</div>
		</div>
	)
}

export default ExamReportPanel
