// file: src/services/quiz.service.js

const db = require('../models');
const gradingService = require('./grading.service');
const proctoringIntegrationService = require('./proctoring.integration');
const examBlockchainService = require('./examBlockchain.service');
const examShuffleService = require('./examShuffle.service');
const { resolveCorrectAnswerIndex } = require('../utils/correctAnswer');

// ==========================================
// 1. IMPORT KAFKA PRODUCER ĐỂ GỬI THÔNG BÁO
// ==========================================
const notificationProducer = require('./notification.producer');
const examPassedProducer = require('./examPassed.producer');
const axios = require('axios');

// Leaderboard service base URL
const LEADERBOARD_URL = process.env.LEADERBOARD_SERVICE_URL || 'http://localhost:9018';

/**
 * Tinh toan va luu ranking/percentile cho submission.
 * studentId da la UUID (BigInt da chuyen sang UUID theo exam_db ERD).
 */
async function calculateAndStoreRanking(quizId, submissionId, studentId, score) {
  try {
    const allSubmissions = await db.QuizSubmission.findAll({
      where: {
        quizId,
        submittedAt: { [db.Sequelize.Op.ne]: null }
      },
      attributes: ['id', 'score'],
      order: [['score', 'DESC']]
    });

    const totalSubmissions = allSubmissions.length;
    const rank = allSubmissions.findIndex(s => s.id === submissionId) + 1;
    const submissionsWithLowerScore = allSubmissions.filter(s => s.score < score).length;
    const percentile = totalSubmissions > 1
      ? Math.round((submissionsWithLowerScore / (totalSubmissions - 1)) * 100)
      : 100;

    // Bảng quiz_rankings có UNIQUE (quiz_id, student_id) nên không dùng upsert
    // (Sequelize sẽ ON CONFLICT (id) và gặp lỗi duplicate key).
    const [ranking] = await db.QuizRanking.findOrCreate({
      where: { quizId, studentId },
      defaults: { submissionId, percentile, rank, totalSubmissions },
    });

    await ranking.update({ submissionId, percentile, rank, totalSubmissions });
  } catch (error) {
    console.error('Error calculating ranking:', error);
  }
}

/**
 * Luu ket qua bai thi vao leaderboard service (stats + exam history).
 */
async function saveExamResultToLeaderboard(userId, submissionId, quizId, score, timeSpentSeconds, quizTitle) {
  try {
    await axios.post(`${LEADERBOARD_URL}/api/user/exams/${userId}`, {
      examId: quizId,
      examName: quizTitle || 'Quiz',
      score: score,
      maxScore: 100,
      durationMinutes: timeSpentSeconds ? Math.ceil(timeSpentSeconds / 60) : null
    }, { timeout: 5000 });
    console.log(`[LEADERBOARD] Saved exam result for user ${userId}`);
  } catch (error) {
    console.warn(`[LEADERBOARD] Failed to save exam result: ${error.message}`);
  }
}

/**
 * Cong EXP cho nguoi dung tren leaderboard service khi dat bai thi.
 */
async function grantXpToLeaderboard(userId, amount, source, description) {
  try {
    await axios.post(`${LEADERBOARD_URL}/api/user/progress/${userId}/xp`, {
      amount,
      source,
      description
    }, { timeout: 5000 });
    console.log(`[LEADERBOARD] Granted ${amount} XP to user ${userId}`);
  } catch (error) {
    console.warn(`[LEADERBOARD] Failed to grant XP: ${error.message}`);
  }
}

/**
 * Xu ly logic khi sinh vien bat dau lam bai.
 * studentId den tu JWT (identity_db users.id = UUID).
 */
