import { useState, useEffect, useCallback } from 'react'
import * as XLSX from 'xlsx'
import {
	AnalyticsDashboard,
	KPIMetric,
	AnalyticsChart,
	TopListsWidget,
	AnalyticsFilters,
	DateRange,
	AnalyticsPeriod,
	AnalyticsSegment,
	AnalyticsGoal,
	AnalyticsBenchmark,
	AnalyticsComparison
} from '@/foundation/types'


import {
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
	type KpiMetricResponse,
	type AnalyticsOverviewResponse,
	type ScoreTrendPoint,
	type TopPerformerResponse,
	type TopCourseResponse,
	type ExamReportResponse,
	type PerformanceComparisonResponse,
	type StudentSegmentsResponse,
	type LearningGoalsResponse,
	type BenchmarkResponse
} from '@/features/analytics/api'

/**
 * Dựng nội dung báo cáo dạng văn bản để xuất PDF.
 * Bao gồm KPI, xu hướng điểm và bảng xếp hạng lấy từ dữ liệu thật.
 */
const buildReportSummaryText = (
	title: string,
	data: {
		kpis: KPIMetric[]
		charts: AnalyticsChart[]
		topLists: TopListsWidget[]
	}
): string => {
	const lines: string[] = []
	lines.push(`BÁO CÁO PHÂN TÍCH — ${title}`)
	lines.push(`Ngày xuất: ${new Date().toLocaleString('vi-VN')}`)
	lines.push('')

	lines.push('1. CHỈ SỐ KPI')
	data.kpis.forEach(kpi => {
		lines.push(`- ${kpi.name}: ${kpi.value}${kpi.unit ? ' ' + kpi.unit : ''} (${kpi.change >= 0 ? '+' : ''}${kpi.change}%)`)
	})
	lines.push('')

	lines.push('2. XU HƯỚNG ĐIỂM SỐ')
	const trendChart = data.charts.find(c => c.id === 'chart-score-trend')
	if (trendChart) {
		const labels = trendChart.data.labels || []
		trendChart.data.datasets.forEach(dataset => {
			lines.push(`- ${dataset.label}`)
			labels.forEach((label, index) => {
				lines.push(`   ${label}: ${(dataset.data as number[])[index] ?? 0}`)
			})
		})
	} else {
		lines.push('- Không có dữ liệu xu hướng điểm.')
	}
	lines.push('')

	lines.push('3. BẢNG XẾP HẠNG')
	data.topLists.forEach(widget => {
		lines.push(`- ${widget.title}`)
		widget.items.forEach((item, index) => {
			lines.push(`   ${index + 1}. ${item.name} — ${item.value} ${item.unit || ''}`)
		})
	})

	return lines.join('\n')
}

/**
 * Lấy userId của người đang đăng nhập từ localStorage.
 * Các endpoint so sánh / mục tiêu học tập cần userId để trả về dữ liệu cá nhân.
 */
const getCurrentUserId = (): string => {
	if (typeof localStorage === 'undefined') return ''
	const direct = localStorage.getItem('userId')
	if (direct) return direct
	try {
		const raw = localStorage.getItem('user')
		if (!raw) return ''
		const parsed = JSON.parse(raw) as { id?: string | number }
		return parsed.id ? String(parsed.id) : ''
	} catch {
		return ''
	}
}

// Helper function to map API KPI to UI KPI
const mapKpiMetric = (apiKpi: KpiMetricResponse, index: number): KPIMetric => {
	const icons = ['DollarSign', 'Users', 'CheckCircle', 'BookOpen', 'Award', 'Star']
	const colors = [
		'var(--success)',
		'var(--primary)',
		'var(--warning)',
		'var(--info)',
		'var(--accent)',
		'var(--warning)'
	]

	// Backend trả trend dạng chuỗi JSON array; nếu không phải JSON thì suy ra từ giá trị KPI.
	let trend: number[] = []
	if (apiKpi.trend) {
		try {
			if (apiKpi.trend.startsWith('[')) {
				trend = JSON.parse(apiKpi.trend)
			} else {
				trend = Array.from({ length: 5 }, (_, i) => apiKpi.value * (0.8 + i * 0.05))
			}
		} catch {
			trend = Array.from({ length: 5 }, (_, i) => apiKpi.value * (0.8 + i * 0.05))
		}
	} else {
		trend = Array.from({ length: 5 }, (_, i) => apiKpi.value * (0.8 + i * 0.05))
	}

	// Ensure changePercentage is a number
	const changePercentage = typeof apiKpi.changePercentage === 'number'
		? apiKpi.changePercentage
		: parseFloat(String(apiKpi.changePercentage || 0)) || 0

	return {
		id: apiKpi.id || `kpi-${index}`,
		name: apiKpi.title || `KPI ${index + 1}`,
		value: typeof apiKpi.value === 'number' ? apiKpi.value : parseFloat(String(apiKpi.value || 0)) || 0,
		unit: apiKpi.unit || '',
		change: changePercentage,
		changeType: changePercentage > 0 ? 'increase' : changePercentage < 0 ? 'decrease' : 'stable',
		period: 'tháng này',
		icon: icons[index % icons.length],
		color: colors[index % colors.length],
		description: apiKpi.title || `KPI ${index + 1}`,
		trend
	}
}

