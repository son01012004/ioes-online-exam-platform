const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const db = require('./db/connection');
const leaderboardRoutes = require('./routes/leaderboardRoutes');
const userRoutes = require('./routes/userRoutes');
const { globalExceptionHandler, ApiResponse } = require('common-node-library');

const app = express();
const PORT = process.env.PORT || 9010;

// Trust the first proxy (API Gateway)
app.set('trust proxy', 1);

app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: ApiResponse.error('Too many requests, please try again later.'),
  validate: { xForwardedForHeader: false }
});
app.use('/api/', limiter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'leaderboard-service', timestamp: new Date().toISOString() });
});

app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/user', userRoutes);

app.use(globalExceptionHandler);

async function start() {
  try {
    await db.query('SELECT 1');
    console.log('[Leaderboard] Database connected successfully');

    const schemaSQL = `
      CREATE TABLE IF NOT EXISTS leaderboard_entries (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) UNIQUE NOT NULL,
        username VARCHAR(255) NOT NULL,
        country_code VARCHAR(3) DEFAULT 'USA',
        total_score DECIMAL(12,2) DEFAULT 0,
        algorithms JSONB DEFAULT '{}',
        contests_participated INTEGER DEFAULT 0,
        contests_completed INTEGER DEFAULT 0,
        average_score DECIMAL(8,2) DEFAULT 0,
        best_rank INTEGER DEFAULT NULL,
        rank INTEGER DEFAULT NULL,
        avatar_url TEXT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS user_progress (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) UNIQUE NOT NULL,
        username VARCHAR(255) NOT NULL DEFAULT '',
        avatar_url TEXT DEFAULT NULL,
        total_xp INTEGER DEFAULT 0,
        level INTEGER DEFAULT 1,
        xp_to_next_level INTEGER DEFAULT 1000,
        streak_days INTEGER DEFAULT 0,
        last_activity_date DATE DEFAULT CURRENT_DATE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS xp_transactions (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        amount INTEGER NOT NULL,
        source VARCHAR(100) DEFAULT 'general',
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS user_certificates (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        certificate_name VARCHAR(255) NOT NULL,
        certificate_url TEXT,
        issued_date DATE DEFAULT CURRENT_DATE,
        expires_at DATE,
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS user_exam_stats (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        exam_id VARCHAR(255) NOT NULL,
        exam_name VARCHAR(255) DEFAULT 'Unknown Exam',
        score INTEGER DEFAULT 0,
        max_score INTEGER DEFAULT 100,
        percentage INTEGER DEFAULT 0,
        completed BOOLEAN DEFAULT false,
        completed_at TIMESTAMP,
        duration_minutes INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, exam_id)
      );

      CREATE TABLE IF NOT EXISTS user_daily_activity (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        activity_date DATE NOT NULL DEFAULT CURRENT_DATE,
        xp_earned INTEGER DEFAULT 0,
        activities_completed INTEGER DEFAULT 0,
        lesson_minutes INTEGER DEFAULT 0,
        quiz_score INTEGER,
        is_streak_day BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, activity_date)
      );

      CREATE INDEX IF NOT EXISTS idx_leaderboard_rank ON leaderboard_entries(rank);
      CREATE INDEX IF NOT EXISTS idx_leaderboard_score ON leaderboard_entries(total_score DESC);
      CREATE INDEX IF NOT EXISTS idx_leaderboard_user_id ON leaderboard_entries(user_id);
      CREATE INDEX IF NOT EXISTS idx_leaderboard_country ON leaderboard_entries(country_code);
      CREATE INDEX IF NOT EXISTS idx_user_progress_user_id ON user_progress(user_id);
      CREATE INDEX IF NOT EXISTS idx_xp_transactions_user_id ON xp_transactions(user_id);
      CREATE INDEX IF NOT EXISTS idx_user_certificates_user_id ON user_certificates(user_id);
      CREATE INDEX IF NOT EXISTS idx_user_exam_stats_user_id ON user_exam_stats(user_id);
      CREATE INDEX IF NOT EXISTS idx_user_daily_activity_user_date ON user_daily_activity(user_id, activity_date);
    `;
    await db.query(schemaSQL);
    console.log('[Leaderboard] Schema initialized');

    app.listen(PORT, () => {
      console.log(`[Leaderboard] Service running on port ${PORT}`);
    });
  } catch (err) {
    console.error('[Leaderboard] Failed to start:', err.message);
    process.exit(1);
  }
}

start();

module.exports = app;