async function startQuiz(userId, quizId, authToken) {
  const quiz = await db.Quiz.findByPk(quizId);
  if (!quiz) {
    throw new Error(`Khong tim thay bai quiz voi ID: ${quizId}`);
  }

  // Kiem tra submission chua nop (dung submittedAt thay vi status)
  const existingSubmission = await db.QuizSubmission.findOne({
    where: {
      studentId: userId,
      quizId,
      submittedAt: { [db.Sequelize.Op.eq]: null }
    }
  });

  if (existingSubmission) {
    const quizWithDetails = await db.Quiz.findByPk(quizId, {
      include: {
        model: db.Question,
        as: 'questions',
        through: { attributes: ['displayOrder'] },
        include: {
          model: db.QuestionOption,
          as: 'options',
        },
      },
      order: [
        [{ model: db.Question, as: 'questions' }, db.ExamQuestion, 'displayOrder', 'ASC'],
      ],
    });

    // ✨ Áp lại đúng thứ tự xáo trộn đã lưu của phiên này (nếu có) để thí sinh
    // thấy đề giống hệt lúc bắt đầu, kể cả khi refresh.
    const existingShuffle = await db.ExamSessionShuffle.findOne({
      where: { submissionId: existingSubmission.id },
    });
    let optionOrder = {};
    if (existingShuffle) {
      optionOrder = existingShuffle.optionOrder || {};
      quizWithDetails.questions = examShuffleService.applyOrder(
        quizWithDetails.questions || [],
        { questionOrder: existingShuffle.questionOrder || [] }
      );
    }

    const error = new Error('Ban da bat dau bai thi nay roi va chua hoan thanh.');
    error.submissionId = existingSubmission.id;
    error.quizDetails = quizWithDetails;
    error.optionOrder = optionOrder;
    error.isConflict = true;
    throw error;
  }

  // Kiem tra gioi han so luot thi (max_attempts). Neu da nop du so luot thi
  // thi sinh khong duoc tao phien moi.
  const maxAttempts = quiz.maxAttempts;
  if (maxAttempts != null && maxAttempts > 0) {
    const submittedAttempts = await db.QuizSubmission.count({
      where: {
        studentId: userId,
        quizId,
        submittedAt: { [db.Sequelize.Op.ne]: null }
      }
    });

    if (submittedAttempts >= maxAttempts) {
      const error = new Error(
        `Ban da hoan thanh bai thi nay roi va da dung so luot choi toi da (${maxAttempts}).`
      );
      error.isMaxAttempts = true;
      throw error;
    }
  }

  // Tao submission moi
  const newSubmission = await db.QuizSubmission.create({
    studentId: userId,
    quizId,
    startedAt: new Date(),
    isFinal: false,
  });

  // Goi proctoring service
  if (authToken) {
    try {
      await proctoringIntegrationService.startMonitoringSession(userId, quizId, authToken);
    } catch (proctoringError) {
      console.warn('Canh bao: Khong the khoi dong dich vu giam sat, nhung van cho phep thi.',
        proctoringError.message);
    }
  }

  // Lay cau hoi de tra ve cho Frontend
  const quizWithDetails = await db.Quiz.findByPk(quizId, {
    include: {
      model: db.Question,
      as: 'questions',
      through: { attributes: ['displayOrder'] },
      include: {
        model: db.QuestionOption,
        as: 'options',
      },
    },
    order: [
      [{ model: db.Question, as: 'questions' }, db.ExamQuestion, 'displayOrder', 'ASC'],
    ],
  });

  // ✨ Xáo trộn thứ tự câu hỏi / đáp án theo từng phiên làm bài.
  // Thứ tự đã sinh được lưu theo submissionId nên refresh bài vẫn giữ nguyên.
  const { questions: orderedQuestions, optionOrder } = await examShuffleService.prepareSessionOrder({
    submissionId: newSubmission.id,
    quizId,
    studentId: userId,
    questions: quizWithDetails.questions || [],
    quiz,
  });

  quizWithDetails.questions = orderedQuestions;
  quizWithDetails.sessionOptionOrder = optionOrder;

  return {
    submissionId: newSubmission.id,
    quizDetails: quizWithDetails,
    optionOrder,
  };
}

/**
 * Xu ly logic khi sinh vien nop bai.
 * 1. Cap nhat submission voi cau tra loi.
 * 2. Luu chi tiet tung cau tra loi vao bang answers (exam_db).
 * 3. Cham diem tu dong.
 * 4. Tinh ranking.
 */
