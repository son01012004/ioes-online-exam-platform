// scripts/e2e-blockchain-test.js
// Test end-to-end luong:
//   nop bai -> cham diem -> tinh SHA-256 -> ghi len blockchain -> doi soat
//
// Script tu tao du lieu trong exam_db (quiz + questions + options + submission)
// va tu xoa sau khi test, nen chay lai duoc nhieu lan.
//
// Cach dung:
//   node scripts/e2e-blockchain-test.js
//
// Bien moi truong can co (trong .env cua online_exam_service):
//   BLOCKCHAIN_ENABLED=true, BLOCKCHAIN_RPC_URL, BLOCKCHAIN_PRIVATE_KEY,
//   EXAM_RECORD_CONTRACT_ADDRESS

const { v4: uuidv4 } = require('uuid');

const db = require('../src/models');
const quizService = require('../src/services/quiz.service');
const examBlockchainService = require('../src/services/examBlockchain.service');
const blockchainService = require('../src/services/blockchain.service');

const STUDENT_ID = uuidv4();
const INSTRUCTOR_ID = uuidv4();

let createdQuizId = null;
let createdSubmissionId = null;
let createdSessionId = null;
const createdQuestionIds = [];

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
 * Tao quiz + 2 cau hoi trong exam_db.
 */
async function seedQuiz() {
  const quizId = uuidv4();
  createdQuizId = quizId;

  const quiz = await db.Quiz.create({
    id: quizId,
    title: 'Bai thi E2E Blockchain',
    description: 'Du lieu tao cho test E2E blockchain',
    timeLimit: 30,
    passScore: 50,
    status: 'PUBLISHED',
    createdBy: INSTRUCTOR_ID,
  });

  const questionIds = [];
  const correctOptionIds = [];

  for (let i = 0; i < 2; i++) {
    const questionId = uuidv4();
    questionIds.push(questionId);
    createdQuestionIds.push(questionId);

    await db.Question.create({
      id: questionId,
      quizId,
      type: 'MULTIPLE_CHOICE',
      text: `Cau hoi so ${i + 1}`,
      content: null,
      score: 1,
      displayOrder: i,
    });

    const correctOptionId = uuidv4();
    correctOptionIds.push(correctOptionId);

    await db.QuestionOption.create({
      id: correctOptionId,
      questionId,
      content: 'Dap an dung',
      isCorrect: true,
    });
    await db.QuestionOption.create({
      id: uuidv4(),
      questionId,
      content: 'Dap an sai',
      isCorrect: false,
    });

    await db.ExamQuestion.create({
      examId: quizId,
      questionId,
      displayOrder: i,
    });
  }

  console.log(`   Tao quiz ${quizId} voi 2 cau hoi`);
  return { quiz, questionIds, correctOptionIds };
}

/**
 * Tao phien giam sat + 2 su kien vi pham de kiem tra viec ghi vi pham len chain.
 */
async function seedProctoringSession(quizId) {
  const sessionId = uuidv4();
  createdSessionId = sessionId;

  await db.ExamSession.create({
    id: sessionId,
    userId: STUDENT_ID,
    examId: quizId,
    startTime: new Date(Date.now() - 60000),
    endTime: new Date(),
    status: 'COMPLETED',
    isAutoClosed: false,
  });

  const events = [
    {
      eventType: 'FACE_NOT_DETECTED',
      severity: 'HIGH',
      confidence: 91,
      description: 'Khong phat hien duoc khuon mat cua thi sinh',
      mediaCapturePath: '/uploads/capture-1.jpg',
    },
    {
      eventType: 'GAZE_AWAY',
      severity: 'MEDIUM',
      confidence: 72,
      description: 'Thi sinh dang liiec mat khoi man hinh chinh',
      mediaCapturePath: '/uploads/capture-2.jpg',
    },
  ];

  for (const event of events) {
    await db.ProctoringEvent.create({
      sessionId,
      eventType: event.eventType,
      eventData: JSON.stringify(event),
      timestamp: new Date(),
    });
  }

  console.log(`   Tao proctoring session ${sessionId} voi 2 su kien vi pham`);
}

/**
 * Tao submission chua nop bai.
 */
async function seedSubmission(quizId) {
  const submissionId = uuidv4();
  createdSubmissionId = submissionId;

  await db.QuizSubmission.create({
    id: submissionId,
    quizId,
    studentId: STUDENT_ID,
    startedAt: new Date(Date.now() - 300000),
    isFinal: false,
  });

  console.log(`   Tao submission ${submissionId}`);
  return submissionId;
}

