import React from 'react'
import { DashboardStats } from '@/types/dashboard'
import { Users, BookOpen, TrendingUp, DollarSign, Activity, Award, Calendar, CreditCard, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import '@/features/admin/ui/common/styles/dashboard.scss'

interface StatCardsGridProps {
	stats: DashboardStats
	loading?: boolean
}

const StatCardsGrid: React.FC<StatCardsGridProps> = ({ stats, loading = false }) => {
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

	const kpiCards = [
		{
			id: 'total-users',
			label: 'Tổng người dùng',
			value: stats.totalUsers,
			formattedValue: formatNumber(stats.totalUsers),
			icon: Users,
			iconBg: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
			trend: stats.userGrowthRate,
			trendLabel: 'vs tháng trước',
			color: '#3b82f6',
			bgColor: 'rgba(59, 130, 246, 0.08)',
			footer: `${formatNumber(stats.activeUsers)} đang hoạt động`,
		},
		{
			id: 'total-courses',
			label: 'Tổng khóa học',
			value: stats.totalCourses,
			formattedValue: stats.totalCourses.toString(),
			icon: BookOpen,
			iconBg: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
			trend: stats.courseGrowthRate,
			trendLabel: 'vs tháng trước',
			color: '#10b981',
			bgColor: 'rgba(16, 185, 129, 0.08)',
			footer: `${stats.publishedCourses} đã xuất bản`,
		},
		{
			id: 'total-enrollments',
			label: 'Tổng đăng ký',
			value: stats.totalEnrollments,
			formattedValue: formatNumber(stats.totalEnrollments),
			icon: TrendingUp,
			iconBg: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
			trend: stats.enrollmentGrowthRate,
			trendLabel: 'vs tháng trước',
			color: '#f59e0b',
			bgColor: 'rgba(245, 158, 11, 0.08)',
			footer: `${stats.todayEnrollments} đăng ký hôm nay`,
		},
		{
			id: 'total-revenue',
			label: 'Tổng doanh thu',
			value: stats.totalRevenue,
			formattedValue: formatCurrency(stats.totalRevenue),
			icon: DollarSign,
			iconBg: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
			trend: stats.revenueGrowthRate,
			trendLabel: 'vs tháng trước',
			color: '#8b5cf6',
			bgColor: 'rgba(139, 92, 246, 0.08)',
			footer: `${formatCurrency(stats.todayRevenue)} LEARN hôm nay`,
		},
		{
			id: 'active-users',
			label: 'Người dùng hoạt động',
			value: stats.activeUsers,
			formattedValue: formatNumber(stats.activeUsers),
			icon: Activity,
			iconBg: 'linear-gradient(135deg, #ec4899 0%, #db2777 100%)',
			trend: ((stats.activeUsers / stats.totalUsers) * 100) || 0,
			trendLabel: '% tổng số',
			color: '#ec4899',
			bgColor: 'rgba(236, 72, 153, 0.08)',
			footer: `${((stats.activeUsers / stats.totalUsers) * 100).toFixed(1)}% hoạt động`,
		},
		{
			id: 'published-courses',
			label: 'Khóa học xuất bản',
			value: stats.publishedCourses,
			formattedValue: stats.publishedCourses.toString(),
			icon: Award,
			iconBg: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
			trend: ((stats.publishedCourses / stats.totalCourses) * 100) || 0,
			trendLabel: '% tổng số',
			color: '#06b6d4',
			bgColor: 'rgba(6, 182, 212, 0.08)',
			footer: `${((stats.publishedCourses / stats.totalCourses) * 100).toFixed(1)}% tổng số khóa học`,
		},
		{
			id: 'enrollments-today',
			label: 'Đăng ký hôm nay',
			value: stats.todayEnrollments,
			formattedValue: stats.todayEnrollments.toString(),
			icon: Calendar,
			iconBg: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
			trend: stats.enrollmentGrowthRate,
			trendLabel: 'vs trung bình',
			color: '#f97316',
			bgColor: 'rgba(249, 115, 22, 0.08)',
			footer: 'Đăng ký mới trong ngày',
		},
		{
			id: 'revenue-today',
			label: 'Doanh thu hôm nay',
			value: stats.todayRevenue,
			formattedValue: formatCurrency(stats.todayRevenue),
			icon: CreditCard,
			iconBg: 'linear-gradient(135deg, #a855f7 0%, #9333ea 100%)',
			trend: stats.revenueGrowthRate,
			trendLabel: 'vs trung bình',
			color: '#a855f7',
			bgColor: 'rgba(168, 85, 247, 0.08)',
			footer: 'Doanh thu LEARN hôm nay',
		},
	]

	if (loading) {
		return (
			<div className="stat-cards-grid">
				{Array.from({ length: 8 }).map((_, index) => (
					<div key={index} className="kpi-card-skeleton">
						<div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
							<div className="skeleton-pulse skeleton-icon"></div>
							<div className="skeleton-pulse" style={{ width: '60px', height: '24px', borderRadius: '20px' }}></div>
						</div>
						<div className="skeleton-pulse skeleton-title"></div>
						<div className="skeleton-pulse skeleton-value"></div>
						<div className="skeleton-pulse skeleton-subtitle"></div>
					</div>
				))}
			</div>
		)
	}

	return (
		<div className="stat-cards-grid">
			{kpiCards.map((card) => {
				const Icon = card.icon
				const isPositiveTrend = card.trend >= 0
				const TrendIcon = isPositiveTrend ? ArrowUpRight : ArrowDownRight

				return (
					<div key={card.id} className="kpi-card">
						<div className="kpi-icon-wrapper">
							<div
								className="kpi-icon"
								style={{ background: card.iconBg }}
							>
								<Icon size={20} />
							</div>
							<div
								className={`kpi-trend ${isPositiveTrend ? 'trend-up' : 'trend-down'}`}
							>
								<TrendIcon size={12} />
								{Math.abs(card.trend).toFixed(1)}%
							</div>
						</div>

						<div className="kpi-content">
							<div className="kpi-label">{card.label}</div>
							<div className="kpi-value">{card.formattedValue}</div>
							<div className="kpi-footer">
								<span>{card.footer}</span>
							</div>
						</div>
					</div>
				)
			})}
		</div>
	)
}

export default StatCardsGrid
