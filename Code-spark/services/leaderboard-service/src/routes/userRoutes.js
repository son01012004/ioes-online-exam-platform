const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { optionalVerifyToken, AppException, ApiResponse } = require('common-node-library');

// optionalVerifyToken là HOF: phải gọi với secretKey để tạo middleware,
// nếu truyền trực tiếp thì next() không bao giờ được gọi và request bị treo.
const optionalAuth = optionalVerifyToken(process.env.JWT_SECRET);

const XP_PER_LEVEL = 1000;

// ========================
// USER PROGRESS APIs
// ========================

router.get('/progress/:userId', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;

    const result = await db.query(
      `SELECT id, user_id, username, avatar_url, total_xp, level,
              xp_to_next_level, streak_days, last_activity_date,
              created_at, updated_at
       FROM user_progress
       WHERE user_id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      // Auto-create progress record if not exists
      const insertResult = await db.query(
        `INSERT INTO user_progress (user_id, username, total_xp, level, xp_to_next_level, streak_days, last_activity_date)
         VALUES ($1, $2, 0, 1, $3, 0, CURRENT_DATE)
         RETURNING *`,
        [userId, `User_${userId.slice(0, 8)}`, XP_PER_LEVEL]
      );
      return res.json(ApiResponse.success(insertResult.rows[0]));
    }

    res.json(ApiResponse.success(result.rows[0]));
  } catch (err) {
    console.error('[Leaderboard] GET /progress/:userId error:', err.message);
    next(err);
  }
});

router.post('/progress/:userId/xp', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { amount, source, description } = req.body;

    if (!amount || amount <= 0) {
      return next(new AppException('amount must be a positive number', 400));
    }

    // Get or create user progress
    let progress = await db.query(
      `SELECT * FROM user_progress WHERE user_id = $1`,
      [userId]
    );

    let userProgress;
    if (progress.rows.length === 0) {
      const insertResult = await db.query(
        `INSERT INTO user_progress (user_id, username, total_xp, level, xp_to_next_level, streak_days, last_activity_date)
         VALUES ($1, $2, 0, 1, $3, 0, CURRENT_DATE)
         RETURNING *`,
        [userId, `User_${userId.slice(0, 8)}`, XP_PER_LEVEL]
      );
      userProgress = insertResult.rows[0];
    } else {
      userProgress = progress.rows[0];
    }

    let newTotalXp = parseInt(userProgress.total_xp) + parseInt(amount);
    let newLevel = userProgress.level;
    let newXpToNextLevel = userProgress.xp_to_next_level;

    // Level up logic
    while (newTotalXp >= newLevel * XP_PER_LEVEL) {
      newXpToNextLevel = (newLevel + 1) * XP_PER_LEVEL - newTotalXp;
      newLevel++;
    }
    newXpToNextLevel = (newLevel * XP_PER_LEVEL) - newTotalXp;

    // Update progress
    await db.query(
      `UPDATE user_progress
       SET total_xp = $1, level = $2, xp_to_next_level = $3, last_activity_date = CURRENT_DATE, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $4`,
      [newTotalXp, newLevel, newXpToNextLevel, userId]
    );

    // Record XP transaction
    await db.query(
      `INSERT INTO xp_transactions (user_id, amount, source, description)
       VALUES ($1, $2, $3, $4)`,
      [userId, amount, source || 'general', description || null]
    );

    res.json(ApiResponse.success({
      user_id: userId,
      xp_earned: amount,
      total_xp: newTotalXp,
      level: newLevel,
      xp_to_next_level: newXpToNextLevel,
      level_progress: XP_PER_LEVEL - newXpToNextLevel,
      level_cap: XP_PER_LEVEL
    }, 'XP awarded successfully'));
  } catch (err) {
    console.error('[Leaderboard] POST /progress/:userId/xp error:', err.message);
    next(err);
  }
});

// ========================
// USER STATS APIs
// ========================

router.get('/stats/:userId', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;

    const progressResult = await db.query(
      `SELECT total_xp, level, streak_days FROM user_progress WHERE user_id = $1`,
      [userId]
    );

    const certResult = await db.query(
      `SELECT COUNT(*) as certificate_count FROM user_certificates WHERE user_id = $1`,
      [userId]
    );

    const examResult = await db.query(
      `SELECT COUNT(*) as exams_taken FROM user_exam_stats WHERE user_id = $1 AND completed = true`,
      [userId]
    );

    const streakResult = await db.query(
      `SELECT streak_days FROM user_progress WHERE user_id = $1`,
      [userId]
    );

    const defaultProgress = {
      total_xp: 0,
      level: 1,
      streak_days: 0
    };

    const userProgress = progressResult.rows[0] || defaultProgress;

    const stats = {
      user_id: userId,
      total_xp: userProgress.total_xp || 0,
      level: userProgress.level || 1,
      certificates: parseInt(certResult.rows[0]?.certificate_count || 0),
      exams_taken: parseInt(examResult.rows[0]?.exams_taken || 0),
      streak_days: userProgress.streak_days || 0
    };

    res.json(ApiResponse.success(stats));
  } catch (err) {
    console.error('[Leaderboard] GET /stats/:userId error:', err.message);
    next(err);
  }
});

// ========================
// CERTIFICATE APIs
// ========================

router.get('/certificates/:userId', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;

    const result = await db.query(
      `SELECT id, user_id, certificate_name, certificate_url, issued_date, expires_at, status
       FROM user_certificates
       WHERE user_id = $1
       ORDER BY issued_date DESC`,
      [userId]
    );

    res.json(ApiResponse.success({
      certificates: result.rows,
      total: result.rows.length
    }));
  } catch (err) {
    console.error('[Leaderboard] GET /certificates/:userId error:', err.message);
    next(err);
  }
});

router.post('/certificates/:userId', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { certificateName, certificateUrl, expiresAt } = req.body;

    if (!certificateName) {
      return next(new AppException('certificateName is required', 400));
    }

    const result = await db.query(
      `INSERT INTO user_certificates (user_id, certificate_name, certificate_url, expires_at, issued_date)
       VALUES ($1, $2, $3, $4, CURRENT_DATE)
       RETURNING *`,
      [userId, certificateName, certificateUrl || null, expiresAt || null]
    );

    res.status(201).json(ApiResponse.success(result.rows[0], 'Certificate added successfully'));
  } catch (err) {
    console.error('[Leaderboard] POST /certificates/:userId error:', err.message);
    next(err);
  }
});

// ========================
// EXAM STATS APIs
// ========================

router.get('/exams/:userId', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;

    const result = await db.query(
      `SELECT id, user_id, exam_id, exam_name, score, max_score, percentage,
              completed, completed_at, duration_minutes
       FROM user_exam_stats
       WHERE user_id = $1
       ORDER BY completed_at DESC`,
      [userId]
    );

    res.json(ApiResponse.success({
      exams: result.rows,
      total: result.rows.length
    }));
  } catch (err) {
    console.error('[Leaderboard] GET /exams/:userId error:', err.message);
    next(err);
  }
});

router.post('/exams/:userId', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { examId, examName, score, maxScore, durationMinutes } = req.body;

    if (!examId || score === undefined) {
      return next(new AppException('examId and score are required', 400));
    }

    const percentage = maxScore ? Math.round((score / maxScore) * 100) : 0;

    const result = await db.query(
      `INSERT INTO user_exam_stats (user_id, exam_id, exam_name, score, max_score, percentage, completed, duration_minutes)
       VALUES ($1, $2, $3, $4, $5, $6, true, $7)
       ON CONFLICT (user_id, exam_id)
       DO UPDATE SET score = $4, max_score = $5, percentage = $6, completed = true,
                     completed_at = CURRENT_TIMESTAMP, duration_minutes = $7
       RETURNING *`,
      [userId, examId, examName || 'Unknown Exam', score, maxScore || 100, percentage, durationMinutes || null]
    );

    res.status(201).json(ApiResponse.success(result.rows[0], 'Exam result saved'));
  } catch (err) {
    console.error('[Leaderboard] POST /exams/:userId error:', err.message);
    next(err);
  }
});

// ========================
// WEEKLY ACTIVITY APIs
// ========================

router.get('/activity/:userId', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;

    // Get last 7 days activity
    const result = await db.query(
      `SELECT id, user_id, activity_date, xp_earned, activities_completed,
              lesson_minutes, quiz_score, is_streak_day
       FROM user_daily_activity
       WHERE user_id = $1 AND activity_date >= CURRENT_DATE - INTERVAL '6 days'
       ORDER BY activity_date DESC`,
      [userId]
    );

    // Calculate weekly stats
    const weeklyXp = result.rows.reduce((sum, day) => sum + parseInt(day.xp_earned || 0), 0);
    const activeDays = result.rows.filter(day => day.is_streak_day).length;

    // Build week calendar (last 7 days)
    const weekDays = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const dayData = result.rows.find(r => r.activity_date === dateStr);

      weekDays.push({
        date: dateStr,
        day_name: date.toLocaleDateString('en-US', { weekday: 'short' }),
        is_active: !!dayData,
        xp_earned: dayData ? parseInt(dayData.xp_earned || 0) : 0,
        activities_completed: dayData ? parseInt(dayData.activities_completed || 0) : 0,
        is_today: i === 0
      });
    }

    res.json(ApiResponse.success({
      week_days: weekDays,
      weekly_xp: weeklyXp,
      active_days: activeDays,
      streak_count: result.rows.filter(r => r.is_streak_day).length
    }));
  } catch (err) {
    console.error('[Leaderboard] GET /activity/:userId error:', err.message);
    next(err);
  }
});

router.post('/activity/:userId', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { xpEarned, activitiesCompleted, lessonMinutes, quizScore } = req.body;

    const today = new Date().toISOString().split('T')[0];

    // Get current streak
    const streakResult = await db.query(
      `SELECT streak_days, last_activity_date FROM user_progress WHERE user_id = $1`,
      [userId]
    );

    let currentStreak = 0;
    let lastActivityDate = null;

    if (streakResult.rows.length > 0) {
      currentStreak = parseInt(streakResult.rows[0].streak_days || 0);
      lastActivityDate = streakResult.rows[0].last_activity_date;
    }

    // Calculate if this continues the streak
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    const isStreakDay = lastActivityDate === yesterdayStr || lastActivityDate === today;
    const newStreak = isStreakDay ? currentStreak + 1 : 1;

    // Update or insert daily activity
    const result = await db.query(
      `INSERT INTO user_daily_activity (user_id, activity_date, xp_earned, activities_completed, lesson_minutes, quiz_score, is_streak_day)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, activity_date)
       DO UPDATE SET xp_earned = $3, activities_completed = $4, lesson_minutes = $5,
                     quiz_score = $6, is_streak_day = $7
       RETURNING *`,
      [userId, today, xpEarned || 0, activitiesCompleted || 0, lessonMinutes || 0, quizScore || null, isStreakDay]
    );

    // Update user streak in user_progress
    await db.query(
      `UPDATE user_progress
       SET streak_days = $1, last_activity_date = $2, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $3`,
      [newStreak, today, userId]
    );

    res.json(ApiResponse.success({
      activity: result.rows[0],
      streak_days: newStreak,
      is_streak_day: isStreakDay
    }, 'Activity recorded'));
  } catch (err) {
    console.error('[Leaderboard] POST /activity/:userId error:', err.message);
    next(err);
  }
});

// ========================
// USER PROFILE APIs
// ========================

router.get('/profile/:userId', optionalAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;

    const progressResult = await db.query(
      `SELECT * FROM user_progress WHERE user_id = $1`,
      [userId]
    );

    // Users without a progress row still have a valid profile. Return defaults
    // so the UI does not treat them as missing.
    const progress = progressResult.rows[0] || {
      username: null,
      avatar_url: null,
      level: 1,
      total_xp: 0,
      xp_to_next_level: XP_PER_LEVEL,
    };

    // Get weekly stats
    const weekResult = await db.query(
      `SELECT SUM(xp_earned) as weekly_xp, COUNT(*) as active_days
       FROM user_daily_activity
       WHERE user_id = $1 AND activity_date >= CURRENT_DATE - INTERVAL '6 days'`,
      [userId]
    );

    // Get exam count
    const examCountResult = await db.query(
      `SELECT COUNT(*) as exams_taken FROM user_exam_stats WHERE user_id = $1 AND completed = true`,
      [userId]
    );

    // Get certificate count
    const certCountResult = await db.query(
      `SELECT COUNT(*) as cert_count FROM user_certificates WHERE user_id = $1`,
      [userId]
    );

    const profile = {
      user_id: userId,
      username: progress.username,
      avatar_url: progress.avatar_url,
      level: progress.level,
      total_xp: progress.total_xp,
      xp_to_next_level: progress.xp_to_next_level,
      level_progress: XP_PER_LEVEL - progress.xp_to_next_level,
      level_cap: XP_PER_LEVEL,
      streak_days: progress.streak_days,
      weekly_xp: parseInt(weekResult.rows[0]?.weekly_xp || 0),
      weekly_active_days: parseInt(weekResult.rows[0]?.active_days || 0),
      exams_taken: parseInt(examCountResult.rows[0]?.exams_taken || 0),
      certificates: parseInt(certCountResult.rows[0]?.cert_count || 0),
      joined_at: progress.created_at
    };

    res.json(ApiResponse.success(profile));
  } catch (err) {
    console.error('[Leaderboard] GET /profile/:userId error:', err.message);
    next(err);
  }
});

module.exports = router;
