import React, { useState } from 'react'
import {
	PieChart,
	Pie,
	Cell,
	ResponsiveContainer,
	BarChart,
	Bar,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
} from 'recharts'
import { CourseCategoryData } from '@/types/dashboard'
import { BookOpen, Users, DollarSign, TrendingUp } from 'lucide-react'
import '@/features/admin/ui/common/styles/dashboard.scss'

interface CourseCategoryChartProps {
	data: CourseCategoryData[]
	loading?: boolean
}

type ViewMode = 'donut' | 'bar'

const CourseCategoryChart: React.FC<CourseCategoryChartProps> = ({ data, loading = false }) => {
	const [viewMode, setViewMode] = useState<ViewMode>('donut')

	const formatNumber = (num: number) => {
		if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
		if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
		return num.toString()
	}

	const formatCurrency = (amount: number) => {
		if (amount >= 1000000) return `${(amount / 1000000).toFixed(1)}M`
		if (amount >= 1000) return `${(amount / 1000).toFixed(1)}K`
		return amount.toString()
	}

	const totalCourses = data.reduce((sum, item) => sum + item.courses, 0)
	const totalEnrollments = data.reduce((sum, item) => sum + item.enrollments, 0)
	const totalRevenue = data.reduce((sum, item) => sum + item.revenue, 0)

	const sortedData = [...data].sort((a, b) => b.courses - a.courses)

	const pieData = sortedData.map((item, index) => ({
		name: item.category,
		value: item.courses,
		icon: item.icon,
		color: item.color,
		fullData: item,
	}))

	const barData = sortedData.map(item => ({
		name: item.category.length > 12 ? item.category.substring(0, 12) + '...' : item.category,
		courses: item.courses,
		enrollments: item.enrollments,
		revenue: item.revenue / 1000,
		fullName: item.category,
	}))

	if (loading) {
		return (
			<div className="chart-container">
				<div className="chart-header">
					<div className="chart-title-group">
						<div style={{ height: '20px', width: '220px', background: '#f1f5f9', borderRadius: '6px' }}></div>
						<div style={{ height: '14px', width: '260px', background: '#f1f5f9', borderRadius: '6px', marginTop: '4px' }}></div>
					</div>
				</div>
				<div className="chart-content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '280px' }}>
					<div style={{ color: '#94a3b8' }}>Đang tải dữ liệu...</div>
				</div>
			</div>
		)
	}

	const summaryStats = [
		{
			icon: BookOpen,
			iconBg: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
			value: totalCourses.toString(),
			label: 'Tổng khóa học',
			color: '#3b82f6',
		},
		{
			icon: Users,
			iconBg: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
			value: formatNumber(totalEnrollments),
			label: 'Tổng đăng ký',
			color: '#10b981',
		},
		{
			icon: DollarSign,
			iconBg: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
			value: `${formatCurrency(totalRevenue)}`,
			label: 'Tổng doanh thu',
			color: '#f59e0b',
		},
	]

	return (
		<div className="chart-container">
			<div className="chart-header">
				<div className="chart-title-group">
					<div className="chart-title">
						<BookOpen size={18} />
						Phân bổ khóa học theo danh mục
					</div>
					<div className="chart-subtitle">
						Thống kê số lượng khóa học và hiệu suất theo từng danh mục
					</div>
				</div>

				<div className="chart-period-tabs">
					<button
						className={`period-tab ${viewMode === 'donut' ? 'active' : ''}`}
						onClick={() => setViewMode('donut')}
					>
						Biểu đồ tròn
					</button>
					<button
						className={`period-tab ${viewMode === 'bar' ? 'active' : ''}`}
						onClick={() => setViewMode('bar')}
					>
						Biểu đồ cột
					</button>
				</div>
			</div>

			<div className="chart-content">
				{viewMode === 'donut' ? (
					<div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
						<ResponsiveContainer width="50%" height={240}>
							<PieChart>
								<Pie
									data={pieData}
									cx="50%"
									cy="50%"
									innerRadius={55}
									outerRadius={90}
									paddingAngle={3}
									dataKey="value"
									animationBegin={0}
									animationDuration={800}
								>
									{pieData.map((entry, index) => (
										<Cell
											key={`cell-${index}`}
											fill={entry.color}
											stroke="transparent"
											style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.1))' }}
										/>
									))}
								</Pie>
								<Tooltip
									contentStyle={{
										background: 'rgba(255, 255, 255, 0.95)',
										backdropFilter: 'blur(10px)',
										border: '1px solid rgba(255, 255, 255, 0.8)',
										borderRadius: '12px',
										boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
										fontSize: '12px',
									}}
									formatter={(value: number, name: string) => [
										`${value} khóa học`,
										name,
									]}
								/>
							</PieChart>
						</ResponsiveContainer>

						<div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
							{pieData.map((item, index) => (
								<div
									key={index}
									style={{
										display: 'flex',
										alignItems: 'center',
										gap: '10px',
										padding: '8px 12px',
										background: 'rgba(248, 250, 252, 0.8)',
										borderRadius: '10px',
										border: '1px solid rgba(255, 255, 255, 0.6)',
										transition: 'all 0.2s ease',
									}}
								>
									<div
										style={{
											width: '10px',
											height: '10px',
											borderRadius: '50%',
											background: item.color,
											flexShrink: 0,
										}}
									/>
									<span style={{ flex: 1, fontSize: '12px', fontWeight: 500, color: '#334155' }}>
										{item.icon} {item.name}
									</span>
									<span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
										{item.value}
									</span>
									<span style={{ fontSize: '10px', color: '#94a3b8', minWidth: '40px', textAlign: 'right' }}>
										{totalCourses > 0 ? ((item.value / totalCourses) * 100).toFixed(0) : 0}%
									</span>
								</div>
							))}
						</div>
					</div>
				) : (
					<ResponsiveContainer width="100%" height={240}>
						<BarChart data={barData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
							<CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
							<XAxis
								dataKey="name"
								tick={{ fontSize: 10, fill: '#94a3b8' }}
								axisLine={false}
								tickLine={false}
							/>
							<YAxis
								tick={{ fontSize: 10, fill: '#94a3b8' }}
								axisLine={false}
								tickLine={false}
							/>
							<Tooltip
								contentStyle={{
									background: 'rgba(255, 255, 255, 0.95)',
									backdropFilter: 'blur(10px)',
									border: '1px solid rgba(255, 255, 255, 0.8)',
									borderRadius: '12px',
									boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
									fontSize: '12px',
								}}
								formatter={(value: number, name: string) => [
									formatNumber(value),
									name === 'courses' ? 'Khóa học' : name === 'enrollments' ? 'Đăng ký' : 'Doanh thu (K)',
								]}
							/>
							<Bar
								dataKey="courses"
								fill="#3b82f6"
								radius={[4, 4, 0, 0]}
								barSize={28}
								animationBegin={0}
								animationDuration={800}
							/>
						</BarChart>
					</ResponsiveContainer>
				)}
			</div>

			{/* Summary Stats */}
			<div style={{
				display: 'grid',
				gridTemplateColumns: 'repeat(3, 1fr)',
				gap: '12px',
				marginTop: '16px'
			}}>
				{summaryStats.map((stat, index) => {
					const Icon = stat.icon
					return (
						<div
							key={index}
							style={{
								background: 'rgba(248, 250, 252, 0.8)',
								borderRadius: '12px',
								padding: '12px',
								border: '1px solid rgba(255, 255, 255, 0.6)',
								display: 'flex',
								alignItems: 'center',
								gap: '10px',
							}}
						>
							<div
								style={{
									width: '36px',
									height: '36px',
									borderRadius: '10px',
									display: 'flex',
									alignItems: 'center',
									justifyContent: 'center',
									background: stat.iconBg,
									color: 'white',
									flexShrink: 0,
								}}
							>
								<Icon size={16} />
							</div>
							<div>
								<div style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
									{stat.value}
								</div>
								<div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 500 }}>
									{stat.label}
								</div>
							</div>
						</div>
					)
				})}
			</div>
		</div>
	)
}

export default CourseCategoryChart
