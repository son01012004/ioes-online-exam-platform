import React from 'react'
import { RecentActivity, ActivityType } from '@/types/dashboard'
import { formatDistanceToNow } from 'date-fns'
import { vi } from 'date-fns/locale'
import {
	UserPlus,
	BookOpen,
	Award,
	Upload,
	CreditCard,
	GraduationCap,
	Star,
	AlertTriangle,
	Settings,
	RefreshCw,
	Clock,
	User,
	FileText,
	ChevronRight,
} from 'lucide-react'
import '@/features/admin/ui/common/styles/dashboard.scss'

interface RecentActivityFeedProps {
	activities: RecentActivity[]
	loading?: boolean
	onActivityClick?: (activity: RecentActivity) => void
}

const RecentActivityFeed: React.FC<RecentActivityFeedProps> = ({
	activities,
	loading = false,
	onActivityClick
}) => {
	const getActivityIcon = (type: ActivityType) => {
		const iconSize = 16
		switch (type) {
			case 'user_registration': return <UserPlus size={iconSize} />
			case 'course_enrollment': return <BookOpen size={iconSize} />
			case 'course_completion': return <Award size={iconSize} />
			case 'course_published': return <Upload size={iconSize} />
			case 'course_updated': return <RefreshCw size={iconSize} />
			case 'payment_received': return <CreditCard size={iconSize} />
			case 'certificate_issued': return <GraduationCap size={iconSize} />
			case 'review_submitted': return <Star size={iconSize} />
			case 'system_alert': return <AlertTriangle size={iconSize} />
			case 'admin_action': return <Settings size={iconSize} />
			default: return <FileText size={iconSize} />
		}
	}

	const getActivityColor = (type: ActivityType) => {
		switch (type) {
			case 'user_registration': return '#10b981'
			case 'course_enrollment': return '#3b82f6'
			case 'course_completion': return '#8b5cf6'
			case 'course_published': return '#06b6d4'
			case 'course_updated': return '#6366f1'
			case 'payment_received': return '#10b981'
			case 'certificate_issued': return '#f59e0b'
			case 'review_submitted': return '#eab308'
			case 'system_alert': return '#ef4444'
			case 'admin_action': return '#6366f1'
			default: return '#6b7280'
		}
	}

	const formatTime = (timestamp: string) => {
		try {
			return formatDistanceToNow(new Date(timestamp), {
				addSuffix: true,
				locale: vi
			})
		} catch {
			return 'N/A'
		}
	}

	const formatActivityDescription = (activity: RecentActivity) => {
		let description = activity.description
		if (activity.metadata) {
			if (activity.metadata.amount && activity.metadata.tokenSymbol) {
				description += ` (${activity.metadata.amount.toLocaleString()} ${activity.metadata.tokenSymbol})`
			}
			if (activity.metadata.rating) {
				description += ` (${activity.metadata.rating} sao)`
			}
			if (activity.metadata.tokensEarned) {
				description += ` (+${activity.metadata.tokensEarned} token)`
			}
		}
		return description
	}

	if (loading) {
		return (
			<div className="activity-feed">
				<div className="activity-header">
					<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
						<div style={{ height: '20px', width: '160px', background: '#f1f5f9', borderRadius: '6px' }}></div>
					</div>
				</div>
				<div className="activity-list">
					{Array.from({ length: 5 }).map((_, index) => (
						<div key={index} className="activity-item" style={{ cursor: 'default' }}>
							<div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#f1f5f9' }}></div>
							<div style={{ flex: 1 }}>
								<div style={{ height: '14px', width: '60%', background: '#f1f5f9', borderRadius: '4px', marginBottom: '6px' }}></div>
								<div style={{ height: '12px', width: '80%', background: '#f1f5f9', borderRadius: '4px', marginBottom: '6px' }}></div>
								<div style={{ height: '20px', width: '120px', background: '#f1f5f9', borderRadius: '12px' }}></div>
							</div>
						</div>
					))}
				</div>
			</div>
		)
	}

	return (
		<div className="activity-feed">
			<div className="activity-header">
				<div className="activity-title">
					<Clock size={18} />
					Hoạt động gần đây
				</div>
				<div className="activity-subtitle">
					Theo dõi các hoạt động mới nhất
				</div>
			</div>

			<div className="activity-list">
				{activities.length === 0 ? (
					<div className="activity-empty">
						<FileText size={40} />
						<p>Không có hoạt động nào</p>
					</div>
				) : (
					activities.slice(0, 8).map((activity) => (
						<div
							key={activity.id}
							className="activity-item"
							onClick={() => onActivityClick?.(activity)}
						>
							<div
								className="activity-icon"
								style={{ backgroundColor: getActivityColor(activity.type) }}
							>
								{getActivityIcon(activity.type)}
							</div>

							<div className="activity-content">
								<div className="activity-title-row">
									<div className="activity-title-text">
										{activity.title}
									</div>
									<div className="activity-time">
										{formatTime(activity.timestamp)}
									</div>
								</div>

								<div className="activity-description">
									{formatActivityDescription(activity)}
								</div>

								<div className="activity-meta-row">
									{activity.user && (
										<div className="activity-meta-badge">
											<User size={9} />
											{activity.user}
										</div>
									)}

									{activity.course && (
										<div className="activity-meta-badge">
											<BookOpen size={9} />
											{activity.course.length > 20
												? activity.course.substring(0, 20) + '...'
												: activity.course}
										</div>
									)}

									{activity.metadata?.certificateIssued && (
										<div className="activity-meta-badge badge-success">
											<GraduationCap size={9} />
											Chứng chỉ
										</div>
									)}

									{activity.metadata?.tokensEarned && (
										<div className="activity-meta-badge badge-token">
											+{activity.metadata.tokensEarned} token
										</div>
									)}
								</div>
							</div>

							{onActivityClick && (
								<ChevronRight
									size={16}
									style={{
										color: '#94a3b8',
										flexShrink: 0,
										marginLeft: 'auto',
									}}
								/>
							)}
						</div>
					))
				)}
			</div>

			{activities.length > 8 && (
				<div className="activity-footer">
					<button className="btn-view-all">
						Xem tất cả hoạt động
						<ChevronRight size={14} />
					</button>
				</div>
			)}
		</div>
	)
}

export default RecentActivityFeed