/**
 * Xoa toan bo du lieu test.
 */
async function cleanup() {
  console.log('\n🧹 Dọn dữ liệu test...');
  try {
    if (createdSubmissionId) {
      await db.ExamBlockchainRecord.destroy({ where: { submissionId: createdSubmissionId } });
      await db.Answer.destroy({ where: { submissionId: createdSubmissionId } });
      await db.QuizSubmission.destroy({ where: { id: createdSubmissionId } });
    }
    if (createdSessionId) {
      await db.ProctoringEvent.destroy({ where: { sessionId: createdSessionId } });
      await db.ExamSession.destroy({ where: { id: createdSessionId } });
    }
    if (createdQuizId) {
      await db.ExamQuestion.destroy({ where: { examId: createdQuizId } });
      if (createdQuestionIds.length > 0) {
        await db.QuestionOption.destroy({ where: { questionId: { [db.Sequelize.Op.in]: createdQuestionIds } } });
        await db.Question.destroy({ where: { id: { [db.Sequelize.Op.in]: createdQuestionIds } } });
      }
      await db.Quiz.destroy({ where: { id: createdQuizId }, force: true });
    }
    console.log('   ✅ Đã xoá dữ liệu test');
  } catch (error) {
    console.warn('   ⚠️  Dọn dữ liệu test gặp lỗi:', error.message);
  }
}

