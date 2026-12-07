// file: src/mappers/quiz.mapper.js

/**
 * Chuyển đổi đối tượng QuestionOption từ DB sang DTO (che giấu đáp án).
 */
function toQuestionOptionResponse(option) {
  return {
    id: option.id,
    content: option.optionText || option.content, // Support both field names
  };
}

/**
 * Chuyển đổi đối tượng Question từ DB sang DTO.
 *
 * @param {Object} question
 * @param {Object|null} optionOrder thứ tự đáp án đã xáo trộn cho câu này: { [questionId]: [optionId,...] }
 */
function toQuestionResponse(question, optionOrder = null) {
  // ✨ FIX: Extract question text from JSONB content
  // question.content can be:
  // 1. JSONB object: { "question": "text", "options": [...], "correctAnswer": 0 }
  // 2. String JSON: '{"question": "text", ...}'
  // 3. String plain text: "question text"
  // 4. Null/undefined

  let questionText = question.text; // Default to text field
  let optionsArray = [];
  let contentObj = question.content;

  // Parse content if it's a JSON string
  if (typeof contentObj === 'string') {
    try {
      contentObj = JSON.parse(contentObj);
    } catch (e) {
      // It's a plain text string, use it directly
      questionText = contentObj;
      contentObj = null;
    }
  }

  if (contentObj && typeof contentObj === 'object') {
    // Extract question text
    if (contentObj.question) {
      questionText = contentObj.question;
    }

    // Extract options from JSONB content.options (for imported questions from exam-service)
    if (Array.isArray(contentObj.options)) {
      optionsArray = contentObj.options.map((optionText, index) => ({
        id: `${question.id}-opt-${index}`, // Generate ID từ question ID + index
        content: typeof optionText === 'string' ? optionText : (optionText.text || optionText.content || ''),
      }));
    }
  }

  // Fallback: Use question.options association if content.options not available
  if (optionsArray.length === 0 && question.options && question.options.length > 0) {
    optionsArray = question.options.map(toQuestionOptionResponse);
  }

  // ✨ Áp dụng thứ tự đáp án đã xáo trộn cho phiên làm bài này
  if (optionOrder && Array.isArray(optionOrder[question.id])) {
    const wanted = optionOrder[question.id];
    const byId = new Map(optionsArray.map(o => [o.id, o]));
    const reordered = wanted.map(id => byId.get(id)).filter(Boolean);
    // Giữ lại option không nằm trong plan (phòng dữ liệu lệch)
    for (const opt of optionsArray) {
      if (!wanted.includes(opt.id)) {
        reordered.push(opt);
      }
    }
    optionsArray = reordered;
  }

  return {
    id: question.id,
    content: questionText, // ✨ Use extracted question text (NOT the whole JSONB object)
    type: question.type,
    displayOrder: question.ExamQuestion?.displayOrder || 0, // Get displayOrder from join table
    options: optionsArray,
  };
}

/**
 * Chuyển đổi đối tượng Quiz từ DB sang DTO chi tiết cho sinh viên.
 *
 * @param {Object} quiz
 * @param {Array|null} orderedQuestions danh sách câu hỏi đã áp dụng thứ tự xáo trộn
 * @param {Object|null} optionOrder
 */
function toQuizDetailResponse(quiz, orderedQuestions = null, optionOrder = null) {
  const questions = orderedQuestions || quiz.questions || [];
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    timeLimitMinutes: quiz.durationMinutes,
    questions: questions.map(q => toQuestionResponse(q, optionOrder)),
  };
}

module.exports = {
  toQuizDetailResponse,
  toQuestionResponse,
};
