package com.dao.examservice.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Bước 6 — schema cho Bloom taxonomy, ma trận đề thi và xáo trộn theo phiên.
 *
 * <ul>
 *   <li>{@code questions.cognitive_level} — mức độ nhận thức theo thang đo Bloom
 *       (REMEMBER / UNDERSTAND / APPLY / ANALYZE).</li>
 *   <li>{@code exam_blueprints} — ma trận đề thi: phân bổ số câu theo mức độ nhận thức
 *       và theo độ khó, lưu kèm cấu hình xáo trộn câu hỏi / đáp án.</li>
 *   <li>{@code exam_blueprint_items} — từng ô của ma trận (mức độ nhận thức × độ khó).</li>
 *   <li>{@code exam_session_shuffles} — thứ tự câu hỏi / đáp án đã xáo trộn của từng
 *       phiên làm bài, để thí sinh nhận cùng đề nhưng khác thứ tự.</li>
 * </ul>
 */
@Component
@Order(Ordered.LOWEST_PRECEDENCE - 90)
public class BloomBlueprintSchemaPatchRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(BloomBlueprintSchemaPatchRunner.class);

    private static final List<String> BLOOM_LEVELS =
            List.of("REMEMBER", "UNDERSTAND", "APPLY", "ANALYZE");

    private final JdbcTemplate jdbcTemplate;

    public BloomBlueprintSchemaPatchRunner(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            patchQuestionsCognitiveLevel();
            createExamBlueprints();
            createExamSessionShuffles();
            log.info("Bloom/blueprint schema patch completed successfully.");
        } catch (DataAccessException ex) {
            log.warn("Bloom/blueprint schema patch encountered an error (continuing): {}", ex.getMessage());
        }
    }

    /**
     * Thêm cột {@code cognitive_level} cho bảng questions kèm check constraint
     * đúng 4 mức Bloom, và backfill các câu hỏi cũ về REMEMBER.
     */
    private void patchQuestionsCognitiveLevel() {
        addColumnIfNotExists("questions", "cognitive_level", "varchar(20)");

        try {
            String constraintSql = "SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                    + "WHERE conname = 'questions_cognitive_level_check' AND conrelid = 'questions'::regclass";
            List<String> definitions = jdbcTemplate.queryForList(constraintSql, String.class);
            if (!definitions.isEmpty()) {
                log.debug("  Constraint questions_cognitive_level_check already exists");
            } else {
                jdbcTemplate.execute("ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_cognitive_level_check");
                jdbcTemplate.execute("ALTER TABLE questions ADD CONSTRAINT questions_cognitive_level_check CHECK ("
                        + "cognitive_level IS NULL OR cognitive_level IN ('REMEMBER','UNDERSTAND','APPLY','ANALYZE'))");
                log.info("  Created constraint questions_cognitive_level_check");
            }
        } catch (DataAccessException ex) {
            log.debug("  Could not create questions_cognitive_level_check: {}", ex.getMessage());
        }

        try {
            Integer backfilled = jdbcTemplate.queryForObject(
                    "UPDATE questions SET cognitive_level = 'REMEMBER' WHERE cognitive_level IS NULL",
                    Integer.class);
            if (backfilled != null && backfilled > 0) {
                log.info("  Backfilled {} questions with cognitive_level = REMEMBER", backfilled);
            }
        } catch (DataAccessException ex) {
            log.debug("  Could not backfill questions.cognitive_level: {}", ex.getMessage());
        }

        try {
            jdbcTemplate.execute("CREATE INDEX IF NOT EXISTS idx_questions_cognitive_level "
                    + "ON questions (cognitive_level)");
        } catch (DataAccessException ex) {
            log.debug("  Could not create idx_questions_cognitive_level: {}", ex.getMessage());
        }
    }

    /**
     * Ma trận đề thi: cấu hình phân bổ số câu theo mức độ nhận thức / độ khó.
     * Một đề thi có tối đa một ma trận đang active.
     */
    private void createExamBlueprints() {
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS exam_blueprints (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    exam_id uuid NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
                    name varchar(255) NOT NULL,
                    total_questions integer NOT NULL DEFAULT 0,
                    shuffle_questions boolean NOT NULL DEFAULT true,
                    shuffle_options boolean NOT NULL DEFAULT true,
                    is_active boolean NOT NULL DEFAULT true,
                    created_by uuid,
                    created_at timestamp(6) with time zone NOT NULL DEFAULT now(),
                    updated_at timestamp(6) with time zone NOT NULL DEFAULT now(),
                    CONSTRAINT exam_blueprints_exam_id_check CHECK (exam_id IS NOT NULL)
                )
                """);
        jdbcTemplate.execute("CREATE INDEX IF NOT EXISTS idx_exam_blueprints_exam "
                + "ON exam_blueprints (exam_id)");
        jdbcTemplate.execute("CREATE UNIQUE INDEX IF NOT EXISTS uq_exam_blueprints_active_exam "
                + "ON exam_blueprints (exam_id) WHERE is_active = true");

        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS exam_blueprint_items (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    blueprint_id uuid NOT NULL REFERENCES exam_blueprints(id) ON DELETE CASCADE,
                    cognitive_level varchar(20) NOT NULL,
                    difficulty_min integer NOT NULL DEFAULT 1,
                    difficulty_max integer NOT NULL DEFAULT 10,
                    question_count integer NOT NULL DEFAULT 0,
                    display_order integer NOT NULL DEFAULT 0,
                    created_at timestamp(6) with time zone NOT NULL DEFAULT now(),
                    CONSTRAINT exam_blueprint_items_level_check CHECK (
                        cognitive_level IN ('REMEMBER','UNDERSTAND','APPLY','ANALYZE'))
                )
                """);
        jdbcTemplate.execute("CREATE INDEX IF NOT EXISTS idx_exam_blueprint_items_blueprint "
                + "ON exam_blueprint_items (blueprint_id)");
    }

    /**
     * Lưu thứ tự câu hỏi / đáp án đã xáo trộn của từng phiên làm bài.
     * Mỗi submission có tối đa một bản ghi shuffle (UNIQUE) để tái sử dụng
     * nguyên thứ tự khi thí sinh tải lại bài đang làm.
     */
    private void createExamSessionShuffles() {
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS exam_session_shuffles (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    submission_id uuid NOT NULL,
                    quiz_id uuid NOT NULL,
                    student_id uuid NOT NULL,
                    question_order jsonb NOT NULL DEFAULT '[]'::jsonb,
                    option_order jsonb NOT NULL DEFAULT '{}'::jsonb,
                    seed varchar(64),
                    created_at timestamp(6) with time zone NOT NULL DEFAULT now()
                )
                """);
        jdbcTemplate.execute("CREATE UNIQUE INDEX IF NOT EXISTS uq_exam_session_shuffles_submission "
                + "ON exam_session_shuffles (submission_id)");
        jdbcTemplate.execute("CREATE INDEX IF NOT EXISTS idx_exam_session_shuffles_quiz "
                + "ON exam_session_shuffles (quiz_id, student_id)");
    }

    private void addColumnIfNotExists(String table, String column, String definition) {
        try {
            String checkSql = String.format(
                    "SELECT COUNT(*) FROM information_schema.columns WHERE table_name = '%s' AND column_name = '%s'",
                    table, column);
            Integer count = jdbcTemplate.queryForObject(checkSql, Integer.class);
            if (count != null && count == 0) {
                jdbcTemplate.execute(String.format(
                        "ALTER TABLE %s ADD COLUMN IF NOT EXISTS %s %s", table, column, definition));
                log.info("  Added column {}.{}", table, column);
            } else {
                log.debug("  Column {}.{} already exists", table, column);
            }
        } catch (DataAccessException ex) {
            log.debug("  Could not add column {}.{}: {}", table, column, ex.getMessage());
        }
    }
}
