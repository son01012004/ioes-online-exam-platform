/**
 * Exam API Service
 *
 * Admin exam management and question operations.
 * Uses centralized examClient from foundation/api.
 */

import { examClient } from '@/foundation/api'

export type ExamStatus =
	| 'DRAFT'
	| 'SCHEDULED'
	| 'PUBLISHED'
	| 'ACTIVE'
	| 'COMPLETED'
	| 'CANCELLED'
export type QuestionType =
	| 'SINGLE_CHOICE'
	| 'MULTIPLE_CHOICE'
	| 'TRUE_FALSE'
	| 'SHORT_ANSWER'
	| 'ESSAY'

/** Tham số query dạng key-value cho các endpoint GET. */
type QueryParams = Record<string, string | number | string[] | undefined>

/** Envelope response chung của backend: `{ data: ... }`. */
interface ApiResponse<T = unknown> {
	data: T
}

/** Shape lỗi trả về từ backend. */
interface ApiError {
	response?: {
		status?: number
		data?: {
			message?: string
			error?: string
		}
	}
}

/** Ép lỗi bắt được về shape ApiError để đọc message. */
const toApiError = (error: unknown): ApiError =>
	error instanceof Error ? (error as ApiError) : ({} as ApiError)

/** Mức độ nhận thức theo thang đo Bloom (rút gọn 4 mức). */
export type CognitiveLevel =
	| 'REMEMBER'
	| 'UNDERSTAND'
	| 'APPLY'
	| 'ANALYZE'

/** Nhãn tiếng Việt của các mức độ nhận thức Bloom. */
export const COGNITIVE_LEVEL_LABELS: Record<CognitiveLevel, string> = {
	REMEMBER: 'Ghi nhớ',
	UNDERSTAND: 'Thông hiểu',
	APPLY: 'Vận dụng',
	ANALYZE: 'Phân tích'
}

/** Thứ tự mức độ nhận thức từ thấp đến cao. */
export const COGNITIVE_LEVEL_ORDER: CognitiveLevel[] = [
	'REMEMBER',
	'UNDERSTAND',
	'APPLY',
	'ANALYZE'
]

/** Thống kê số câu hỏi theo mức độ nhận thức trong ngân hàng. */
export interface CognitiveLevelStat {
	code: CognitiveLevel
	labelVi: string
	order: number
	questionCount: number
}

export interface CognitiveLevelStatsResponse {
	levels: CognitiveLevelStat[]
	totalQuestions: number
}

export interface Exam {
	id: string
	orgId: string
	title: string
	description?: string
	startAt?: string
	endAt?: string
	durationMinutes?: number
	passScore?: number
	maxAttempts?: number
	totalQuestions?: number
	assignedQuestionCount?: number
	createdBy: string
	status: ExamStatus
	createdAt: string
	tags?: string[]
}

export interface EnumOption {
	code: string
	label: string
	labelVi: string
	description?: string
	displayOrder?: number
}

export interface ExamCreationRequest {
	orgId: string
	title: string
	description?: string
	startAt?: string
	endAt?: string
	durationMinutes?: number
	passScore?: number
	maxAttempts?: number
	totalQuestions?: number
	createdBy: string
	tags?: string[]
}

export interface ExamConfigRequest {
	durationMinutes?: number
	passScore?: number
	maxAttempts?: number
}

export interface ExamUpdateRequest {
	title?: string
	description?: string
	startAt?: string
	endAt?: string
	durationMinutes?: number
	passScore?: number
	maxAttempts?: number
	totalQuestions?: number
	tags?: string[]
}

export interface ExamScheduleRequest {
	startAt: string
	endAt: string
	studentIds: string[]
}

export interface Question {
	id: string
	type: QuestionType
	content: string
	difficulty?: number
	/** Mức độ nhận thức theo thang đo Bloom. */
	cognitiveLevel?: CognitiveLevel
	cognitiveLevelLabelVi?: string
	explanation?: string
	score?: number
	text?: string
	tags?: string[]
	createdAt: string
	updatedAt?: string
}

export interface QuestionCreationRequest {
	type: QuestionType
	content: string
	difficulty?: number
	cognitiveLevel?: CognitiveLevel
	explanation?: string
	score?: number
	text?: string
	tags?: string[]
}

export interface QuestionSearchRequest {
	tags?: string[]
	minDifficulty?: number
	maxDifficulty?: number
	cognitiveLevel?: CognitiveLevel
}