async function submitQuiz(submissionId, answers, authHeader) {
  const submission = await db.QuizSubmission.findByPk(submissionId);

  if (!submission) {
    throw new Error(`Khong tim thay bai lam voi ID: ${submissionId}`);
  }

  // Kiem tra da nop chua (dung submittedAt thay vi status)
  if (submission.submittedAt) {
    throw new Error('Bai thi nay da duoc nop truoc do.');
  }

  // --- Tim proctoring session truoc khi cap nhat submission ---
  // Doc thang tu DB (exam_db) de khong phu thuoc trang thai in-memory cua proctoring-service
  // (sau khi restart service, danh sach session "active" se bi mat).
  let proctoringSession = null;
  try {
    proctoringSession = await db.ExamSession.findOne({
      where: {
        examId: submission.quizId,
        userId: submission.studentId
      },
      order: [['startTime', 'DESC']],
    });
  } catch (error) {
    console.warn('[QUIZ SERVICE] Khong the tim proctoring session (non-critical):', error.message || error);
  }

  const proctoringSessionId = proctoringSession?.id || null;
  // Session da bi he thong tu dong cap -> bai thi khong duoc cong diem.
  const isAutoBlocked = Boolean(proctoringSession?.isAutoClosed);

  // --- Luu chi tiet cau tra vao bang answers (exam_db) ---
  // Xoa cau tra loi cu (phong resubmit)
  await db.Answer.destroy({ where: { submissionId: submission.id } });

  // -------------------------------------------------------------
  // ĐÃ SỬA LỖI DATABASE Ở ĐÂY: Hỗ trợ cả 2 tên biến từ Frontend gửi lên
  // -------------------------------------------------------------
  const answerRecords = answers.map(answer => ({
    submissionId: submission.id,
    questionId: answer.questionId,
    selectedAnswer: answer.selectedOptionId || answer.selectedAnswer,
    score: null,
    isCorrect: null,
  }));

  await db.Answer.bulkCreate(answerRecords);

  // --- Cap nhat submission ---
  const submittedAt = new Date();
  submission.answers = JSON.stringify(answers);
  submission.submittedAt = submittedAt;
  submission.isFinal = true;

  if (submission.startedAt) {
    submission.timeSpentSeconds = Math.round((submittedAt - submission.startedAt) / 1000);
  }

  await submission.save();

  // --- Cham diem tu dong ---
  const gradingResult = await gradingService.autoGrade(submissionId);
  const finalScore = isAutoBlocked ? 0 : gradingResult.score;

  await db.QuizSubmission.update(
    {
      correctAnswers: isAutoBlocked ? 0 : gradingResult.correctAnswers,
      wrongAnswers: isAutoBlocked ? gradingResult.totalQuestions : gradingResult.wrongAnswers,
      totalQuestions: gradingResult.totalQuestions,
      score: finalScore
    },
    { where: { id: submissionId } }
  );

  if (isAutoBlocked) {
    console.warn(`[QUIZ SERVICE] Submission ${submissionId} bi truong diem vi phien giam sat da bi auto-close`);
  }

  // --- Lay quiz title de luu vao leaderboard (phai lay TRUOC khi dung) ---
  let quizTitle = 'Unknown Quiz';
  let passScore = 70;
  try {
    const quiz = await db.Quiz.findByPk(submission.quizId, { attributes: ['title', 'passScore'] });
    if (quiz) {
      quizTitle = quiz.title || quizTitle;
      passScore = quiz.passScore || passScore;
    }
  } catch (e) { /* ignore */ }

  // --- Tinh ranking (non-blocking) ---
  try {
    await calculateAndStoreRanking(submission.quizId, submissionId, submission.studentId, finalScore);
  } catch (error) {
    console.error('Lỗi tính ranking:', error.message);
  }

  // --- Luu ket qua thi vao leaderboard (non-blocking) ---
  try {
    await saveExamResultToLeaderboard(submission.studentId, submissionId, submission.quizId, finalScore, submission.timeSpentSeconds, quizTitle);
  } catch (error) {
    console.error('Lỗi luu ket qua vao leaderboard:', error.message);
  }

  if (finalScore >= passScore) {
    try {
      await grantXpToLeaderboard(
        submission.studentId,
        50,
        'EXAM_PASS',
        `Hoàn thành bài thi: ${quizTitle}`
      );
    } catch (error) {
      console.warn('Lỗi cong EXP leaderboard:', error.message);
    }

    // --- Phát sự kiện đỗ kỳ thi lên Kafka (non-blocking) ---
    // profile-service consume topic exam.passed để cộng examsPassed và điểm cho profile.
    try {
      await examPassedProducer.sendExamPassed({
        examId: submission.quizId.toString(),
        userId: submission.studentId.toString(),
        examTitle: quizTitle,
        score: finalScore,
      });
    } catch (error) {
      console.warn('Khong the gui su kien exam.passed (non-critical):', error.message || error);
    }

    // --- Thong bao cho hoc sinh biet da du (non-blocking) ---
    try {
      await notificationProducer.sendNotification({
        recipientUserId: submission.studentId.toString(),
        title: 'Chúc mừng bạn đã vượt qua bài thi',
        content: `Bạn đã đạt ${finalScore} điểm bài thi "${quizTitle}".`,
        type: 'SUCCESS',
        severity: 'medium',
        extraData: {
          submissionId: submission.id.toString(),
          quizId: submission.quizId.toString(),
          score: finalScore.toString(),
        },
      });
    } catch (error) {
      console.warn('Khong the gui thong bao nop bai (non-critical):', error.message || error);
    }
  }

  // --- Hoan tat proctoring session (non-blocking) ---
  if (proctoringSessionId) {
    //exam_sessions do proctoring-service so huu: chi lui day, khong ghi truc tiep.
    // completeMonitoringSession se gan submissionId va chuyen status sang COMPLETED.
    try {
      await proctoringIntegrationService.completeMonitoringSession(proctoringSessionId, authHeader || undefined, submission.id);
    } catch (error) {
      console.warn('Khong the hoan tat phien giam sat (non-critical):', error.message || error);
    }
  }

  // --- Ghi bang chung ket qua bai thi len blockchain (non-blocking) ---
  // Sau khi cham diem xong: tinh SHA-256 ho so bai thi, day giao dich len
  // Smart Contract ExamRecord va luu TxHash vao exam_blockchain_records.
  // Fail o day khong lam fail viec nop bai cua sinh vien.
  let blockchainRecord = null;
  try {
    const violations = await getProctoringViolationsForSubmission(submission);
    blockchainRecord = await examBlockchainService.recordExamResultOnChain({
      submission,
      examTitle: quizTitle,
      score: finalScore,
      maxScore: 100,
      timeSpent: submission.timeSpentSeconds || 0,
      isBlocked: isAutoBlocked,
      violations,
    });
  } catch (error) {
    console.warn('Khong the ghi ket qua bai thi len blockchain (non-critical):', error.message || error);
  }

  return {
    submissionId,
    score: finalScore,
    scoreRaw: finalScore,
    isBlocked: isAutoBlocked,
    blockchainTxHash: blockchainRecord?.txHash || null,
    blockchainStatus: blockchainRecord?.status || null,
    message: isAutoBlocked
      ? "Bai thi da bi dung do vi pham. Diem tren bi triu 0."
      : "Nop bai va cham diem thanh cong!",
  };
}