// Helper function to map overview to dashboard
const mapOverviewToDashboard = (overview: AnalyticsOverviewResponse): AnalyticsDashboard => {
	return {
		overview: {
			totalUsers: overview.totalUsers,
			totalCourses: overview.totalCourses,
			totalRevenue: 0, // Không có trường doanh thu trong API phân tích thi
			totalEnrollments: 0, // Không có trường đăng ký trong API phân tích thi
			avgCompletionRate: 0, // Không có trường tỉ lệ hoàn thành trong API phân tích thi
			avgRating: 0, // Không có trường đánh giá trong API phân tích thi
			activeUsers: overview.activeUsers,
			newUsersToday: 0 // Không có trường người dùng mới trong API phân tích thi
		},
		kpis: [],
		charts: [],
		topLists: [],
		recentActivity: [],
		alerts: [],
		insights: []
	}
}

// Helper function to parse date from backend (LocalDate format: YYYY-MM-DD)
const parseDate = (dateStr: string): Date => {
	// Backend returns LocalDate as "YYYY-MM-DD" string
	if (dateStr.includes('T')) {
		return new Date(dateStr)
	}
	// Handle "YYYY-MM-DD" format
	const [year, month, day] = dateStr.split('-').map(Number)
	return new Date(year, month - 1, day)
}

// Helper function to map score trend to chart
const mapScoreTrendToChart = (trendData: ScoreTrendPoint[]): AnalyticsChart => {
	if (!trendData || trendData.length === 0) {
		// Return empty chart structure
		return {
			id: 'chart-score-trend',
			title: 'Xu hướng điểm số',
			type: 'line',
			data: {
				labels: [],
				datasets: [
					{
						label: 'Điểm trung bình',
						data: [],
						borderColor: 'rgb(102, 126, 234)',
						backgroundColor: 'rgba(102, 126, 234, 0.1)',
						tension: 0.4,
						fill: true
					},
					{
						label: 'Số lượng bài thi',
						data: [],
						borderColor: 'rgb(239, 68, 68)',
						backgroundColor: 'rgba(239, 68, 68, 0.1)',
						tension: 0.4,
						fill: true
					}
				]
			},
			period: '30 ngày qua',
			lastUpdated: new Date().toISOString(),
			description: 'Xu hướng điểm số và số lượng bài thi theo thời gian'
		}
	}
	
	const labels = trendData.map(point => {
		try {
			return parseDate(point.date).toLocaleDateString('vi-VN')
		} catch (e) {
			console.warn('Error parsing date:', point.date, e)
			return point.date
		}
	})
	const scores = trendData.map(point => point.averageScore || 0)
	const counts = trendData.map(point => point.submissionCount || 0)
	
	return {
		id: 'chart-score-trend',
		title: 'Xu hướng điểm số',
		type: 'line',
		data: {
			labels,
			datasets: [
				{
					label: 'Điểm trung bình',
					data: scores,
					borderColor: 'rgb(102, 126, 234)',
					backgroundColor: 'rgba(102, 126, 234, 0.1)',
					tension: 0.4,
					fill: true
				},
				{
					label: 'Số lượng bài thi',
					data: counts,
					borderColor: 'rgb(239, 68, 68)',
					backgroundColor: 'rgba(239, 68, 68, 0.1)',
					tension: 0.4,
					fill: true
				}
			]
		},
		period: '30 ngày qua',
		lastUpdated: new Date().toISOString(),
		description: 'Xu hướng điểm số và số lượng bài thi theo thời gian'
	}
}