/** Một ô của ma trận đề: số câu theo mức độ nhận thức × khoảng độ khó. */
export interface BlueprintItemRequest {
	cognitiveLevel: CognitiveLevel
	difficultyMin: number
	difficultyMax: number
	questionCount: number
}

/** Ma trận đề thi dạng inline gửi lên exam-service. */
export interface BlueprintRequest {
	name?: string
	shuffleQuestions?: boolean
	shuffleOptions?: boolean
	items: BlueprintItemRequest[]
}

export interface GenerateQuestionsRequest {
	count: number
	tags?: string[]
	minDifficulty?: number
	maxDifficulty?: number
	/** Sinh đề theo ma trận Bloom × độ khó. */
	blueprint?: BlueprintRequest
	/** Lưu ma trận vào DB để dùng lại và đối chiếu báo cáo. */
	persistBlueprint?: boolean
}

/** Ma trận đề thi đang active của một đề. */
export interface ExamBlueprintItem {
	cognitiveLevel: CognitiveLevel
	cognitiveLevelLabelVi: string
	difficultyMin: number
	difficultyMax: number
	questionCount: number
	displayOrder: number
}

export interface ExamBlueprint {
	id: string
	examId: string
	name: string
	totalQuestions: number
	shuffleQuestions: boolean
	shuffleOptions: boolean
	items: ExamBlueprintItem[]
}

export interface GeneratedQuestionsResponse {
	questionIds: string[]
	/** Các ô ma trận không đủ câu trong ngân hàng. */
	shortages?: {
		cognitiveLevel: string
		cognitiveLevelLabelVi: string
		difficultyMin: number
		difficultyMax: number
		requested: number
		available: number
	}[]
}

export interface ExamRegistration {
	id: string
	examId: string
	studentId: string
	status: 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED'
	registeredAt: string
}

export const createExam = async (request: ExamCreationRequest): Promise<Exam> => {
	try {
		const response = await examClient.post('/exams', request)
		return (response.data as ApiResponse<Exam>)?.data
	} catch (error: unknown) {
		console.error('Error creating exam:', error)
		throw new Error(toApiError(error).response?.data?.message || 'Failed to create exam')
	}
}

export const getExamById = async (examId: string): Promise<Exam> => {
	try {
		const response = await examClient.get(`/exams/${examId}`)
		return (response.data as ApiResponse<Exam>)?.data
	} catch (error: unknown) {
		console.error('Error getting exam:', error)
		throw new Error(toApiError(error).response?.data?.message || 'Failed to get exam')
	}
}

export const updateExamConfig = async (
	examId: string,
	config: ExamConfigRequest
): Promise<Exam> => {
	try {
		const response = await examClient.put(`/exams/${examId}/config`, config)
		return (response.data as ApiResponse<Exam>)?.data
	} catch (error: unknown) {
		console.error('Error updating exam config:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to update exam config'
		)
	}
}

export const updateExam = async (
	examId: string,
	request: ExamUpdateRequest
): Promise<Exam> => {
	try {
		const response = await examClient.put(`/exams/${examId}`, request)
		return (response.data as ApiResponse<Exam>)?.data
	} catch (error: unknown) {
		console.error('Error updating exam:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to update exam'
		)
	}
}

export const deleteExam = async (examId: string): Promise<void> => {
	try {
		await examClient.delete(`/exams/${examId}`)
	} catch (error: unknown) {
		const status = toApiError(error).response?.status
		const serverMessage =
			toApiError(error).response?.data?.message ||
			toApiError(error).response?.data?.error ||
			toApiError(error).response?.data
		const msg = serverMessage
			? `Failed to delete exam (${status}): ${serverMessage}`
			: `Failed to delete exam (${status || 'unknown'})`
		console.error('Error deleting exam:', { status, serverMessage })
		throw new Error(msg)
	}
}

export const scheduleExam = async (
	examId: string,
	scheduleRequest: ExamScheduleRequest
): Promise<Exam> => {
	try {
		const response = await examClient.post(
			`/exams/${examId}/schedule`,
			scheduleRequest
		)
		return (response.data as ApiResponse<Exam>)?.data
	} catch (error: unknown) {
		console.error('Error scheduling exam:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to schedule exam'
		)
	}
}

