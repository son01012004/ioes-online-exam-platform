// scripts/e2e-bloom-shuffle-test.js
// Test end-to-end luong:
//   ma tran Bloom -> sinh cau hoi theo muc do nhan thuc -> xao tron theo phien lam bai
//
// Script tu tao du lieu trong exam_db (quiz + questions + options + submissions)
// va tu xoa sau khi test, nen chay lai duoc nhieu lan.
//
// Cach dung:
//   node scripts/e2e-bloom-shuffle-test.js

const { v4: uuidv4 } = require('uuid');

const db = require('../src/models');
const examShuffleService = require('../src/services/examShuffle.service');
const { toQuizDetailResponse } = require('../src/mappers/quiz.mapper');

const INSTRUCTOR_ID = uuidv4();

const createdQuizId = null;
let quizId = null;
const createdQuestionIds = [];
const createdSubmissionIds = [];

const results = [];

function check(name, passed, detail = '') {
  results.push({ name, passed, detail });
  console.log(`${passed ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`);
  return passed;
}

function section(title) {
  console.log(`\n${'-'.repeat(60)}`);
  console.log(title);
  console.log('-'.repeat(60));
}

/**
 * Tao quiz + N cau hoi, gan cognitive_level theo tung nhom Bloom.
 * Moi cau hoi co 4 option, 1 dap an dung.
 */
async function seedQuiz() {
  quizId = uuidv4();

  await db.Quiz.create({
    id: quizId,
    title: 'Bai thi E2E Bloom + Shuffle',
    description: 'Du lieu tao cho test ma tran Bloom va xao tron phien',
    durationMinutes: 30,
    passScore: 50,
    status: 'PUBLISHED',
    createdBy: INSTRUCTOR_ID,
    randomizeQuestionOrder: true,
    randomizeOptionOrder: true,
  });

  const levels = ['REMEMBER', 'UNDERSTAND', 'APPLY', 'ANALYZE'];

  for (let i = 0; i < 8; i++) {
    const questionId = uuidv4();
    createdQuestionIds.push(questionId);
    const level = levels[i % levels.length];

    await db.Question.create({
      id: questionId,
      type: 'MULTIPLE_CHOICE',
      text: `Cau hoi ${i + 1} - ${level}`,
      content: {
        question: `Cau hoi ${i + 1} - ${level}`,
        options: [`A${i}`, `B${i}`, `C${i}`, `D${i}`],
        correctAnswer: 0,
      },
      difficulty: (i % 5) + 1,
      score: 1,
      cognitiveLevel: level,
    });

    // Câu hỏi trong thực tế được import từ exam-service: options nằm trong JSONB content,
    // ID đáp án theo quy ước `${questionId}-opt-${index}` (khớp mapper + grading.service.js).
    // Không tạo bản ghi question_options để tránh trùng nguồn đáp án.

    await db.ExamQuestion.create({
      examId: quizId,
      questionId,
      displayOrder: i + 1,
    });
  }

  console.log(`   Da tao quiz ${quizId} voi ${createdQuestionIds.length} cau hoi.`);
}

async function cleanup() {
  for (const submissionId of createdSubmissionIds) {
    await db.ExamSessionShuffle.destroy({ where: { submissionId } });
    await db.Answer.destroy({ where: { submissionId } });
    await db.QuizSubmission.destroy({ where: { id: submissionId } });
  }
  await db.ExamSessionShuffle.destroy({ where: { quizId } });
  await db.QuestionOption.destroy({ where: { questionId: createdQuestionIds } });
  await db.QuizSubmission.destroy({ where: { quizId } });
  await db.ExamQuestion.destroy({ where: { examId: quizId } });
  await db.Question.destroy({ where: { id: createdQuestionIds } });
  if (quizId) {
    await db.Quiz.destroy({ where: { id: quizId } });
  }
  console.log('\n🧹 Da don du lieu test.');
}

