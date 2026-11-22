/**
 * useUserStats Hook - Fetch user stats from leaderboard service
 */

import { useState, useEffect, useCallback } from 'react'
import { useAppSelector } from '@/foundation/store/hooks'
import {
  getUserProfile,
  getWeeklyActivity,
  getUserStats,
  getUserCertificates,
  getUserExams,
  type UserProfile,
  type WeeklyActivity,
  type UserStats,
  type Certificate,
  type ExamResult
} from '@/features/user/api/userStatsApi'

export interface UserHomeData {
  profile: UserProfile | null
  weeklyActivity: WeeklyActivity | null
  stats: UserStats | null
  certificates: Certificate[]
  exams: ExamResult[]
}

export function useUserStats() {
  const { user } = useAppSelector((state) => state.auth)
  const userId = user?.id

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [weeklyActivity, setWeeklyActivity] = useState<WeeklyActivity | null>(null)
  const [stats, setStats] = useState<UserStats | null>(null)
  const [certificates, setCertificates] = useState<Certificate[]>([])
  const [exams, setExams] = useState<ExamResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAllData = useCallback(async () => {
    if (!userId) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const [profileData, activityData, statsData, certData, examData] = await Promise.all([
        getUserProfile(userId).catch(() => null),
        getWeeklyActivity(userId).catch(() => null),
        getUserStats(userId).catch(() => null),
        getUserCertificates(userId).catch(() => ({ certificates: [], total: 0 })),
        getUserExams(userId).catch(() => ({ exams: [], total: 0 }))
      ])

      setProfile(profileData)
      setWeeklyActivity(activityData)
      setStats(statsData)
      setCertificates(certData.certificates)
      setExams(examData.exams)
    } catch (err: any) {
      console.error('[useUserStats] Error fetching user data:', err)
      setError(err.message || 'Không thể tải dữ liệu người dùng')
    } finally {
      setLoading(false)
    }
  }, [userId])

  const refresh = useCallback(() => {
    fetchAllData()
  }, [fetchAllData])

  useEffect(() => {
    fetchAllData()
  }, [fetchAllData])

  return {
    // Raw data
    profile,
    weeklyActivity,
    stats,
    certificates,
    exams,

    // Derived values for WelcomeBanner
    userName: profile?.username || user?.name || 'User',
    level: profile?.level || stats?.level || 1,
    xp: profile?.total_xp || stats?.total_xp || 0,
    totalXp: profile?.total_xp || stats?.total_xp || 0,
    xpToNextLevel: profile?.xp_to_next_level || 1000,
    levelProgress: profile?.level_progress || 0,
    levelCap: profile?.level_cap || 1000,
    totalExams: exams.length || stats?.exams_taken || 0,
    certificatesCount: certificates.length || stats?.certificates || 0,
    streak: profile?.streak_days || stats?.streak_days || 0,

    // Weekly progress for DailyStreakCard
    weeklyProgress: weeklyActivity?.week_days?.map(day => day.is_active) || [false, false, false, false, false, false, false],
    weeklyXp: weeklyActivity?.weekly_xp || 0,
    activeDays: weeklyActivity?.active_days || 0,

    // State
    loading,
    error,

    // Actions
    refresh,
    fetchAllData
  }
}
