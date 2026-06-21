import React, { useState } from 'react'
import {
	LineChart,
	Line,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	ResponsiveContainer,
	Area,
	AreaChart,
} from 'recharts'
import { DashboardUserGrowthData } from '@/types/dashboard'
import { TrendingUp, Users, UserPlus, Activity } from 'lucide-react'
import '@/features/admin/ui/common/styles/dashboard.scss'

interface UserGrowthChartProps {
	data: DashboardUserGrowthData[]
	loading?: boolean
}

type Period = '7d' | '30d' | '90d'

const UserGrowthChart: React.FC<UserGrowthChartProps> = ({ data, loading = false }) => {
	const [period, setPeriod] = useState<Period>('30d')

	const formatNumber = (num: number) => {
		if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
		if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
		return num.toString()
	}

	const formatDate = (dateString: string) => {
		return new Date(dateString).toLocaleDateString('vi-VN', {
			day: '2-digit',
			month: '2-digit'
		})
	}

	const filterByPeriod = (items: DashboardUserGrowthData[]) => {
		const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
		const cutoffDate = new Date()
		cutoffDate.setDate(cutoffDate.getDate() - days)
		return items.filter(d => new Date(d.date) >= cutoffDate)
	}

	const filteredData = filterByPeriod(data)

	const totalGrowth = filteredData.length > 1
		? filteredData[filteredData.length - 1].users - filteredData[0].users
		: 0
	const avgDailyGrowth = filteredData.length > 1
		? totalGrowth / (filteredData.length - 1)
		: 0
	const maxUsers = filteredData.length > 0
		? Math.max(...filteredData.map(d => d.users))
		: 0

	const chartData = filteredData.map(d => ({
		...d,
		dateLabel: formatDate(d.date),
	}))

	if (loading) {
		return (
			<div className="chart-container">
				<div className="chart-header">
					<div className="chart-title-group">
						<div style={{ height: '20px', width: '200px', background: '#f1f5f9', borderRadius: '6px' }}></div>
						<div style={{ height: '14px', width: '280px', background: '#f1f5f9', borderRadius: '6px', marginTop: '4px' }}></div>
					</div>
				</div>
				<div className="chart-content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '280px' }}>
					<div style={{ color: '#94a3b8' }}>Đang tải dữ liệu...</div>
				</div>
			</div>
		)
	}

	const periods: { key: Period; label: string }[] = [
		{ key: '7d', label: '7 ngày' },
		{ key: '30d', label: '30 ngày' },
		{ key: '90d', label: '90 ngày' },
	]

	const statCards = [
		{
			icon: Users,
			iconBg: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
			value: formatNumber(maxUsers),
			label: 'Người dùng cao nhất',
		},
		{
			icon: UserPlus,
			iconBg: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
			value: formatNumber(Math.floor(avgDailyGrowth)),
			label: 'Tăng trưởng TB/ngày',
		},
		{
			icon: Activity,
			iconBg: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
			value: formatNumber(totalGrowth),
			label: 'Tổng tăng trưởng',
		},
	]

	return (
		<div className="chart-container">
			<div className="chart-header">
				<div className="chart-title-group">
					<div className="chart-title">
						<TrendingUp size={18} />
						Tăng trưởng người dùng
					</div>
					<div className="chart-subtitle">
						Xu hướng phát triển cộng đồng học viên
					</div>
				</div>

				<div className="chart-period-tabs">
					{periods.map(p => (
						<button
							key={p.key}
							className={`period-tab ${period === p.key ? 'active' : ''}`}
							onClick={() => setPeriod(p.key)}
						>
							{p.label}
						</button>
					))}
				</div>
			</div>

			<div className="chart-content">
				{filteredData.length === 0 ? (
					<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '280px', color: '#94a3b8' }}>
						Chưa có dữ liệu tăng trưởng
					</div>
				) : (
					<ResponsiveContainer width="100%" height={280}>
						<AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
							<defs>
								<linearGradient id="colorUsers" x1="0" y1="0" x2="0" y2="1">
									<stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15} />
									<stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
								</linearGradient>
								<linearGradient id="colorNewUsers" x1="0" y1="0" x2="0" y2="1">
									<stop offset="5%" stopColor="#10b981" stopOpacity={0.15} />
									<stop offset="95%" stopColor="#10b981" stopOpacity={0} />
								</linearGradient>
							</defs>
							<CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
							<XAxis
								dataKey="dateLabel"
								tick={{ fontSize: 11, fill: '#94a3b8' }}
								axisLine={false}
								tickLine={false}
								interval="preserveStartEnd"
							/>
							<YAxis
								tick={{ fontSize: 11, fill: '#94a3b8' }}
								axisLine={false}
								tickLine={false}
								tickFormatter={formatNumber}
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
								labelStyle={{ color: '#0f172a', fontWeight: 600, marginBottom: '4px' }}
								itemStyle={{ color: '#64748b', padding: '2px 0' }}
								formatter={(value: number, name: string) => [
									formatNumber(value),
									name === 'users' ? 'Tổng người dùng' : 'Người dùng mới',
								]}
							/>
							<Area
								type="monotone"
								dataKey="users"
								stroke="#3b82f6"
								strokeWidth={2.5}
								fill="url(#colorUsers)"
								dot={false}
								activeDot={{ r: 5, fill: '#3b82f6', strokeWidth: 2, stroke: '#fff' }}
							/>
							<Area
								type="monotone"
								dataKey="newUsers"
								stroke="#10b981"
								strokeWidth={2}
								fill="url(#colorNewUsers)"
								dot={false}
								activeDot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }}
							/>
						</AreaChart>
					</ResponsiveContainer>
				)}
			</div>

			<div className="chart-footer" style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
				<div className="chart-legend-item">
					<div className="legend-line" style={{ background: '#3b82f6' }}></div>
					<span>Tổng người dùng</span>
				</div>
				<div className="chart-legend-item">
					<div className="legend-line" style={{ background: '#10b981' }}></div>
					<span>Người dùng mới</span>
				</div>
			</div>

			{/* Stat Cards below chart */}
			<div style={{
				display: 'grid',
				gridTemplateColumns: 'repeat(3, 1fr)',
				gap: '12px',
				marginTop: '16px'
			}}>
				{statCards.map((stat, index) => {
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

export default UserGrowthChart