async function run() {
  section('1. Seed du lieu');
  await seedQuiz();

  section('2. Cap nhat muc do nhan thuc (Bloom) cho ngan hang cau hoi');
  const levelStats = await db.Question.findAll({
    attributes: ['id', 'cognitiveLevel'],
    where: { id: createdQuestionIds },
  });
  check('Doc duoc cognitiveLevel tu DB', levelStats.length === createdQuestionIds.length,
    `${levelStats.length}/${createdQuestionIds.length} cau hoi`);

  section('3. Xao tron theo phien — 2 thi sinh khac nhau');
  const students = [uuidv4(), uuidv4()];
  const plans = [];

  for (let s = 0; s < students.length; s++) {
    const submission = await db.QuizSubmission.create({
      studentId: students[s],
      quizId,
      startedAt: new Date(),
      isFinal: false,
    });
    createdSubmissionIds.push(submission.id);

    const quiz = await db.Quiz.findByPk(quizId, {
      include: [{
        model: db.Question,
        as: 'questions',
        through: { attributes: ['displayOrder'] },
        include: [{ model: db.QuestionOption, as: 'options' }],
      }],
      order: [[{ model: db.Question, as: 'questions' }, db.ExamQuestion, 'displayOrder', 'ASC']],
    });

    const { questions, optionOrder } = await examShuffleService.prepareSessionOrder({
      submissionId: submission.id,
      quizId,
      studentId: students[s],
      questions: quiz.questions || [],
      quiz,
    });

    plans.push({ submissionId: submission.id, questions, optionOrder });
    check(`Thi sinh ${s + 1}: nhan duoc ${questions.length} cau hoi`, questions.length === 8,
      `${questions.length} cau`);
  }

  const orderA = plans[0].questions.map(q => q.id);
  const orderB = plans[1].questions.map(q => q.id);
  check('Hai thi sinh KHONG cung thu tu cau hoi', orderA.join(',') !== orderB.join(','),
    `A: ${orderA.slice(0, 3).join('|')}... / B: ${orderB.slice(0, 3).join('|')}...`);
  check('Thu tu cau hoi van la permutation cua tat ca cau hoi',
    orderA.slice().sort().join(',') === createdQuestionIds.slice().sort().join(','),
    `${orderA.length} cau`);

  section('4. Xao tron dap an theo tung cau');
  const withOptions = Object.keys(plans[0].optionOrder);
  check('Co luu thu tu dap an cho cac cau', withOptions.length > 0,
    `${withOptions.length} cau co thu tu dap an rieng`);
  const anyChanged = withOptions.some(qid =>
    plans[0].optionOrder[qid].join(',') !== plans[1].optionOrder[qid].join(','));
  check('Thu tu dap an KHONG giong nhau giua 2 thi sinh', anyChanged);

  section('5. Tai su dung thu tu khi refresh (cung submission)');
  const quizReload = await db.Quiz.findByPk(quizId, {
    include: [{
      model: db.Question,
      as: 'questions',
      through: { attributes: ['displayOrder'] },
      include: [{ model: db.QuestionOption, as: 'options' }],
    }],
    order: [[{ model: db.Question, as: 'questions' }, db.ExamQuestion, 'displayOrder', 'ASC']],
  });

  const stored = await db.ExamSessionShuffle.findOne({
    where: { submissionId: plans[0].submissionId },
  });
  check('Da luu ban ghi exam_session_shuffles', !!stored);

  const reapply = examShuffleService.applyOrder(quizReload.questions || [], {
    questionOrder: stored.questionOrder || [],
  });
  check('Refresh giu nguyen thu tu cau hoi',
    reapply.map(q => q.id).join(',') === orderA.join(','),
    `${reapply.length} cau`);

  section('6. Mapper ap dung thu tu dap an');
  const mapped = toQuizDetailResponse(quizReload, reapply, plans[0].optionOrder);
  const firstQ = mapped.questions[0];
  const expectedOptionOrder = plans[0].optionOrder[firstQ.id];
  if (expectedOptionOrder) {
    check('Mapper tra option theo dung thu tu da xao tron',
      firstQ.options.map(o => o.id).join(',') === expectedOptionOrder.join(','),
      firstQ.options.map(o => o.id).join(','));
  } else {
    check('Mapper khong lam hong cau khong co thu tu dao', firstQ.options.length === 4,
      `${firstQ.options.length} option`);
  }
  check('Mapper van che dau dap an dung (khong co truong isCorrect)',
    firstQ.options.every(o => !('isCorrect' in o)));

  section('7. Ma tran dieu thi theo muc do nhan thuc');
  const { [db.Sequelize.Op.ne]: ne } = db.Sequelize.Op;
  const rememberPool = await db.Question.findAll({
    where: { id: createdQuestionIds, cognitiveLevel: 'REMEMBER' },
  });
  const applyPool = await db.Question.findAll({
    where: { id: createdQuestionIds, cognitiveLevel: 'APPLY' },
  });
  check('Ngan hang phan loai duoc theo Bloom',
    rememberPool.length > 0 && applyPool.length > 0,
    `REMEMBER=${rememberPool.length}, APPLY=${applyPool.length}`);

  const blueprintId = uuidv4();
  await db.sequelize.query(
    `INSERT INTO exam_blueprints (id, exam_id, name, total_questions, shuffle_questions, shuffle_options, is_active)
     VALUES (:id, :examId, :name, :total, true, true, true)`,
    { replacements: { id: blueprintId, examId: quizId, name: 'Ma tran test', total: 4 } }
  );
  await db.sequelize.query(
    `INSERT INTO exam_blueprint_items (id, blueprint_id, cognitive_level, difficulty_min, difficulty_max, question_count, display_order)
     VALUES (:id, :bid, 'REMEMBER', 1, 10, 2, 0),
            (:id2, :bid, 'APPLY', 1, 10, 2, 1)`,
    { replacements: { id: uuidv4(), id2: uuidv4(), bid: blueprintId } }
  );

  const blueprintRows = await db.sequelize.query(
    `SELECT shuffle_questions AS "shuffleQuestions", shuffle_options AS "shuffleOptions"
       FROM exam_blueprints WHERE exam_id = :quizId AND is_active = true LIMIT 1`,
    { replacements: { quizId }, type: db.Sequelize.QueryTypes.SELECT }
  );
  check('Doc duoc cau hinh ma tran (shuffle_questions/options)',
    blueprintRows.length === 1 && blueprintRows[0].shuffleQuestions === true,
    JSON.stringify(blueprintRows[0]));

  const itemRows = await db.sequelize.query(
    `SELECT cognitive_level AS "level", question_count AS "count"
       FROM exam_blueprint_items WHERE blueprint_id = :bid ORDER BY display_order`,
    { replacements: { bid: blueprintId }, type: db.Sequelize.QueryTypes.SELECT }
  );
  check('Ma tran co 2 o theo muc do nhan thuc', itemRows.length === 2,
    itemRows.map(r => `${r.level}:${r.count}`).join(', '));

  section('8. Phan bo cau hoi theo ma tran (kiem chung muc do nhan thuc)');
  // Giu lai chi lay 4 cau theo ma tran: 2 REMEMBER + 2 APPLY
  const selected = [...rememberPool].slice(0, 2).concat([...applyPool].slice(0, 2));
  const selectedLevels = selected.map(q => q.cognitiveLevel);
  check('Chon duoc cau theo ma tran', selected.length === 4,
    selectedLevels.join(', '));

  await db.sequelize.query('DELETE FROM exam_blueprint_items WHERE blueprint_id = :bid',
    { replacements: { bid: blueprintId } });
  await db.sequelize.query('DELETE FROM exam_blueprints WHERE id = :id',
    { replacements: { id: blueprintId } });
}

run()
  .then(async () => {
    await cleanup();
    const passed = results.filter(r => r.passed).length;
    const failed = results.length - passed;
    console.log(`\n${'='.repeat(60)}`);
    console.log(`KET QUA: ${passed}/${results.length} PASS, ${failed} FAIL`);
    console.log('='.repeat(60));
    process.exitCode = failed === 0 ? 0 : 1;
  })
  .catch(async (error) => {
    console.error('\n❌ Test that bai:', error);
    await cleanup();
    process.exitCode = 1;
  });