export const generateExamQuestions = async (
	examId: string,
	request: GenerateQuestionsRequest
): Promise<GeneratedQuestionsResponse> => {
	try {
		const response = await examClient.post(
			`/exams/${examId}/generate-questions`,
			request
		)
		return (response.data as ApiResponse<GeneratedQuestionsResponse>)?.data
	} catch (error: unknown) {
		console.error('Error generating questions:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to generate questions'
		)
	}
}

/** Lấy ma trận đề thi đang active của một đề. */
export const getExamBlueprint = async (
	examId: string
): Promise<ExamBlueprint | null> => {
	try {
		const response = await examClient.get(`/exams/${examId}/blueprint`)
		const data = (response.data as ApiResponse<ExamBlueprint>)?.data
		return data ?? null
	} catch (error: unknown) {
		console.error('Error getting exam blueprint:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to get exam blueprint'
		)
	}
}

/** Lưu ma trận đề thi (cấu hình trước, sinh câu hỏi sau). */
export const saveExamBlueprint = async (
	examId: string,
	request: BlueprintRequest
): Promise<ExamBlueprint | null> => {
	try {
		const response = await examClient.put(`/exams/${examId}/blueprint`, request)
		return (response.data as ApiResponse<ExamBlueprint>)?.data ?? null
	} catch (error: unknown) {
		console.error('Error saving exam blueprint:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to save exam blueprint'
		)
	}
}

/** Thống kê số câu hỏi theo mức độ nhận thức Bloom trong ngân hàng. */
export const getCognitiveLevelStats = async (): Promise<CognitiveLevelStatsResponse> => {
	try {
		const response = await examClient.get('/questions/cognitive-levels')
		return (response.data as ApiResponse<CognitiveLevelStatsResponse>)?.data as CognitiveLevelStatsResponse
	} catch (error: unknown) {
		console.error('Error getting cognitive level stats:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to get cognitive level stats'
		)
	}
}

export const getExamSchedules = async (
	startDate?: string,
	endDate?: string
): Promise<Exam[]> => {
	try {
		const params: QueryParams = {}
		if (startDate) params.start = startDate
		if (endDate) params.end = endDate
		const response = await examClient.get('/exams/schedules', { params })
		return (response.data as ApiResponse<Exam[]>)?.data || []
	} catch (error: unknown) {
		console.error('Error getting exam schedules:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to get exam schedules'
		)
	}
}

export const createQuestion = async (
	request: QuestionCreationRequest
): Promise<Question> => {
	try {
		const response = await examClient.post('/questions', request)
		return response.data
	} catch (error: unknown) {
		console.error('Error creating question:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to create question'
		)
	}
}

export const deleteQuestion = async (questionId: string): Promise<void> => {
	try {
		await examClient.delete(`/questions/${questionId}`)
	} catch (error: unknown) {
		console.error('Error deleting question:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to delete question'
		)
	}
}

export const searchQuestions = async (
	request?: QuestionSearchRequest
): Promise<Question[]> => {
	try {
		const params: QueryParams = {}
		if (request?.tags && request.tags.length > 0) {
			params.tags = request.tags
		}
		if (request?.minDifficulty !== undefined) {
			params.minDifficulty = request.minDifficulty
		}
		if (request?.maxDifficulty !== undefined) {
			params.maxDifficulty = request.maxDifficulty
		}
		if (request?.cognitiveLevel) {
			params.cognitiveLevel = request.cognitiveLevel
		}
		const response = await examClient.get('/questions', { params })
		return response.data
	} catch (error: unknown) {
		console.error('Error searching questions:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to search questions'
		)
	}
}

export const generateRandomQuestions = async (
	count: number = 10,
	filter?: QuestionSearchRequest
): Promise<GeneratedQuestionsResponse> => {
	try {
		const response = await examClient.post('/questions/generate', filter, {
			params: { count },
		})
		return response.data
	} catch (error: unknown) {
		console.error('Error generating random questions:', error)
		throw new Error(
			toApiError(error).response?.data?.message || 'Failed to generate random questions'
		)
	}
}

const examApi = {
	createExam,
	getExamById,
	updateExamConfig,
	updateExam,
	deleteExam,
	scheduleExam,
	generateExamQuestions,
	getExamSchedules,
	createQuestion,
	deleteQuestion,
	searchQuestions,
	generateRandomQuestions,
}

export { examClient }

export default examApi
