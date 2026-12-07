import React, { useMemo, useState } from 'react'
import { Brain, Info, AlertTriangle, Plus, Trash2 } from 'lucide-react'
import {
	COGNITIVE_LEVEL_LABELS,
	COGNITIVE_LEVEL_ORDER,
	type CognitiveLevel,
	type CognitiveLevelStat
} from '@/features/exams/api'

export interface BlueprintItem {
	cognitiveLevel: CognitiveLevel
	difficultyMin: number
	difficultyMax: number
	questionCount: number
}

export interface BlueprintMatrixEditorProps {
	/** Các ô của ma trận. */
	items: BlueprintItem[]
	/** Thay đổi danh sách ô. */
	onChange: (items: BlueprintItem[]) => void
	/** Tổng số câu mong đợi của đề (dùng để kiểm tra tổng khớp). */
	totalQuestions: number
	/** Thống kê số câu có sẵn theo mức độ nhận thức (tuỳ chọn). */
	levelStats?: CognitiveLevelStat[]
	/** Cờ xáo trộn câu hỏi / đáp án theo từng phiên làm bài. */
	shuffleQuestions: boolean
	shuffleOptions: boolean
	onShuffleQuestionsChange: (value: boolean) => void
	onShuffleOptionsChange: (value: boolean) => void
}

/** Khoảng độ khó mặc định theo từng mức độ nhận thức. */
const DEFAULT_DIFFICULTY_RANGE: Record<CognitiveLevel, [number, number]> = {
	REMEMBER: [1, 3],
	UNDERSTAND: [3, 5],
	APPLY: [5, 7],
	ANALYZE: [7, 10]
}

/**
 * Bảng ma trận đề: phân bổ số câu theo mức độ nhận thức (Bloom) × khoảng độ khó.
 * Dùng chung cho RandomExamModal và GenerateQuestionsModal.
 */
