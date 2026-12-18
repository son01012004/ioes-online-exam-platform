-- ============================================================
-- CodeSpark — hot-query indexes for exam_db (Phase 1)
-- ============================================================
-- Safe to re-run: every CREATE INDEX uses IF NOT EXISTS.
-- Column names are resolved against information_schema so the script
-- works on both the documented legacy schema and the current JPA schema.
-- No DML: this file never inserts, updates, or deletes data.
-- Usage:
--   psql -U postgres -d exam_db -v ON_ERROR_STOP=1 -f db-indexes.sql
-- ============================================================

DO $indexes$
DECLARE
  has_exam   boolean;
  has_user   boolean;
  has_status boolean;
  has_time   boolean;
  has_col    boolean;
BEGIN
  -- 1. quiz_submissions(exam_id, user_id, status, created_at)
  --    JPA schema: quiz_id, student_id, is_final, submitted_at
  IF to_regclass('public.quiz_submissions') IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'quiz_submissions'
                      AND column_name = 'exam_id'),
           EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'quiz_submissions'
                      AND column_name = 'user_id'),
           EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'quiz_submissions'
                      AND column_name = 'status'),
           EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'quiz_submissions'
                      AND column_name = 'created_at')
      INTO has_exam, has_user, has_status, has_time;
    IF has_exam AND has_user AND has_status AND has_time THEN
      CREATE INDEX IF NOT EXISTS idx_qs_hot_lookup
        ON public.quiz_submissions (exam_id, user_id, status, created_at);
    ELSE
      CREATE INDEX IF NOT EXISTS idx_qs_hot_lookup_jpa
        ON public.quiz_submissions (quiz_id, student_id, is_final, submitted_at);
    END IF;
  END IF;

  -- 2. answers(submission_id, question_id) — same in both schemas
  IF to_regclass('public.answers') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_answers_submission_question
      ON public.answers (submission_id, question_id);
  END IF;

  -- 3. exam_sessions(exam_id, student_id, status)
  --    JPA schema uses user_id instead of student_id
  IF to_regclass('public.exam_sessions') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'exam_sessions'
         AND column_name = 'student_id'
    ) INTO has_col;
    IF has_col THEN
      CREATE INDEX IF NOT EXISTS idx_es_hot_lookup
        ON public.exam_sessions (exam_id, student_id, status);
    ELSE
      CREATE INDEX IF NOT EXISTS idx_es_hot_lookup_jpa
        ON public.exam_sessions (exam_id, user_id, status);
    END IF;
  END IF;

  -- 4. proctoring_events(session_id, event_type, created_at)
  --    JPA schema stores event time in `timestamp`
  IF to_regclass('public.proctoring_events') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'proctoring_events'
         AND column_name = 'created_at'
    ) INTO has_col;
    IF has_col THEN
      CREATE INDEX IF NOT EXISTS idx_pe_hot_lookup
        ON public.proctoring_events (session_id, event_type, created_at);
    ELSE
      CREATE INDEX IF NOT EXISTS idx_pe_hot_lookup_jpa
        ON public.proctoring_events (session_id, event_type, "timestamp");
    END IF;
  END IF;

  -- 5. media_captures(session_id, captured_at)
  --    JPA schema stores capture time in `timestamp`
  IF to_regclass('public.media_captures') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'media_captures'
         AND column_name = 'captured_at'
    ) INTO has_col;
    IF has_col THEN
      CREATE INDEX IF NOT EXISTS idx_mc_session_captured
        ON public.media_captures (session_id, captured_at);
    ELSE
      CREATE INDEX IF NOT EXISTS idx_mc_session_captured_jpa
        ON public.media_captures (session_id, "timestamp");
    END IF;
  END IF;

  -- 6. exam_blockchain_records(submission_id, tx_hash)
  IF to_regclass('public.exam_blockchain_records') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_ebr_submission_tx
      ON public.exam_blockchain_records (submission_id, tx_hash);
  END IF;
END
$indexes$;

-- Verification view: list the indexes created by this script.
SELECT tablename, indexname
  FROM pg_indexes
 WHERE schemaname = 'public'
   AND indexname IN (
     'idx_qs_hot_lookup', 'idx_qs_hot_lookup_jpa',
     'idx_answers_submission_question',
     'idx_es_hot_lookup', 'idx_es_hot_lookup_jpa',
     'idx_pe_hot_lookup', 'idx_pe_hot_lookup_jpa',
     'idx_mc_session_captured', 'idx_mc_session_captured_jpa',
     'idx_ebr_submission_tx'
   )
 ORDER BY tablename, indexname;
