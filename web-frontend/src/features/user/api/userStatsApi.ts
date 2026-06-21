/**
 * User Stats API - Leaderboard Service (User Progress, XP, Certificates, Exams, Activity)
 * Base: /api/user
 */

import { userStatsClient } from '@/foundation/api/client'

// ============================================================
// Types
// ============================================================

export interface UserProgress {
  id: number
  user_id: string
  username: string
  avatar_url: string | null
  total_xp: number
  level: number
  xp_to_next_level: number
  streak_days: number
  last_activity_date: string
  created_at: string
  updated_at: string
}

export interface UserStats {
  user_id: string
  total_xp: number
  level: number
  certificates: number
  exams_taken: number
  streak_days: number
}

export interface UserProfile {
  user_id: string
  username: string
  avatar_url: string | null
  level: number
  total_xp: number
  xp_to_next_level: number
  level_progress: number
  level_cap: number
  streak_days: number
  weekly_xp: number
  weekly_active_days: number
  exams_taken: number
  certificates: number
  joined_at: string
}

export interface WeekDay {
  date: string
  day_name: string
  is_active: boolean
  xp_earned: number
  activities_completed: number
  is_today: boolean
}

export interface WeeklyActivity {
  week_days: WeekDay[]
  weekly_xp: number
  active_days: number
  streak_count: number
}

export interface Certificate {
  id: number
  user_id: string
  certificate_name: string
  certificate_url: string | null
  issued_date: string
  expires_at: string | null
  status: string
  created_at: string
}

export interface ExamResult {
  id: number
  user_id: string
  exam_id: string
  exam_name: string
  score: number
  max_score: number
  percentage: number
  completed: boolean
  completed_at: string | null
  duration_minutes: number | null
  created_at: string
}

export interface XpEarnedResponse {
  user_id: string
  xp_earned: number
  total_xp: number
  level: number
  xp_to_next_level: number
  level_progress: number
  level_cap: number
}

// ============================================================
// API Functions
// ============================================================

const BASE_URL = ''

/**
 * Get user progress (XP, level, streak)
 */
export const getUserProgress = async (userId: string): Promise<UserProgress | null> => {
  try {
    const response = await userStatsClient.get(`${BASE_URL}/progress/${userId}`)
    return response.data.data
  } catch (error: any) {
    if (error.response?.status === 404) return null
    throw error
  }
}

/**
 * Get user stats summary
 */
export const getUserStats = async (userId: string): Promise<UserStats> => {
  const response = await userStatsClient.get(`${BASE_URL}/stats/${userId}`)
  return response.data.data
}

/**
 * Get full user profile
 */
export const getUserProfile = async (userId: string): Promise<UserProfile | null> => {
  try {
    const response = await userStatsClient.get(`${BASE_URL}/profile/${userId}`)
    return response.data.data
  } catch (error: any) {
    if (error.response?.status === 404) return null
    throw error
  }
}

/**
 * Get weekly activity with streak calendar
 */
export const getWeeklyActivity = async (userId: string): Promise<WeeklyActivity> => {
  const response = await userStatsClient.get(`${BASE_URL}/activity/${userId}`)
  return response.data.data
}

/**
 * Record daily activity
 */
export const recordActivity = async (
  userId: string,
  data: {
    xpEarned?: number
    activitiesCompleted?: number
    lessonMinutes?: number
    quizScore?: number
  }
): Promise<{ activity: any; streak_days: number; is_streak_day: boolean }> => {
  const response = await userStatsClient.post(`${BASE_URL}/activity/${userId}`, data)
  return response.data.data
}

/**
 * Award XP to user
 */
export const awardXp = async (
  userId: string,
  data: {
    amount: number
    source?: string
    description?: string
  }
): Promise<XpEarnedResponse> => {
  const response = await userStatsClient.post(`${BASE_URL}/progress/${userId}/xp`, data)
  return response.data.data
}

/**
 * Get user certificates
 */
export const getUserCertificates = async (userId: string): Promise<{ certificates: Certificate[]; total: number }> => {
  const response = await userStatsClient.get(`${BASE_URL}/certificates/${userId}`)
  return response.data.data
}

/**
 * Add certificate for user
 */
export const addCertificate = async (
  userId: string,
  data: {
    certificateName: string
    certificateUrl?: string
    expiresAt?: string
  }
): Promise<Certificate> => {
  const response = await userStatsClient.post(`${BASE_URL}/certificates/${userId}`, data)
  return response.data.data
}

/**
 * Get user exam results
 */
export const getUserExams = async (userId: string): Promise<{ exams: ExamResult[]; total: number }> => {
  const response = await userStatsClient.get(`${BASE_URL}/exams/${userId}`)
  return response.data.data
}

/**
 * Record exam result
 */
export const recordExamResult = async (
  userId: string,
  data: {
    examId: string
    examName?: string
    score: number
    maxScore?: number
    durationMinutes?: number
  }
): Promise<ExamResult> => {
  const response = await userStatsClient.post(`${BASE_URL}/exams/${userId}`, data)
  return response.data.data
}
