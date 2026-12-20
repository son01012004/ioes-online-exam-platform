// Analytics API Service
import { analyticsClient } from '@/foundation/api'

export interface ApiResponse<T> { success: boolean; message: string; data: T }
export interface AnalyticsOverviewResponse { totalUsers: number; activeUsers: number; totalCourses: number; totalExams: number; totalExamSubmissions: number; averageScore: number }
export interface KpiMetricResponse { id: string; title: string; value: number; unit: string; changePercentage: number; trend: string }
export interface ScoreTrendPoint { date: string; averageScore: number; submissionCount: number }
export interface TopPerformerResponse { userId: string; fullName: string; averageScore: number; attempts: number }
export interface TopCourseResponse { courseId: string; title: string; enrollmentCount: number; averageScore: number }
export interface ExamResultResponse { id: number; examId: string; submissionId: string; userId: string; score: number; createdAt: string }
export interface CheatingStatsResponse { examId: string; totalSubmissions: number; suspiciousEventsCount: number; eventTypeDistribution: Record<string,number>; cheatingRiskScore: number }
export interface RecommendationResponse { courseId: number; courseTitle: string; reason: string; confidenceScore: number }
export interface DashboardResponse { userId: string; userRole: string; generalStats: Record<string,unknown>; recentExamResults: ExamResultResponse[]; recommendations: RecommendationResponse[] }

// ---------- Báo cáo tổng hợp (/analytics/report) ----------

export interface LevelBreakdownResponse {
	label: string
	count: number
	correctCount: number
	correctRate: number
}

export interface DifficultQuestionResponse {
	questionId: string
	questionText: string
	questionType: string
	difficulty: number | null
	cognitiveLevel: string | null
	answerCount: number
	correctCount: number
	correctRate: number
}

export interface ExamReportSummaryResponse {
	totalAttempts: number
	totalStudents: number
	passedStudents: number
	failedStudents: number
	passRate: number
	averageScore: number
	medianScore: number
	highestScore: number
	lowestScore: number
	averageDurationMinutes: number
	averageCorrectAnswers: number
	averageWrongAnswers: number
}

export interface ExamReportQuestionAnalysisResponse {
	byCognitiveLevel: LevelBreakdownResponse[]
	byDifficulty: LevelBreakdownResponse[]
	byQuestionType: LevelBreakdownResponse[]
	hardestQuestions: DifficultQuestionResponse[]
	totalQuestions: number
	attemptedQuestions: number
}

export interface EventTypeCountResponse {
	eventType: string
	count: number
}

export interface SuspiciousSubmissionResponse {
	submissionId: string
	studentId: string
	severityLevel: string
	highSeverityViolations: number
	autoClosed: boolean
	autoFailReason: string | null
	proctoringEventCount: number
}

export interface ExamReportIntegrityResponse {
	totalSessions: number
	activeSessions: number
	completedSessions: number
	terminatedSessions: number
	autoClosedSessions: number
	totalProctoringEvents: number
	violationRate: number
	eventTypeDistribution: EventTypeCountResponse[]
	suspiciousSubmissions: SuspiciousSubmissionResponse[]
}

export interface BlockchainRecordResponse {
	submissionId: string
	studentId: string
	status: string
	txHash: string | null
	blockNumber: number | null
	resultHash: string | null
	recordedAt: string | null
}

export interface ExamReportBlockchainResponse {
	totalRecords: number
	confirmedRecords: number
	pendingRecords: number
	failedRecords: number
	verificationRate: number
	records: BlockchainRecordResponse[]
}

export interface ExamReportStudentResultResponse {
	submissionId: string
	studentId: string
	studentName: string
	score: number
	percentage: number
	passed: boolean
	correctAnswers: number
	wrongAnswers: number
	totalQuestions: number
	timeSpentSeconds: number | null
	finalSubmission: boolean
	submittedAt: string | null
}

export interface ExamReportResponse {
	examId: string
	examTitle: string
	examStatus: string
	passScore: number
	generatedAt: string
	summary: ExamReportSummaryResponse
	questionAnalysis: ExamReportQuestionAnalysisResponse
	integrity: ExamReportIntegrityResponse
	blockchain: ExamReportBlockchainResponse
	students: ExamReportStudentResultResponse[]
}

// ---------- So sánh hiệu năng (/analytics/comparison) ----------

export interface ExamComparisonResponse {
	examId: string
	examTitle: string
	userAverageScore: number
	systemAverageScore: number
	scoreDifference: number
	userAttempts: number
	totalAttempts: number
}

export interface PerformanceComparisonResponse {
	userId: string
	userName: string
	userAverageScore: number
	systemAverageScore: number
	scoreDifference: number
	percentileRank: number
	performanceTier: string
	totalAttempts: number
	totalStudents: number
	perExam: ExamComparisonResponse[]
}

// ---------- Phân nhóm thí sinh (/analytics/segments) ----------

export interface StudentSegmentResponse {
	key: string
	name: string
	description: string
	studentCount: number
	percentage: number
	averageScore: number
	averageAttempts: number
	studentIds: string[]
}

