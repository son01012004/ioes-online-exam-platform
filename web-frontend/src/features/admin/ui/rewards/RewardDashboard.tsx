import React from 'react'
import { RewardStats, TokenInfo, UserRewardSummary, RulePerformance } from '@/foundation/types/reward'
import { 
	TrendingUp, 
	Users,
	Gift,
	DollarSign,
	Award,
	Target,
	CheckCircle,
	Clock,
	AlertTriangle
} from 'lucide-react'
import styles from '@/pages/admin/RewardPage/RewardPage.module.css'

interface RewardDashboardProps {
	stats: RewardStats
	tokenInfo: TokenInfo
	topUsers: UserRewardSummary[]
	rulePerformance: RulePerformance[]
}

export default function RewardDashboard({ 
	stats, 
	tokenInfo, 
	topUsers, 
	rulePerformance 
}: RewardDashboardProps): JSX.Element {
	
	const formatNumber = (num: number | undefined) => {
		if (num === undefined || num === null) return '0'
		if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
		if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
		return num.toString()
	}

	const formatCurrency = (amount: number) => {
		return new Intl.NumberFormat('vi-VN', {
			style: 'currency',
			currency: 'USD'
		}).format(amount)
	}

	const getSuccessRateColor = (rate: number) => {
		if (rate >= 95) return '#10b981'
		if (rate >= 90) return '#f59e0b'
		return '#ef4444'
	}

	return (
		<div className={styles['reward-dashboard']}>
			{/* Stats Overview */}
			<div className={styles['stats-grid']}>
				{/* Card 1 - Tổng luật thưởng */}
				<div className={styles['stat-card']}>
					<div className={styles['stat-card-icon']} style={{ background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', color: 'white' }}>
						<Target size={20} />
					</div>
					<div className={styles['stat-card-content']}>
						<div className={styles['stat-card-label']}>Tổng luật thưởng</div>
						<div className={styles['stat-card-value']}>{stats.totalRules}</div>
						<div className={styles['stat-card-change']} style={{ color: '#3b82f6' }}>{stats.activeRules} đang hoạt động</div>
					</div>
				</div>

			{/* Card 2 - Giao dịch hôm nay */}
				<div className={styles['stat-card']}>
					<div className={styles['stat-card-icon']} style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: 'white' }}>
						<TrendingUp size={20} />
					</div>
					<div className={styles['stat-card-content']}>
						<div className={styles['stat-card-label']}>Giao dịch hôm nay</div>
						<div className={styles['stat-card-value']}>{stats.todayTransactions}</div>
						<div className={styles['stat-card-change']} style={{ color: '#10b981' }}>{stats.totalTransactions.toLocaleString()} tổng cộng</div>
					</div>
				</div>

			{/* Card 3 - Token đã phân phối */}
				<div className={styles['stat-card']}>
					<div className={styles['stat-card-icon']} style={{ background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', color: 'white' }}>
						<Gift size={20} />
					</div>
					<div className={styles['stat-card-content']}>
						<div className={styles['stat-card-label']}>Token đã phân phối</div>
						<div className={styles['stat-card-value']}>{formatNumber(stats.totalTokensDistributed)}</div>
						<div className={styles['stat-card-change']} style={{ color: '#f59e0b' }}>{formatNumber(stats.todayTokensDistributed)} hôm nay</div>
					</div>
				</div>

			{/* Card 4 - Tỷ lệ thành công */}
				<div className={styles['stat-card']}>
					<div className={styles['stat-card-icon']} style={{ background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', color: 'white' }}>
						<CheckCircle size={20} />
					</div>
					<div className={styles['stat-card-content']}>
						<div className={styles['stat-card-label']}>Tỷ lệ thành công</div>
						<div className={styles['stat-card-value']}>{stats.successRate}%</div>
						<div className={styles['stat-card-change']} style={{ color: '#ef4444' }}>{stats.pendingTransactions} đang chờ</div>
					</div>
				</div>
			</div>

			{/* Token Info & Performance */}
			<div className={styles['dashboard-content-grid']}>
				{/* Token Information */}
				<div className={styles['token-info-card']}>
					<div className={styles['card-header']}>
						<h3 className={styles['card-title']}>
							<DollarSign size={20} />
							Thông tin Token LEARN
						</h3>
					</div>
					<div className={styles['token-details']}>
						<div className={styles['token-main-info']}>
							<div className={styles['token-symbol']}>{tokenInfo.symbol}</div>
							<div className={styles['token-name']}>{tokenInfo.name}</div>
							<div className={styles['token-price']}>{formatCurrency(tokenInfo.currentPrice)}</div>
						</div>
						
						<div className={styles['token-metrics']}>
							<div className={styles['metric-row']}>
								<span className={styles['metric-label']}>Market Cap:</span>
								<span className={styles['metric-value']}>{formatCurrency(tokenInfo.marketCap)}</span>
							</div>
							<div className={styles['metric-row']}>
								<span className={styles['metric-label']}>Holders:</span>
								<span className={styles['metric-value']}>{tokenInfo.holders.toLocaleString()}</span>
							</div>
							<div className={styles['metric-row']}>
								<span className={styles['metric-label']}>Reward Pool:</span>
								<span className={styles['metric-value']}>{formatNumber(tokenInfo.rewardPool)} tokens</span>
							</div>
							<div className={styles['metric-row']}>
								<span className={styles['metric-label']}>Distributed Today:</span>
								<span className={styles['metric-value']}>{formatNumber(tokenInfo.distributedToday)} tokens</span>
							</div>
						</div>
						
						<div className={styles['token-address']}>
							<span className={styles['address-label']}>Contract:</span>
							<span className={styles['address-value']}>{tokenInfo.contractAddress}</span>
						</div>
					</div>
				</div>

				{/* Top Performing Rules */}
				<div className={styles['reward-performance-card']}>
					<div className={styles['card-header']}>
						<h3 className={styles['card-title']}>
							<Award size={20} />
							Luật thưởng hiệu quả nhất
						</h3>
					</div>
					<div className={styles['reward-performance-list']}>
						{rulePerformance.slice(0, 5).map((rule, index) => (
							<div key={rule.ruleId} className={styles['reward-performance-item']}>
								<div className={styles['performance-rank']}>#{index + 1}</div>
								<div className={styles['performance-info']}>
									<div className={styles['performance-name']}>{rule.ruleName}</div>
									<div className={styles['performance-stats']}>
										<span className="stat">{rule.usageCount} lần</span>
										<span className="stat">{formatNumber(rule.totalTokensDistributed)} tokens</span>
										<span className={styles['success-rate']} style={{ color: getSuccessRateColor(rule.successRate) }}>
											{rule.successRate}%
										</span>
									</div>
								</div>
								<div className={styles['performance-tokens']}>
									{rule.averageTokensPerUse || 0} tokens/lần
								</div>
							</div>
						))}
					</div>
				</div>
			</div>

			{/* Top Users */}
			<div className={styles['top-users-card']}>
				<div className={styles['card-header']}>
					<h3 className={styles['card-title']}>
						<Users size={20} />
						Học sinh có nhiều token nhất
					</h3>
				</div>
				<div className={styles['users-list']}>
					{topUsers.slice(0, 5).map((user, index) => (
						<div key={user.userId} className={styles['user-item']}>
							<div className={styles['user-rank']}>#{index + 1}</div>
							<div className={styles['user-avatar']}>
								{user.userName.charAt(0)}
							</div>
							<div className={styles['user-info']}>
								<div className={styles['user-name']}>{user.userName}</div>
								<div className={styles['user-stats']}>
									<span className="stat">Earned: {formatNumber(user.totalEarned)}</span>
									<span className="stat">Balance: {formatNumber(user.currentBalance)}</span>
									<span className="stat">Rewards: {user.rewardCount}</span>
								</div>
							</div>
							<div className={styles['user-balance']}>
								<div className={styles['balance-amount']}>{formatNumber(user.currentBalance)}</div>
								<div className={styles['balance-symbol']}>{user.tokenSymbol}</div>
							</div>
						</div>
					))}
				</div>
			</div>

			{/* Transaction Status Summary */}
			<div className={styles['transaction-status-grid']}>
				<div className={`${styles['status-card']} ${styles['completed']}`}>
					<div className={styles['status-icon']}>
						<CheckCircle size={24} />
					</div>
					<div className={styles['status-info']}>
						<div className={styles['status-count']}>{stats.totalTransactions - stats.pendingTransactions - stats.failedTransactions}</div>
						<div className={styles['status-label']}>Hoàn thành</div>
					</div>
				</div>
				
				<div className={`${styles['status-card']} ${styles['pending']}`}>
					<div className={styles['status-icon']}>
						<Clock size={24} />
					</div>
					<div className={styles['status-info']}>
						<div className={styles['status-count']}>{stats.pendingTransactions}</div>
						<div className={styles['status-label']}>Đang chờ</div>
					</div>
				</div>
				
				<div className={`${styles['status-card']} ${styles['failed']}`}>
					<div className={styles['status-icon']}>
						<AlertTriangle size={24} />
					</div>
					<div className={styles['status-info']}>
						<div className={styles['status-count']}>{stats.failedTransactions}</div>
						<div className={styles['status-label']}>Thất bại</div>
					</div>
				</div>
			</div>
		</div>
	)
}