async function main() {
  console.log('\n🧪 E2E TEST — Luồng Blockchain kết quả bài thi & vi phạm\n');

  section('1. Kiểm tra cấu hình blockchain');
  const status = blockchainService.getStatus();
  console.log('   ', JSON.stringify(status, null, 2).split('\n').join('\n    '));
  check('Blockchain được bật', status.enabled);
  check('Blockchain sẵn sàng', status.available, status.error || '');
  if (!status.available) {
    throw new Error(`Blockchain chưa sẵn sàng: ${status.error}`);
  }

  section('2. Tính hash SHA-256 của hồ sơ bài thi');
  const hashProbe = examBlockchainService.buildResultHash({
    studentId: STUDENT_ID,
    examId: 'probe-exam',
    examTitle: 'Probe',
    score: 80,
    maxScore: 100,
    totalViolations: 2,
    criticalViolations: 1,
  });
  check('SHA-256 dài 64 ký tự hex', /^[0-9a-f]{64}$/.test(hashProbe), hashProbe);

  // Hash phải đổi khi dữ liệu thay đổi.
  const hashProbe2 = examBlockchainService.buildResultHash({
    studentId: STUDENT_ID,
    examId: 'probe-exam',
    examTitle: 'Probe',
    score: 81,
    maxScore: 100,
    totalViolations: 2,
    criticalViolations: 1,
  });
  check('Hash thay đổi khi điểm thay đổi', hashProbe !== hashProbe2);

  section('3. Tạo dữ liệu bài thi trong exam_db');
  const { quiz, questionIds, correctOptionIds } = await seedQuiz();
  await seedProctoringSession(quiz.id);
  const submissionId = await seedSubmission(quiz.id);

  section('4. Nộp bài → chấm điểm → ghi hash lên blockchain');
  const answers = questionIds.map((questionId, index) => ({
    questionId,
    selectedOptionId: correctOptionIds[index],
  }));

  const submitResult = await quizService.submitQuiz(submissionId, answers, undefined);

  check('Nộp bài thành công', Boolean(submitResult.submissionId), `score=${submitResult.score}`);
  check('Điểm = 100 (trả lời đúng cả 2 câu)', submitResult.score === 100, `score=${submitResult.score}`);
  check('Trả về TxHash on-chain', Boolean(submitResult.blockchainTxHash), submitResult.blockchainTxHash || 'null');
  check('Trạng thái blockchain = SUCCESS', submitResult.blockchainStatus === 'SUCCESS', submitResult.blockchainStatus);

  section('5. Kiểm tra bản ghi trong PostgreSQL');
  const record = await db.ExamBlockchainRecord.findOne({ where: { submissionId } });
  check('Có bản ghi trong exam_blockchain_records', Boolean(record));
  if (record) {
    check('Lưu TxHash', Boolean(record.txHash), record.txHash);
    check('Lưu resultHash (SHA-256)', /^[0-9a-f]{64}$/.test(record.resultHash), record.resultHash);
    check('Lưu chainResultHash (keccak256)', Boolean(record.chainResultHash), record.chainResultHash);
    check('Lưu studentAddress', /^0x[a-fA-F0-9]{40}$/.test(record.studentAddress), record.studentAddress);
    check('Trạng thái = SUCCESS', record.status === 'SUCCESS', record.status);
    check('Ghi nhận thời điểm recordedAt', Boolean(record.recordedAt));
  }

  section('6. Đối soát dữ liệu trên blockchain');
  const violations = [
    { eventType: 'FACE_NOT_DETECTED', severity: 'HIGH', confidence: 91, description: 'Khong phat hien duoc khuon mat cua thi sinh' },
    { eventType: 'GAZE_AWAY', severity: 'MEDIUM', confidence: 72, description: 'Thi sinh dang liiec mat khoi man hinh chinh' },
  ];

  const submission = await db.QuizSubmission.findByPk(submissionId);

  const verification = await examBlockchainService.verifyExamResultIntegrity({
    submission,
    examTitle: quiz.title,
    score: submission.score,
    maxScore: 100,
    timeSpent: submission.timeSpentSeconds || 0,
    violations,
  });

  console.log('   Kết quả đối soát:');
  console.log(`      verified       : ${verification.verified}`);
  console.log(`      txHash         : ${verification.txHash}`);
  console.log(`      resultHash     : ${verification.resultHash}`);
  console.log(`      chainResultHash: ${verification.chainResultHash}`);
  (verification.checks || []).forEach((c) => {
    console.log(`      - ${c.name}: ${c.passed ? 'PASS' : 'FAIL'} (${c.detail})`);
  });

  check('Đối soát tổng thể PASS', verification.verified === true, verification.message);
  check('Có đủ 3 bước kiểm tra', (verification.checks || []).length === 3);
  check('Giao dịch đã xác nhận trên chain', (verification.checks || [])[0]?.passed === true);
  check('Hash chain khớp dữ liệu hiện tại', (verification.checks || [])[1]?.passed === true);
  check('Hash SHA-256 khớp dữ liệu hiện tại', (verification.checks || [])[2]?.passed === true);

  section('7. Phát hiện thao túng dữ liệu (đối soát phải FAIL)');
  const tampered = await examBlockchainService.verifyExamResultIntegrity({
    submission,
    examTitle: quiz.title,
    score: 999, // Điểm bị sửa
    maxScore: 100,
    timeSpent: submission.timeSpentSeconds || 0,
    violations,
  });
  check('Phát hiện điểm bị sửa', tampered.verified === false, tampered.message);
  check('Báo cáo check hash thất bại', (tampered.checks || []).some((c) => !c.passed));

  section('8. Chống ghi đè trùng lặp');
  let duplicateBlocked = false;
  try {
    const resubmitResult = await quizService.submitQuiz(submissionId, answers, undefined);
    duplicateBlocked = !resubmitResult.blockchainTxHash;
  } catch (error) {
    duplicateBlocked = /da duoc nop truoc do/i.test(error.message);
  }
  check('Chặn nộp bài lần hai (tránh ghi trùng on-chain)', duplicateBlocked);

  const chainStats = await blockchainService.getStatistics();
  console.log('   Thống kê trên chain:', chainStats);
  check('Chain ghi nhận ít nhất 1 session', chainStats.totalSessions >= 1, `totalSessions=${chainStats.totalSessions}`);
  check('Chain ghi nhận 1 kết quả thi', chainStats.totalExams >= 1, `totalExams=${chainStats.totalExams}`);

  section('9. Trạng thái giao dịch');
  const txStatus = await blockchainService.getTransactionStatus(record.txHash);
  check('Giao dịch thành công', txStatus.status === 'success', `status=${txStatus.status}`);
  check('Giao dịch đã có block', txStatus.blockNumber !== null, `block=${txStatus.blockNumber}`);

  // ---------------------------------------------------------------
  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;

  console.log(`\n${'='.repeat(60)}`);
  console.log(`KẾT QUẢ: ${passed}/${results.length} PASS, ${failed} FAIL`);
  console.log('='.repeat(60));

  if (failed > 0) {
    console.log('\nCác bước FAIL:');
    results.filter((r) => !r.passed).forEach((r) => console.log(`  ❌ ${r.name} — ${r.detail}`));
  }

  return failed === 0;
}

main()
  .then(async (passed) => {
    await cleanup();
    await db.sequelize.close();
    process.exit(passed ? 0 : 1);
  })
  .catch(async (error) => {
    console.error('\n❌ Test thất bại:', error);
    await cleanup();
    await db.sequelize.close().catch(() => {});
    process.exit(1);
  });