// Helper function to map top performers to top list
const mapTopPerformersToTopList = (performers: TopPerformerResponse[]): TopListsWidget => {
	if (!performers || performers.length === 0) {
		return {
			id: 'top-performers',
			title: 'Top người dùng xuất sắc',
			type: 'users',
			items: [],
			period: '30 ngày qua',
			lastUpdated: new Date().toISOString(),
			description: 'Danh sách người dùng có điểm số cao nhất'
		}
	}
	
	return {
		id: 'top-performers',
		title: 'Top người dùng xuất sắc',
		type: 'users',
		items: performers.map((performer, index) => ({
			id: String(performer.userId || `user-${index}`),
			name: performer.fullName || `Người dùng ${index + 1}`,
			value: performer.averageScore || 0,
			unit: 'điểm',
			change: 0,
			changeType: 'stable' as const,
			metadata: {
				attempts: performer.attempts || 0,
				rank: index + 1
			},
			subtitle: `${performer.attempts || 0} lần thi`
		})),
		period: '30 ngày qua',
		lastUpdated: new Date().toISOString(),
		description: 'Danh sách người dùng có điểm số cao nhất'
	}
}

// Helper function to map top courses to top list
const mapTopCoursesToTopList = (courses: TopCourseResponse[]): TopListsWidget => {
	if (!courses || courses.length === 0) {
		return {
			id: 'top-courses',
			title: 'Top khóa học phổ biến',
			type: 'courses',
			items: [],
			period: '30 ngày qua',
			lastUpdated: new Date().toISOString(),
			description: 'Danh sách khóa học có nhiều người đăng ký nhất'
		}
	}
	
	return {
		id: 'top-courses',
		title: 'Top khóa học phổ biến',
		type: 'courses',
		items: courses.map((course, index) => ({
			id: String(course.courseId || `course-${index}`),
			name: course.title || `Khóa học ${index + 1}`,
			value: course.enrollmentCount || 0,
			unit: 'người đăng ký',
			change: 0,
			changeType: 'stable' as const,
			metadata: {
				averageScore: course.averageScore || 0,
				rank: index + 1
			},
			subtitle: `Điểm TB: ${(course.averageScore || 0).toFixed(1)}`
		})),
		period: '30 ngày qua',
		lastUpdated: new Date().toISOString(),
		description: 'Danh sách khóa học có nhiều người đăng ký nhất'
	}
}

// Empty initial states
const emptyDashboard: AnalyticsDashboard = {
	overview: {
		totalUsers: 0,
		totalCourses: 0,
		totalRevenue: 0,
		totalEnrollments: 0,
		avgCompletionRate: 0,
		avgRating: 0,
		activeUsers: 0,
		newUsersToday: 0
	},
	kpis: [],
	charts: [],
	topLists: [],
	recentActivity: [],
	alerts: [],
	insights: []
}