/**
 * Lay danh sach vi pham cua mot submission (dung de ghi len blockchain).
 * Tai dung lai getProctoringInfo de khong viet lai logic doc proctoring_events.
 */
async function getProctoringViolationsForSubmission(submission) {
  try {
    const proctoring = await getProctoringInfo(submission);
    return proctoring.violations || [];
  } catch (error) {
    console.warn('Khong the tai danh sach vi pham de ghi blockchain:', error.message || error);
    return [];
  }
}

/**
 * Lay danh sach tat ca cac quiz (cho trang danh sach bai thi).
 * Chi tra ve cac exam da xuat ban (status = 'OPEN' trong exam_db).
 * exam_db status: DRAFT, SCHEDULED, OPEN, CLOSED, CANCELLED
 */
async function getAllQuizzes() {
  const quizzes = await db.Quiz.findAll({
    where: {
      status: ['PUBLISHED', 'OPEN']
    },
    attributes: ['id', 'title', 'description', 'durationMinutes', 'passScore',
      'startAt', 'endAt', 'totalQuestions', 'createdAt'],
    order: [['id', 'ASC']],
  });

  return await Promise.all(
    quizzes.map(async (quiz) => {
      const participantCount = await db.QuizSubmission.count({
        where: { quizId: quiz.id },
      });
      return { ...quiz.toJSON(), participantCount };
    })
  );
}

/**
 * Lay chi tiet quiz (khong tao submission).
 */
async function getQuizDetails(quizId) {
  console.log(`[QUIZ SERVICE] Truy vấn chi tiết ID: ${quizId}`);

  const quiz = await db.Quiz.findByPk(quizId, {
    include: {
      model: db.Question,
      as: 'questions',
      through: { attributes: ['displayOrder'] },
      include: {
        model: db.QuestionOption,
        as: 'options',
      },
    },
    order: [
      [{ model: db.Question, as: 'questions' }, db.ExamQuestion, 'displayOrder', 'ASC'],
    ],
  });

  if (!quiz) {
    throw new Error(`Khong tim thay bai quiz voi ID: ${quizId}`);
  }

  return quiz;
}