export const BlueprintMatrixEditor: React.FC<BlueprintMatrixEditorProps> = ({
	items,
	onChange,
	totalQuestions,
	levelStats,
	shuffleQuestions,
	shuffleOptions,
	onShuffleQuestionsChange,
	onShuffleOptionsChange
}) => {
	const [expanded, setExpanded] = useState(true)

	const totalAllocated = useMemo(
		() => items.reduce((sum, item) => sum + (item.questionCount || 0), 0),
		[items]
	)

	const availableCount = useMemo(() => {
		const map = new Map<CognitiveLevel, number>()
		levelStats?.forEach(stat => map.set(stat.code, stat.questionCount))
		return map
	}, [levelStats])

	const updateItem = (index: number, patch: Partial<BlueprintItem>) => {
		onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)))
	}

	const removeItem = (index: number) => {
		onChange(items.filter((_, i) => i !== index))
	}

	const addItem = (cognitiveLevel: CognitiveLevel) => {
		const [min, max] = DEFAULT_DIFFICULTY_RANGE[cognitiveLevel]
		onChange([
			...items,
			{
				cognitiveLevel,
				difficultyMin: min,
				difficultyMax: max,
				questionCount: 1
			}
		])
	}

	/** Chuẩn hóa ma trận: mỗi mức nhận thức một ô, độ khó phủ kín 1-10. */
	const normalizeToSingleRow = () => {
		const next: BlueprintItem[] = COGNITIVE_LEVEL_ORDER.map(level => {
			const existing = items.find(item => item.cognitiveLevel === level)
			const [min, max] = DEFAULT_DIFFICULTY_RANGE[level]
			return existing
				? { ...existing, difficultyMin: min, difficultyMax: max }
				: { cognitiveLevel: level, difficultyMin: min, difficultyMax: max, questionCount: 0 }
		})
		onChange(next)
	}

	/** Chia đều tổng số câu cho các mức nhận thức theo tỉ lệ 40/30/20/10. */
	const distributeEvenly = () => {
		const weights: Record<CognitiveLevel, number> = {
			REMEMBER: 0.4,
			UNDERSTAND: 0.3,
			APPLY: 0.2,
			ANALYZE: 0.1
		}
		let assigned = 0
		const next: BlueprintItem[] = COGNITIVE_LEVEL_ORDER.map((level, index) => {
			const [min, max] = DEFAULT_DIFFICULTY_RANGE[level]
			const isLast = index === COGNITIVE_LEVEL_ORDER.length - 1
			const count = isLast
				? Math.max(0, totalQuestions - assigned)
				: Math.round(totalQuestions * weights[level])
			assigned += count
			return { cognitiveLevel: level, difficultyMin: min, difficultyMax: max, questionCount: count }
		})
		onChange(next)
	}

	return (
		<div className="blueprint-editor">
			<div style={{
				display: 'flex',
				alignItems: 'center',
				justifyContent: 'space-between',
				gap: '8px',
				flexWrap: 'wrap',
				marginBottom: '12px'
			}}>
				<label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
					<input
						type="checkbox"
						checked={expanded}
						onChange={(e) => setExpanded(e.target.checked)}
						style={{ cursor: 'pointer', width: '16px', height: '16px' }}
					/>
					<span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 500 }}>
						<Brain size={16} />
						Sinh đề theo ma trận mức độ nhận thức (Bloom)
					</span>
				</label>
				{expanded && (
					<div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
						<button type="button" className="btn btn-secondary btn-sm" onClick={distributeEvenly}>
							Chia đều {totalQuestions} câu
						</button>
						<button type="button" className="btn btn-secondary btn-sm" onClick={normalizeToSingleRow}>
							Chuẩn hóa độ khó
						</button>
					</div>
				)}
			</div>

			{expanded && (
				<>
					<div style={{
						padding: '12px',
						background: 'var(--muted)',
						borderRadius: 'var(--radius-md)',
						marginBottom: '12px',
						display: 'flex',
						alignItems: 'center',
						gap: '8px',
						fontSize: '13px'
					}}
					>
						<Info size={16} />
						<span>
							Tổng phân bổ: <strong>{totalAllocated}</strong> / {totalQuestions} câu
						</span>
						{totalAllocated !== totalQuestions && (
							<span style={{ marginLeft: 'auto', color: 'var(--warning)' }}>
								{/* eslint-disable-next-line react/no-unescaped-entities */}
								Chênh lệch {Math.abs(totalAllocated - totalQuestions)} câu
							</span>
						)}
					</div>

					<div style={{
						border: '1px solid var(--border)',
						borderRadius: 'var(--radius-md)',
						overflow: 'hidden',
						marginBottom: '12px'
					}}>
						<table className="report-table" style={{ width: '100%' }}>
							<thead>
								<tr>
									<th>Mức độ nhận thức</th>
									<th>Độ khó từ</th>
									<th>Độ khó đến</th>
									<th>Số câu</th>
									<th>Có sẵn</th>
									<th />
								</tr>
							</thead>
							<tbody>
								{items.map((item, index) => {
									const available = availableCount.get(item.cognitiveLevel)
									const insufficient = available !== undefined && item.questionCount > available
									return (
										<tr key={`${item.cognitiveLevel}-${index}`}>
											<td>
												<select
													className="form-select"
													value={item.cognitiveLevel}
													onChange={(e) => updateItem(index, {
														cognitiveLevel: e.target.value as CognitiveLevel
													})}
												>
													{COGNITIVE_LEVEL_ORDER.map(level => (
														<option key={level} value={level}>{COGNITIVE_LEVEL_LABELS[level]}</option>
													))}
												</select>
											</td>
											<td>
												<input
													type="number"
													className="form-input"
													min={1}
													max={10}
													value={item.difficultyMin}
													onChange={(e) => updateItem(index, {
														difficultyMin: Math.min(10, Math.max(1, parseInt(e.target.value) || 1))
													})}
												/>
											</td>
											<td>
												<input
													type="number"
													className="form-input"
													min={1}
													max={10}
													value={item.difficultyMax}
													onChange={(e) => updateItem(index, {
														difficultyMax: Math.min(10, Math.max(1, parseInt(e.target.value) || 1))
													})}
												/>
											</td>
											<td>
												<input
													type="number"
													className="form-input"
													min={0}
													value={item.questionCount}
													onChange={(e) => updateItem(index, {
														questionCount: Math.max(0, parseInt(e.target.value) || 0)
													})}
													style={insufficient ? { borderColor: 'var(--danger)' } : undefined}
												/>
											</td>
											<td style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>
												{available !== undefined ? `${available} câu` : '-'}
												{insufficient && (
													<div style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '4px' }}>
														<AlertTriangle size={12} />
														Thiếu câu
													</div>
												)}
											</td>
											<td>
												<button
													type="button"
													className="btn btn-secondary btn-sm"
													onClick={() => removeItem(index)}
													title="Xoá ô"
												>
													<Trash2 size={14} />
												</button>
											</td>
										</tr>
									)
								})}
								{items.length === 0 && (
									<tr>
										<td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted-foreground)', padding: '20px' }}>
											Chưa có ô nào. Thêm ô hoặc bấm “Chia đều”.
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>

					<div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
						{COGNITIVE_LEVEL_ORDER
							.filter(level => !items.some(item => item.cognitiveLevel === level))
							.map(level => (
								<button
									key={level}
									type="button"
									className="btn btn-secondary btn-sm"
									onClick={() => addItem(level)}
								>
									<Plus size={14} />
									{COGNITIVE_LEVEL_LABELS[level]}
								</button>
							))}
					</div>

					<div style={{
						display: 'grid',
						gridTemplateColumns: '1fr 1fr',
						gap: '12px',
						padding: '12px',
						background: 'var(--muted)',
						borderRadius: 'var(--radius-md)',
						marginBottom: '12px'
					}}>
						<label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
							<input
								type="checkbox"
								checked={shuffleQuestions}
								onChange={(e) => onShuffleQuestionsChange(e.target.checked)}
								style={{ cursor: 'pointer', width: '16px', height: '16px' }}
							/>
							<span style={{ fontSize: '13px' }}>Xáo trộn thứ tự câu hỏi theo phiên</span>
						</label>
						<label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
							<input
								type="checkbox"
								checked={shuffleOptions}
								onChange={(e) => onShuffleOptionsChange(e.target.checked)}
								style={{ cursor: 'pointer', width: '16px', height: '16px' }}
							/>
							<span style={{ fontSize: '13px' }}>Xáo trộn thứ tự đáp án theo phiên</span>
						</label>
					</div>

					<div style={{
						padding: '12px',
						background: 'var(--accent)',
						color: 'var(--accent-foreground)',
						borderRadius: 'var(--radius-md)',
						fontSize: '13px',
						lineHeight: '1.6'
					}}>
						<strong style={{ display: 'block', marginBottom: '4px' }}>Ma trận Bloom:</strong>
						Mỗi ô là một mức độ nhận thức × khoảng độ khó. Hệ thống chọn đúng số câu cho
						mỗi ô; nếu ngân hàng câu hỏi không đủ ở một ô, hệ thống lấy tối đa số có sẵn
						và báo thiếu trong kết quả sinh đề.
					</div>
				</>
			)}
		</div>
	)
}

export default BlueprintMatrixEditor
