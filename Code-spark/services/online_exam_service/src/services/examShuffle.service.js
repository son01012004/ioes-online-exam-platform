// file: src/services/examShuffle.service.js
const crypto = require('crypto');
const db = require('../models');

/**
 * Xáo trộn thứ tự câu hỏi và đáp án theo từ�ng phiên làm bài.
 *
 * Mỗi thí sinh nhận cùng một đề (cùng tập câu hỏi) nhưng thứ tự hiển thị khác nhau,
 * giảm khả năng nhìn bài từ thí sinh bên cạnh.
 *
 * Thứ tự đã sinh được lưu vào bảng `exam_session_shuffles` theo `submission_id`
 * nên khi thí sinh tải lại bài đang làm (refresh, mất mạng) thì thứ tự giữ nguyên.
 */

/**
 * Sinh seed ngẫu nhiên nhưng gắn với submission, để tái lập khi cần.
 */
function generateSeed(submissionId) {
  return crypto
    .createHash('sha256')
    .update(`${submissionId}:${Date.now()}:${crypto.randomBytes(8).toString('hex')}`)
    .digest('hex')
    .slice(0, 32);
}

/**
 * Fisher-Yates shuffle dùng seed xác định (mulberry32 PRNG).
 * Cùng seed + cùng mảng → cùng kết quả.
 */
function seededShuffle(array, seed) {
  const arr = array.slice();
  let state = 0;
  for (let i = 0; i < seed.length; i++) {
    state = (state * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const rand = () => {
    state |= 0;
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Trích xuất danh sách option của một câu hỏi, xử lý cả hai dạng lưu trữ:
 *  - options nằm trong JSONB `questions.content.options` (câu hỏi import từ exam-service)
 *  - options nằm trong bảng `question_options` (QuestionOption)
 *
 * Thứ tự ưu tiên phải khớp với `mappers/quiz.mapper.js` và `services/grading.service.js`:
 * JSONB content được ưu tiên với ID theo quy ước `${questionId}-opt-${index}`.
 */
function extractOptionIds(question) {
  let content = question.content;
  if (typeof content === 'string') {
    try {
      content = JSON.parse(content);
    } catch (e) {
      content = null;
    }
  }
  if (content && Array.isArray(content.options)) {
    return content.options.map((_, index) => `${question.id}-opt-${index}`);
  }
  if (question.options && question.options.length > 0) {
    return question.options.map(o => o.id);
  }
  return [];
}

/**
 * Lấy ma trận đề thi đang active để biết có bật xáo trộn không.
 * Ma trận do exam-service (Java) quản lý trong cùng DB exam_db.
 */
async function loadBlueprintSettings(quizId) {
  try {
    const rows = await db.sequelize.query(
      `SELECT shuffle_questions AS "shuffleQuestions",
              shuffle_options AS "shuffleOptions"
         FROM exam_blueprints
        WHERE exam_id = :quizId AND is_active = true
        LIMIT 1`,
      { replacements: { quizId }, type: db.Sequelize.QueryTypes.SELECT }
    );
    if (rows && rows.length > 0) {
      return rows[0];
    }
  } catch (error) {
    // Bảng ma trận có thể chưa tồn tại (service chưa migrate) — bỏ qua, dùng cờ trên exam.
    console.warn('[SHUFFLE] Không đọc được exam_blueprints:', error.message);
  }
  return null;
}

/**
 * Áp dụng thứ tự xáo trộn cho danh sách câu hỏi đã load.
 *
 * @param {Array} questions danh sách question (Sequelize instance) theo displayOrder
 * @param {Object} plan { questionOrder: string[], optionOrder: Record<string,string[]> }
 */
function applyOrder(questions, plan) {
  if (!plan || !Array.isArray(plan.questionOrder) || plan.questionOrder.length === 0) {
    return questions;
  }

  const byId = new Map(questions.map(q => [q.id, q]));
  const ordered = [];
  for (const id of plan.questionOrder) {
    const q = byId.get(id);
    if (q) {
      ordered.push(q);
      byId.delete(id);
    }
  }
  // Câu hỏi mới thêm sau khi tạo plan (hiếm) — đưa vào cuối
  for (const q of questions) {
    if (byId.has(q.id)) {
      ordered.push(q);
      byId.delete(q.id);
    }
  }
  return ordered;
}

/**
 * Tạo (hoặc lấy lại) kế hoạch xáo trộn cho một phiên làm bài.
 *
 * @param {string} submissionId
 * @param {string} quizId
 * @param {string} studentId
 * @param {Array} questions câu hỏi đã load, theo displayOrder gốc
 * @param {Object} flags { shuffleQuestions, shuffleOptions }
 * @returns {Promise<{questionOrder: string[], optionOrder: object}>}
 */
async function getOrCreatePlan(submissionId, quizId, studentId, questions, flags) {
  const existing = await db.ExamSessionShuffle.findOne({ where: { submissionId } });
  if (existing) {
    return {
      questionOrder: existing.questionOrder || [],
      optionOrder: existing.optionOrder || {},
    };
  }

  const seed = generateSeed(submissionId);
  const questionOrder = questions.map(q => q.id);
  const optionOrder = {};

  if (flags.shuffleQuestions) {
    const shuffled = seededShuffle(questionOrder, seed);
    questionOrder.length = 0;
    questionOrder.push(...shuffled);
  }

  if (flags.shuffleOptions) {
    for (const q of questions) {
      const optionIds = extractOptionIds(q);
      if (optionIds.length > 1) {
        optionOrder[q.id] = seededShuffle(optionIds, `${seed}:${q.id}`);
      }
    }
  }

  await db.ExamSessionShuffle.create({
    submissionId,
    quizId,
    studentId,
    questionOrder,
    optionOrder,
    seed,
  });

  return { questionOrder, optionOrder };
}

/**
 * Chuẩn bị đề cho một phiên làm bài: xáo trộn câu hỏi/đáp án theo phiên và
 * lưu lại để tái sử dụng.
 *
 * @param {Object} params { submissionId, quizId, studentId, questions, quiz }
 */
async function prepareSessionOrder({ submissionId, quizId, studentId, questions, quiz }) {
  const blueprint = await loadBlueprintSettings(quizId);

  const shuffleQuestions = blueprint && blueprint.shuffleQuestions !== null && blueprint.shuffleQuestions !== undefined
    ? Boolean(blueprint.shuffleQuestions)
    : Boolean(quiz?.randomizeQuestionOrder);

  const shuffleOptions = blueprint && blueprint.shuffleOptions !== null && blueprint.shuffleOptions !== undefined
    ? Boolean(blueprint.shuffleOptions)
    : Boolean(quiz?.randomizeOptionOrder);

  if (!shuffleQuestions && !shuffleOptions) {
    return { questions, optionOrder: {} };
  }

  const plan = await getOrCreatePlan(submissionId, quizId, studentId, questions, {
    shuffleQuestions,
    shuffleOptions,
  });

  return {
    questions: applyOrder(questions, plan),
    optionOrder: plan.optionOrder || {},
  };
}

module.exports = {
  prepareSessionOrder,
  applyOrder,
  seededShuffle,
  extractOptionIds,
};