/**
 * Lay tat ca submissions cua mot student.
 * studentId tu JWT (UUID).
 */
async function getStudentSubmissions(studentId) {
  return await db.QuizSubmission.findAll({
    where: { studentId },
    order: [['id', 'DESC']],
  });
}

/**
 * Lay trang thai mot submission (tra ve ca trang thai in-progress).
 */
async function getSubmissionStatus(submissionId, userId) {
  const submission = await db.QuizSubmission.findOne({
    where: { id: submissionId, studentId: userId },
    include: [{
      model: db.Quiz,
      as: 'quiz',
      attributes: ['id', 'title', 'description', 'durationMinutes']
    }]
  });

  if (!submission) {
    return null;
  }

  return {
    id: submission.id,
    quizId: submission.quizId,
    studentId: submission.studentId,
    score: submission.score,
    submittedAt: submission.submittedAt,
    answers: submission.answers,
    status: submission.submittedAt ? 'submitted' : 'in-progress',
    startedAt: submission.startedAt,
    timeSpentSeconds: submission.timeSpentSeconds,
    correctAnswers: submission.correctAnswers,
    wrongAnswers: submission.wrongAnswers,
    totalQuestions: submission.totalQuestions,
    quiz: submission.quiz ? {
      id: submission.quiz.id,
      title: submission.quiz.title,
      description: submission.quiz.description,
      durationMinutes: submission.quiz.durationMinutes,
    } : null
  };
}

/**
 * Lay thong tin giam sat cua mot submission:
 * - phien giam sat (exam_sessions)
 * - danh sach su kien vi pham (proctoring_events)
 * Dung cho trang ket qua de hien thi "gian lan" / "bi cam".
 */
async function getProctoringInfo(submission) {
  const empty = {
    isProctored: false,
    isBlocked: false,
    autoFailReason: null,
    sessionStatus: null,
    violations: [],
  };

  try {
    let session = null;

    // Uu tien session da link truc tiep voi submission
    session = await db.ExamSession.findOne({
      where: { submissionId: submission.id },
      order: [['startTime', 'DESC']],
    });

    // Fallback: tim session theo exam + student (truong hop submit xong truoc khi link)
    if (!session) {
      session = await db.ExamSession.findOne({
        where: { examId: submission.quizId, userId: submission.studentId },
        order: [['startTime', 'DESC']],
      });
    }

    if (!session) {
      return empty;
    }

    const events = await db.ProctoringEvent.findAll({
      where: { sessionId: session.id },
      order: [['timestamp', 'ASC']],
    });

    const violations = events.map((event) => {
      let data = {};
      try {
        data = typeof event.eventData === 'string' ? JSON.parse(event.eventData) : (event.eventData || {});
      } catch {
        data = {};
      }

      return {
        eventType: event.eventType,
        severity: String(data.severity || 'MEDIUM').toUpperCase(),
        description: data.description || null,
        confidence: data.confidence ?? null,
        timestamp: event.timestamp,
        screenshotPath: data.mediaCapturePath || null,
      };
    });

    return {
      isProctored: true,
      isBlocked: Boolean(session.isAutoClosed) || session.status === 'TERMINATED',
      autoFailReason: session.autoFailReason || null,
      sessionStatus: session.status,
      violations,
    };
  } catch (error) {
    console.warn('[QUIZ SERVICE] Khong the tai thong tin giam sat:', error.message || error);
    return empty;
  }
}

/**
 * Lay ket qua chi tiet cua mot submission.
 * userId tu JWT (UUID) -> so sanh voi studentId trong exam_db (UUID).
 */