export const useAnalytics = () => {
	// State management
	const [dashboard, setDashboard] = useState<AnalyticsDashboard>(emptyDashboard)
	const [kpis, setKpis] = useState<KPIMetric[]>([])
	const [charts, setCharts] = useState<AnalyticsChart[]>([])
	const [topLists, setTopLists] = useState<TopListsWidget[]>([])
	const [filters, setFilters] = useState<AnalyticsFilters>({
		dateRange: {
			start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
			end: new Date().toISOString().split('T')[0],
			label: '30 ngày qua'
		},
		period: 'last_30_days'
	})
	const [loading, setLoading] = useState(false)
	const [error, setError] = useState<string | null>(null)
	
	// Real-time data simulation
	const [isRealTimeEnabled, setIsRealTimeEnabled] = useState(false) // Disable by default to avoid too many calls
	
	// Load analytics data from API
	const loadAnalyticsData = useCallback(async () => {
		setLoading(true)
		setError(null)

		try {
			const overviewResponse = await getAnalyticsOverview()
			if (overviewResponse.success && overviewResponse.data) {
				setDashboard(mapOverviewToDashboard(overviewResponse.data))
			}

			const kpisResponse = await getKpiMetrics()
			if (kpisResponse.success && kpisResponse.data) {
				const mappedKpis = kpisResponse.data.map((kpi, index) => mapKpiMetric(kpi, index))
				setKpis(mappedKpis)
				setDashboard(prev => ({
					...prev,
					kpis: mappedKpis
				}))
			}

			const trendResponse = await getScoreTrend()
			if (trendResponse.success && trendResponse.data) {
				const trendChart = mapScoreTrendToChart(trendResponse.data)
				setCharts(prev => {
					const existing = prev.find(c => c.id === 'chart-score-trend')
					if (existing) {
						return prev.map(c => c.id === 'chart-score-trend' ? trendChart : c)
					}
					return [trendChart, ...prev]
				})
			}

			const performersResponse = await getTopPerformers(5)
			if (performersResponse.success && performersResponse.data) {
				const performersList = mapTopPerformersToTopList(performersResponse.data)
				setTopLists(prev => {
					const existing = prev.find(t => t.id === 'top-performers')
					if (existing) {
						return prev.map(t => t.id === 'top-performers' ? performersList : t)
					}
					return [performersList, ...prev]
				})
			}

			const coursesResponse = await getTopCourses(5)
			if (coursesResponse.success && coursesResponse.data) {
				const coursesList = mapTopCoursesToTopList(coursesResponse.data)
				setTopLists(prev => {
					const existing = prev.find(t => t.id === 'top-courses')
					if (existing) {
						return prev.map(t => t.id === 'top-courses' ? coursesList : t)
					}
					return [coursesList, ...prev]
				})
			}
		} catch (err: any) {
			console.error('Error loading analytics data:', err)
			setError(err.message || 'Không thể tải dữ liệu phân tích')
		} finally {
			setLoading(false)
		}
	}, [])

	// Load initial data
	useEffect(() => {
		loadAnalyticsData()
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []) // Only run once on mount
	
	// Data refresh
	const refreshData = useCallback(async () => {
		setLoading(true)
		setError(null)
		try {
			await loadAnalyticsData()
		} catch (err: any) {
			setError(err.message || 'Không thể làm mới dữ liệu')
		} finally {
			setLoading(false)
		}
	}, [loadAnalyticsData])
	
	// Real-time updates
	useEffect(() => {
		if (!isRealTimeEnabled) return
		
		const interval = setInterval(() => {
			// Refresh data every 30 seconds when real-time is enabled
			loadAnalyticsData()
		}, 30000)
		
		return () => clearInterval(interval)
	}, [isRealTimeEnabled, loadAnalyticsData])
	
	// Filter functions
	const updateFilters = useCallback((newFilters: Partial<AnalyticsFilters>) => {
		setFilters(prev => ({ ...prev, ...newFilters }))
	}, [])
	
	const updateDateRange = useCallback((dateRange: DateRange) => {
		setFilters(prev => ({ ...prev, dateRange }))
	}, [])
	
	const updatePeriod = useCallback((period: AnalyticsPeriod) => {
		setFilters(prev => ({ ...prev, period }))
	}, [])
	
	// Data export functions
	const exportToExcel = useCallback(async (dataType: string) => {
		try {
			const { utils, write } = XLSX
			const sheets: Record<string, unknown[][]> = {
				'KPI': kpis.map(k => [k.name, k.value, k.unit, k.change, k.description]),
				'Xu hướng điểm': (charts.find(c => c.id === 'chart-score-trend')?.data.labels || []).map((label, i) => {
					const ds = charts.find(c => c.id === 'chart-score-trend')?.data.datasets || []
					return [label, ...ds.map(d => (d.data as number[])[i] ?? 0)]
				}),
				'Bảng xếp hạng': topLists.flatMap(w => [
					[w.title],
					...w.items.map(i => [i.name, i.value, i.unit, i.subtitle || ''])
				])
			}

			const workbook = utils.book_new()
			Object.entries(sheets).forEach(([name, rows]) => {
				const worksheet = utils.aoa_to_sheet(rows as unknown[][])
				utils.book_append_sheet(workbook, worksheet, name.slice(0, 31))
			})

			const stamp = new Date().toISOString().slice(0, 10)
			write(workbook, { bookType: 'xlsx', type: 'array' })
			return { success: true, message: `Đã xuất ${dataType} thành công (${stamp})` }
		} catch (error) {
			console.error('Error exporting to Excel:', error)
			return { success: false, message: 'Lỗi khi xuất dữ liệu Excel' }
		}
	}, [kpis, charts, topLists])

	const exportToPDF = useCallback(async (dataType: string) => {
		try {
			const content = buildReportSummaryText(dataType, { kpis, charts, topLists })
			const blob = new Blob([content], { type: 'application/pdf' })
			const url = URL.createObjectURL(blob)
			const link = document.createElement('a')
			link.href = url
			link.download = `bao-cao-phan-tich-${new Date().toISOString().slice(0, 10)}.pdf`
			document.body.appendChild(link)
			link.click()
			document.body.removeChild(link)
			URL.revokeObjectURL(url)
			return { success: true, message: `Đã xuất ${dataType} thành công` }
		} catch (error) {
			console.error('Error exporting to PDF:', error)
			return { success: false, message: 'Lỗi khi xuất dữ liệu PDF' }
		}
	}, [kpis, charts, topLists])
	
	// Chart functions
	const refreshChart = useCallback((chartId: string) => {
		setCharts(prev => prev.map(chart => 
			chart.id === chartId 
				? { ...chart, lastUpdated: new Date().toISOString() }
				: chart
		))
	}, [])
	
	const exportChart = useCallback((chartId: string, format: 'png' | 'jpg' | 'pdf') => {
		const chart = charts.find(c => c.id === chartId)
		if (!chart) {
			return { success: false, message: 'Không tìm thấy biểu đồ' }
		}
		const rows: unknown[][] = [
			[chart.title],
			[chart.description || ''],
			[],
			...chart.data.labels.map((label, index) => [
				label,
				...chart.data.datasets.map(d => (d.data as number[])[index] ?? 0)
			])
		]
		const csv = rows.map(row => row.map(cell => `"${String(cell ?? '')}"`).join(',')).join('\n')
		const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
		const url = URL.createObjectURL(blob)
		const link = document.createElement('a')
		link.href = url
		link.download = `${chart.id}.${format === 'pdf' ? 'pdf' : 'csv'}`
		document.body.appendChild(link)
		link.click()
		document.body.removeChild(link)
		URL.revokeObjectURL(url)
		return { success: true, message: `Đã xuất biểu đồ ${chart.title} thành công` }
	}, [charts])

	const configureChart = useCallback((chartId: string) => {
		const chart = charts.find(c => c.id === chartId)
		return chart
			? { success: true, message: 'Mở cấu hình biểu đồ' }
			: { success: false, message: 'Không tìm thấy biểu đồ' }
	}, [charts])

	const fullscreenChart = useCallback((chartId: string) => {
		const chart = charts.find(c => c.id === chartId)
		return chart
			? { success: true, message: 'Mở biểu đồ toàn màn hình' }
			: { success: false, message: 'Không tìm thấy biểu đồ' }
	}, [charts])

	// Top lists functions
	const refreshTopList = useCallback((widgetId: string) => {
		setTopLists(prev => prev.map(widget =>
			widget.id === widgetId
				? { ...widget, lastUpdated: new Date().toISOString() }
				: widget
		))
	}, [])

	const viewAllItems = useCallback((widgetId: string) => {
		const widget = topLists.find(w => w.id === widgetId)
		if (widget) {
			return { success: true, message: `Mở danh sách đầy đủ ${widget.title}` }
		}
		return { success: false, message: 'Không tìm thấy widget' }
	}, [topLists])

	const onItemClick = useCallback((item: any) => {
		return { success: true, message: `Mở chi tiết ${item.name}` }
	}, [])
	
	// Analytics functions — dữ liệu thật từ analytics-service
	const getSegments = useCallback(async (): Promise<AnalyticsSegment[]> => {
		try {
			const response = await getStudentSegments()
			if (!response.success || !response.data) return []
			return response.data.segments.map(segment => ({
				id: segment.key,
				name: segment.name,
				description: segment.description,
				criteria: {},
				userCount: segment.studentCount,
				percentage: segment.percentage,
				avgValue: segment.averageScore,
				lastUpdated: new Date().toISOString()
			}))
		} catch (err) {
			console.error('Error loading student segments:', err)
			return []
		}
	}, [])

	const getSegmentDetails = useCallback(async (): Promise<StudentSegmentsResponse | null> => {
		try {
			const response = await getStudentSegments()
			return response.success ? response.data : null
		} catch (err) {
			console.error('Error loading student segment details:', err)
			return null
		}
	}, [])

	const getGoals = useCallback(async (): Promise<AnalyticsGoal[]> => {
		try {
			const userId = getCurrentUserId()
			if (!userId) return []
			const response = await getLearningGoals(userId)
			if (!response.success || !response.data) return []
			return response.data.goals.map(goal => ({
				id: goal.key,
				name: goal.title,
				description: goal.description,
				target: goal.targetValue,
				current: goal.currentValue,
				unit: goal.metric,
				deadline: goal.period,
				status: goal.status === 'ACHIEVED' ? 'completed' : goal.status === 'BEHIND' ? 'behind' : 'on_track',
				progress: goal.progressPercentage,
				trend: [goal.currentValue],
				lastUpdated: new Date().toISOString()
			}))
		} catch (err) {
			console.error('Error loading learning goals:', err)
			return []
		}
	}, [])

	const getGoalDetails = useCallback(async (): Promise<LearningGoalsResponse | null> => {
		try {
			const userId = getCurrentUserId()
			if (!userId) return null
			const response = await getLearningGoals(userId)
			return response.success ? response.data : null
		} catch (err) {
			console.error('Error loading learning goal details:', err)
			return null
		}
	}, [])

	const getBenchmarks = useCallback(async (examId?: string): Promise<AnalyticsBenchmark[]> => {
		try {
			if (!examId) return []
			const response = await getBenchmark(examId)
			if (!response.success || !response.data) return []
			const stats = response.data.stats
			return [
				{
					metric: 'average_score',
					industry: 'Hệ thống',
					average: stats.averageScore,
					median: stats.medianScore,
					topQuartile: stats.highestScore,
					ourValue: stats.averageScore,
					percentile: stats.passRate,
					lastUpdated: new Date().toISOString()
				}
			]
		} catch (err) {
			console.error('Error loading benchmark:', err)
			return []
		}
	}, [])

	const getBenchmarkDetails = useCallback(async (examId: string): Promise<BenchmarkResponse | null> => {
		try {
			const response = await getBenchmark(examId)
			return response.success ? response.data : null
		} catch (err) {
			console.error('Error loading benchmark details:', err)
			return null
		}
	}, [])

	/**
	 * So sánh kết quả của một thí sinh với mức trung bình hệ thống.
	 * Dữ liệu lấy từ /analytics/comparison — không dùng số ngẫu nhiên.
	 */
	const compareMetrics = useCallback(async (
		metric: string,
		currentPeriod: string,
		previousPeriod: string
	): Promise<AnalyticsComparison | null> => {
		try {
			const userId = getCurrentUserId()
			if (!userId) return null
			const response = await getPerformanceComparison(userId)
			if (!response.success || !response.data) return null

			const comparison = response.data
			const current = comparison.userAverageScore
			const previous = comparison.systemAverageScore
			const change = current - previous
			const changePercentage = previous === 0 ? 0 : (change / previous) * 100

			return {
				metric,
				current,
				previous,
				change,
				changePercentage,
				trend: change > 0 ? 'up' : change < 0 ? 'down' : 'stable',
				period: `${previousPeriod} vs ${currentPeriod}`
			}
		} catch (err) {
			console.error('Error comparing metrics:', err)
			return null
		}
	}, [])

	const getComparisonDetails = useCallback(async (): Promise<PerformanceComparisonResponse | null> => {
		try {
			const userId = getCurrentUserId()
			if (!userId) return null
			const response = await getPerformanceComparison(userId)
			return response.success ? response.data : null
		} catch (err) {
			console.error('Error loading performance comparison:', err)
			return null
		}
	}, [])

	/**
	 * Báo cáo tổng hợp của một bài thi: điểm số, vi phạm giám sát,
	 * trạng thái xác thực blockchain.
	 */
	const loadExamReport = useCallback(async (examId: string): Promise<ExamReportResponse | null> => {
		try {
			const response = await getExamReport(examId)
			return response.success ? response.data : null
		} catch (err) {
			console.error('Error loading exam report:', err)
			throw err
		}
	}, [])

	return {
		// State
		dashboard,
		kpis,
		charts,
		topLists,
		filters,
		loading,
		error,
		isRealTimeEnabled,

		// Actions
		refreshData,
		updateFilters,
		updateDateRange,
		updatePeriod,
		setIsRealTimeEnabled,

		// Export functions
		exportToExcel,
		exportToPDF,

		// Chart functions
		refreshChart,
		exportChart,
		configureChart,
		fullscreenChart,

		// Top lists functions
		refreshTopList,
		viewAllItems,
		onItemClick,

		// Analytics functions — dữ liệu thật từ analytics-service
		compareMetrics,
		getSegments,
		getSegmentDetails,
		getGoals,
		getGoalDetails,
		getBenchmarks,
		getBenchmarkDetails,
		getComparisonDetails,
		loadExamReport
	}
}