export interface StudentSegmentsResponse {
	totalStudents: number
	segments: StudentSegmentResponse[]
}

// ---------- Mục tiêu học tập (/analytics/goals) ----------

export interface LearningGoalResponse {
	key: string
	title: string
	description: string
	metric: string
	currentValue: number
	targetValue: number
	progressPercentage: number
	status: string
	period: string
	remaining: number
}

export interface LearningGoalsResponse {
	userId: string
	goals: LearningGoalResponse[]
	summary: {
		totalGoals: number
		achievedGoals: number
		inProgressGoals: number
		overallProgress: number
		generatedAt: string
	}
}

// ---------- Xếp hạng & thống kê (/analytics/benchmarks) ----------

export interface BenchmarkStatsResponse {
	totalAttempts: number
	totalStudents: number
	averageScore: number
	medianScore: number
	highestScore: number
	lowestScore: number
	passRate: number
	standardDeviation: number
	averageDurationMinutes: number
}

export interface BenchmarkEntryResponse {
	rank: number
	userId: string
	userName: string
	score: number
	percentage: number
	passed: boolean
	attempts: number
}

export interface QuestionBenchmarkResponse {
	questionId: string
	questionText: string
	questionType: string
	difficulty: number | null
	cognitiveLevel: string | null
	answerCount: number
	correctCount: number
	correctRate: number
	difficultyClassification: string
}

export interface BenchmarkResponse {
	examId: string
	examTitle: string
	passScore: number
	stats: BenchmarkStatsResponse
	leaderboard: BenchmarkEntryResponse[]
	questionAnalysis: QuestionBenchmarkResponse[]
}

const extractError = (error: unknown): string => {
  if (typeof error === 'object' && error !== null && 'message' in error) return String((error as { message: unknown }).message)
  return 'An error occurred'
}

export async function getAnalyticsOverview(): Promise<ApiResponse<AnalyticsOverviewResponse>> {
  try {
    const response = await analyticsClient.get<ApiResponse<AnalyticsOverviewResponse>>('/overview')
    return response.data
  } catch (error) {
    console.error('Error fetching analytics overview:', error)
    throw new Error(extractError(error) || 'Failed to fetch analytics overview')
  }
}

export async function getKpiMetrics(): Promise<ApiResponse<KpiMetricResponse[]>> {
  try {
    const response = await analyticsClient.get<ApiResponse<KpiMetricResponse[]>>('/kpis')
    return response.data
  } catch (error) {
    console.error('Error fetching KPI metrics:', error)
    throw new Error(extractError(error) || 'Failed to fetch KPI metrics')
  }
}

export async function getScoreTrend(): Promise<ApiResponse<ScoreTrendPoint[]>> {
  try {
    const response = await analyticsClient.get<ApiResponse<ScoreTrendPoint[]>>('/score-trend')
    return response.data
  } catch (error) {
    console.error('Error fetching score trend:', error)
    throw new Error(extractError(error) || 'Failed to fetch score trend')
  }
}

export async function getTopPerformers(limit = 5): Promise<ApiResponse<TopPerformerResponse[]>> {
  try {
    const response = await analyticsClient.get<ApiResponse<TopPerformerResponse[]>>('/top-performers', { params: { limit } })
    return response.data
  } catch (error) {
    console.error('Error fetching top performers:', error)
    throw new Error(extractError(error) || 'Failed to fetch top performers')
  }
}

export async function getTopCourses(limit = 5): Promise<ApiResponse<TopCourseResponse[]>> {
  try {
    const response = await analyticsClient.get<ApiResponse<TopCourseResponse[]>>('/top-courses', { params: { limit } })
    return response.data
  } catch (error) {
    console.error('Error fetching top courses:', error)
    throw new Error(extractError(error) || 'Failed to fetch top courses')
  }
}

/**
 * Báo cáo tổng hợp của một bài thi: kết quả điểm, phân tích câu hỏi,
 * vi phạm giám sát và trạng thái xác thực blockchain.
 */
export async function getExamReport(examId: string): Promise<ApiResponse<ExamReportResponse>> {
  try {
    const response = await analyticsClient.get<ApiResponse<ExamReportResponse>>('/report', { params: { examId } })
    return response.data
  } catch (error) {
    console.error('Error fetching exam report:', error)
    throw new Error(extractError(error) || 'Failed to fetch exam report')
  }
}

export interface AnswerOverlapPair {
  submissionIdA: string
  submissionIdB: string
  studentIdA: string
  studentIdB: string
  sharedQuestions: number
  matchingAnswers: number
  wrongMatchingAnswers: number
  overlapRate: number
  suspicionScore: number
}

export interface AnswerOverlapResponse {
  examId: string
  totalSubmissions: number
  pairs: AnswerOverlapPair[]
}

export interface AnswerOverlapResult {
  payload: ApiResponse<AnswerOverlapResponse>
  cache: 'HIT' | 'MISS' | 'UNKNOWN'
}