async function getSubmissionResult(submissionId, userId) {
  const submission = await db.QuizSubmission.findOne({
    where: { id: submissionId, studentId: userId },
    include: [
      {
        model: db.Quiz,
        as: 'quiz',
        include: {
          model: db.Question,
          as: 'questions',
          include: { model: db.QuestionOption, as: 'options' },
        },
      },
      { model: db.Answer, as: 'answersDetail' },
      { model: db.QuizRanking, as: 'ranking', required: false }
    ],
  });

  if (!submission) {
    throw new Error('Khong tim thay bai thi hoac ban khong co quyen xem ket qua nay');
  }

  if (!submission.submittedAt) {
    throw new Error('Bai thi nay chua nop bai');
  }

  const totalQuestions = submission.totalQuestions || submission.quiz.questions.length;
  const score = submission.score || 0;

  // --- Thong tin giam sat: vi pham (gian lan) va trang thai bi cam ---
  const proctoring = await getProctoringInfo(submission);

  const passed = proctoring.isBlocked ? false : score >= (submission.quiz.passScore || 70);

  const questionResults = submission.quiz.questions.map(question => {
    const studentAnswer = submission.answersDetail.find(a => a.questionId === question.id);

    let isCorrect = false;
    let correctOptionIds = [];
    let studentSelectedOptionId = null;
    let studentAnswerText = null;
    let optionsArray = [];

    if (studentAnswer && studentAnswer.selectedAnswer) {
      studentSelectedOptionId = studentAnswer.selectedAnswer;
    }

    // Options tu JSONB content
    if (question.content && typeof question.content === 'object' && Array.isArray(question.content.options)) {
      const correctIndex = resolveCorrectAnswerIndex(question.content.correctAnswer, question.content.options);
      optionsArray = question.content.options.map((optText, idx) => ({
        id: `${question.id}-opt-${idx}`,
        text: optText,
        isCorrect: correctIndex >= 0 && idx === correctIndex,
      }));
    } else if (question.options && question.options.length > 0) {
      optionsArray = question.options.map(opt => ({
        id: opt.id,
        text: opt.optionText,
        isCorrect: opt.isCorrect,
      }));
    }

    correctOptionIds = optionsArray.filter(opt => opt.isCorrect).map(opt => opt.id);

    const normalizedType = (question.type || '').toLowerCase();

    if (normalizedType === 'multiple_choice' || normalizedType === 'single_choice'
      || normalizedType === 'true_false' || normalizedType.includes('choice')) {
      if (studentSelectedOptionId) {
        isCorrect = correctOptionIds.includes(studentSelectedOptionId);
      }
    } else if (normalizedType === 'essay') {
      if (studentAnswer) {
        studentAnswerText = studentAnswer.selectedAnswer;
        isCorrect = studentAnswer.score > 0;
      }
    }

    let questionText = question.text || '';
    if (!questionText && question.content) {
      if (typeof question.content === 'object') {
        questionText = question.content.question || question.content.text
          || question.content.questionText || '';
      } else if (typeof question.content === 'string') {
        try {
          const parsed = JSON.parse(question.content);
          questionText = parsed.question || parsed.text || parsed.questionText || question.content;
        } catch {
          questionText = question.content;
        }
      }
    }

    if (!questionText) {
      questionText = `Question ${question.id}`;
    }

    return {
      questionId: question.id,
      questionText,
      questionType: question.type,
      isCorrect,
      correctOptionIds,
      studentSelectedOptionId,
      studentAnswerText,
      earnedPoints: studentAnswer?.score || 0,
      maxPoints: question.score || question.points || 1,
      options: optionsArray,
    };
  });

  return {
    submissionId: submission.id,
    examId: submission.quizId,
    examTitle: submission.quiz.title,
    score: Math.round(score * 10) / 10,
    totalQuestions,
    correctAnswers: submission.correctAnswers || 0,
    wrongAnswers: submission.wrongAnswers || 0,
    passed,
    submittedAt: submission.submittedAt,
    timeSpentSeconds: submission.timeSpentSeconds,
    questionResults,
    percentile: submission.ranking?.percentile || null,
    rank: submission.ranking?.rank || null,
    totalSubmissions: submission.ranking?.totalSubmissions || null,
    isProctored: proctoring.isProctored,
    isBlocked: proctoring.isBlocked,
    autoFailReason: proctoring.autoFailReason,
    sessionStatus: proctoring.sessionStatus,
    violationCount: proctoring.violations.length,
    violations: proctoring.violations,
    blockchain: await getBlockchainInfo(submission),
  };
}

/**
 * Thong tin bang chung on-chain cua bai thi (khong nem loi neu blockchain off).
 */
async function getBlockchainInfo(submission) {
  try {
    const record = await examBlockchainService.findRecord(submission.id);
    if (!record) {
      return {
        status: examBlockchainService.STATUS_NOT_RECORDED,
        txHash: null,
        resultHash: null,
        chainResultHash: null,
        studentAddress: null,
        blockNumber: null,
        recordedAt: null,
      };
    }

    return {
      status: record.status,
      txHash: record.txHash,
      resultHash: record.resultHash,
      chainResultHash: record.chainResultHash,
      studentAddress: record.studentAddress,
      blockNumber: record.blockNumber ? Number(record.blockNumber) : null,
      recordedAt: record.recordedAt,
      errorMessage: record.errorMessage,
    };
  } catch (error) {
    console.warn('Khong the tai thong tin blockchain:', error.message || error);
    return null;
  }
}

