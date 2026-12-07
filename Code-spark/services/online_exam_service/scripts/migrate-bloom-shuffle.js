// scripts/migrate-bloom-shuffle.js
// Tao bang exam_session_shuffles + cot questions.cognitive_level trong exam_db.
//
// Cach dung:
//   node scripts/migrate-bloom-shuffle.js

const { Sequelize, DataTypes } = require('sequelize');
const config = require('../src/config');

const BLOOM_LEVELS = ['REMEMBER', 'UNDERSTAND', 'APPLY', 'ANALYZE'];

async function migrate() {
  const sequelize = new Sequelize(
    config.db.database,
    config.db.username,
    config.db.password,
    {
      host: config.db.host,
      port: config.db.port,
      dialect: 'postgres',
      logging: console.log,
    }
  );

  try {
    await sequelize.authenticate();
    console.log('✅ Da ket noi DB:', `${config.db.host}:${config.db.port}/${config.db.database}`);

    // ---------- 1. Bang luu thu tu xao tron theo phien lam bai ----------
    const ExamSessionShuffle = sequelize.define('ExamSessionShuffle', {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      submissionId: { type: DataTypes.UUID, allowNull: false, field: 'submission_id' },
      quizId: { type: DataTypes.UUID, allowNull: false, field: 'quiz_id' },
      studentId: { type: DataTypes.UUID, allowNull: false, field: 'student_id' },
      questionOrder: { type: DataTypes.JSONB, allowNull: false, defaultValue: [], field: 'question_order' },
      optionOrder: { type: DataTypes.JSONB, allowNull: false, defaultValue: {}, field: 'option_order' },
      seed: { type: DataTypes.STRING(64), allowNull: true, field: 'seed' },
      createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW, field: 'created_at' },
    }, {
      tableName: 'exam_session_shuffles',
      timestamps: false,
      indexes: [
        { unique: true, fields: ['submission_id'], name: 'uq_exam_session_shuffles_submission' },
        { fields: ['quiz_id', 'student_id'], name: 'idx_exam_session_shuffles_quiz' },
      ],
    });

    await ExamSessionShuffle.sync();
    console.log('✅ Bang exam_session_shuffles da san sang.');

    // ---------- 2. Cot cognitive_level cho questions ----------
    const [cols] = await sequelize.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_name = 'questions' AND column_name = 'cognitive_level'`
    );
    if (cols.length === 0) {
      await sequelize.query('ALTER TABLE questions ADD COLUMN cognitive_level varchar(20)');
      console.log('✅ Da them cot questions.cognitive_level.');
    } else {
      console.log('ℹ️  Cot questions.cognitive_level da ton tai.');
    }

    await sequelize.query(
      `UPDATE questions SET cognitive_level = 'REMEMBER' WHERE cognitive_level IS NULL`
    );

    // Constraint + index
    await sequelize.query('ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_cognitive_level_check');
    await sequelize.query(
      `ALTER TABLE questions ADD CONSTRAINT questions_cognitive_level_check CHECK (
         cognitive_level IS NULL OR cognitive_level IN (${BLOOM_LEVELS.map(l => `'${l}'`).join(',')})
       )`
    );
    await sequelize.query(
      'CREATE INDEX IF NOT EXISTS idx_questions_cognitive_level ON questions (cognitive_level)'
    );
    console.log('✅ Constraint + index cognitive_level da san sang.');

    // ---------- 3. Bang ma tran deu ( dung chung voi exam-service) ----------
    await sequelize.query(`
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
        updated_at timestamp(6) with time zone NOT NULL DEFAULT now()
      )`);
    await sequelize.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS uq_exam_blueprints_active_exam ON exam_blueprints (exam_id) WHERE is_active = true'
    );
    await sequelize.query(`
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
      )`);
    console.log('✅ Bang exam_blueprints + exam_blueprint_items da san sang.');

    console.log('\n🎉 Migration Bloom + shuffle thanh cong.');
  } catch (error) {
    console.error('❌ Migration that bai:', error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

migrate();