/** Trạng thái cache đọc từ header X-Cache; fallback UNKNOWN nếu header bị chặn. */
export async function getAnswerOverlap(
  examId: string,
  options: { minShared?: number; limit?: number } = {}
): Promise<AnswerOverlapResult> {
  try {
    const response = await analyticsClient.get<ApiResponse<AnswerOverlapResponse>>('/answer-overlap', {
      params: { examId, minShared: options.minShared ?? 3, limit: options.limit ?? 20 }
    })
    const raw = String(response.headers?.['x-cache'] ?? response.headers?.['X-Cache'] ?? '').toUpperCase()
    const cache = raw === 'HIT' || raw === 'MISS' ? raw : 'UNKNOWN'
    return { payload: response.data, cache }
  } catch (error) {
    console.error('Error fetching answer overlap:', error)
    throw new Error(extractError(error) || 'Failed to fetch answer overlap')
  }
}

/** So sánh kết quả của một thí sinh với mức trung bình của hệ thống. */
export async function getPerformanceComparison(userId: string): Promise<ApiResponse<PerformanceComparisonResponse>> {
  try {
    const response = await analyticsClient.get<ApiResponse<PerformanceComparisonResponse>>('/comparison', { params: { userId } })
    return response.data
  } catch (error) {
    console.error('Error fetching performance comparison:', error)
    throw new Error(extractError(error) || 'Failed to fetch performance comparison')
  }
}

/** Phân nhóm thí sinh theo hành vi học tập. */
export async function getStudentSegments(): Promise<ApiResponse<StudentSegmentsResponse>> {
  try {
    const response = await analyticsClient.get<ApiResponse<StudentSegmentsResponse>>('/segments')
    return response.data
  } catch (error) {
    console.error('Error fetching student segments:', error)
    throw new Error(extractError(error) || 'Failed to fetch student segments')
  }
}

/** Mục tiêu học tập của một thí sinh và mức độ hoàn thành. */
export async function getLearningGoals(userId: string): Promise<ApiResponse<LearningGoalsResponse>> {
  try {
    const response = await analyticsClient.get<ApiResponse<LearningGoalsResponse>>('/goals', { params: { userId } })
    return response.data
  } catch (error) {
    console.error('Error fetching learning goals:', error)
    throw new Error(extractError(error) || 'Failed to fetch learning goals')
  }
}

/** Xếp hạng và thống kê so sánh của một bài thi. */
export async function getBenchmark(examId: string, limit = 20): Promise<ApiResponse<BenchmarkResponse>> {
  try {
    const response = await analyticsClient.get<ApiResponse<BenchmarkResponse>>('/benchmarks', { params: { examId, limit } })
    return response.data
  } catch (error) {
    console.error('Error fetching benchmark:', error)
    throw new Error(extractError(error) || 'Failed to fetch benchmark')
  }
}

export async function getExamResults(examId?: string, userId?: string): Promise<ApiResponse<ExamResultResponse[]>> {
  try {
    const params: Record<string,string> = {}
    if (examId) params.examId = examId
    if (userId) params.userId = userId
    const response = await analyticsClient.get<ApiResponse<ExamResultResponse[]>>('/exam-results', { params })
    return response.data
  } catch (error) {
    console.error('Error fetching exam results:', error)
    throw new Error(extractError(error) || 'Failed to fetch exam results')
  }
}

export async function getCheatingStats(examId: string): Promise<ApiResponse<CheatingStatsResponse>> {
  try {
    const response = await analyticsClient.get<ApiResponse<CheatingStatsResponse>>('/cheating-stats', { params: { examId } })
    return response.data
  } catch (error) {
    console.error('Error fetching cheating stats:', error)
    throw new Error(extractError(error) || 'Failed to fetch cheating stats')
  }
}

export async function getDashboardData(userId: string): Promise<ApiResponse<DashboardResponse>> {
  try {
    const response = await analyticsClient.get<ApiResponse<DashboardResponse>>('/dashboards', { params: { userId } })
    return response.data
  } catch (error) {
    console.error('Error fetching dashboard data:', error)
    throw new Error(extractError(error) || 'Failed to fetch dashboard data')
  }
}

export async function getRecommendations(userId: string): Promise<ApiResponse<RecommendationResponse[]>> {
  try {
    const response = await analyticsClient.get<ApiResponse<RecommendationResponse[]>>('/recommendations', { params: { userId } })
    return response.data
  } catch (error) {
    console.error('Error fetching recommendations:', error)
    throw new Error(extractError(error) || 'Failed to fetch recommendations')
  }
}

const adminAnalyticsApi = {
  getAnalyticsOverview,
  getKpiMetrics,
  getScoreTrend,
  getTopPerformers,
  getTopCourses,
  getExamReport,
  getPerformanceComparison,
  getStudentSegments,
  getLearningGoals,
  getBenchmark,
  getAnswerOverlap,
  getExamResults,
  getCheatingStats,
  getDashboardData,
  getRecommendations
}
export default adminAnalyticsApi