/**
 * DONG TU KHOI TAO - them cuoi file, truoc module.exports
 * Sync quiz tu Course Service (Java) sang Online Exam Service.
 * Tao moi hoac cap nhat quiz + questions + options.
 */
async function syncQuizFromCourseService(quizData) {
  const { quizId, title, description, timeLimit, passScore, questions = [] } = quizData;

  if (!quizId) {
    throw new Error('quizId is required');
  }

  // Tao hoac cap nhat Quiz
  const [quiz, created] = await db.Quiz.upsert({
    id: quizId,
    title: title || `Quiz ${quizId}`,
    description: description || '',
    timeLimit: timeLimit || 30,
    passScore: passScore || 70,
    status: 'published',
  });

  // Xoa cau hoi cu (neu can reset)
  if (!created) {
    await db.ExamQuestion.destroy({ where: { examId: quizId } });
    await db.Question.destroy({ where: { quizId } });
  }

  // Tao cau hoi moi
  for (const q of questions) {
    // Extract question text from various possible fields
    let questionText = q.text || q.questionText || q.question || '';
    
    // Handle content that might be a JSON string or object
    let contentData = q.content;
    let optionsForSync = q.options;
    let correctAnswerIndex = q.correctAnswer;
    
    // Parse content if it's a JSON string
    if (typeof contentData === 'string') {
      try {
        contentData = JSON.parse(contentData);
      } catch (e) {
        // It's a plain text string, use as is
        contentData = null;
      }
    }
    
    // If content is an object with question/options structure
    if (contentData && typeof contentData === 'object') {
      if (contentData.question) {
        questionText = contentData.question;
      }
      if (Array.isArray(contentData.options)) {
        optionsForSync = contentData.options;
      }
      if (contentData.correctAnswer !== undefined) {
        // correctAnswer có thể là chỉ số số hoặc ký hiệu chữ ("A") => quy về index.
        correctAnswerIndex = resolveCorrectAnswerIndex(contentData.correctAnswer, optionsForSync);
      }
    }
    
    // Create question
    const question = await db.Question.create({
      id: q.id || `${quizId}-q-${q.order || Math.random().toString(36).substr(2, 9)}`,
      quizId,
      type: q.type || 'multiple-choice',
      text: questionText,
      content: null, // Don't store raw content - use QuestionOption table
      score: q.score || q.points || 1,
      displayOrder: q.order || q.displayOrder || 0,
    });

    // Create options from AI-generated or synced data
    if (optionsForSync && optionsForSync.length > 0) {
      for (let i = 0; i < optionsForSync.length; i++) {
        const opt = optionsForSync[i];
        
        // Handle both string options and object options
        let isCorrect = false;
        let optionText = '';
        
        if (typeof opt === 'string') {
          // String option: use correctAnswer index to determine correct
          optionText = opt;
          isCorrect = correctAnswerIndex === i;
        } else if (typeof opt === 'object') {
          // Object option: use isCorrect field or compare index
          optionText = opt.text || opt.content || opt.optionText || '';
          isCorrect = opt.isCorrect === true || opt.isCorrect === 1 || correctAnswerIndex === i;
        }
        
        await db.QuestionOption.create({
          id: opt && opt.id ? opt.id : `${question.id}-opt-${i}`,
          questionId: question.id,
          optionText: optionText,
          isCorrect: isCorrect,
          displayOrder: i,
        });
      }
    }

    // Lien ket cau hoi voi quiz qua ExamQuestion
    await db.ExamQuestion.create({
      examId: quizId,
      questionId: question.id,
      displayOrder: question.displayOrder,
    });
  }

  return { quizId, title: quiz.title, questionsCount: questions.length, synced: true };
}

module.exports = {
  startQuiz,
  submitQuiz,
  getAllQuizzes,
  getQuizDetails,
  getStudentSubmissions,
  getSubmissionStatus,
  getSubmissionResult,
  getProctoringInfo,
  getBlockchainInfo,
  syncQuizFromCourseService
};