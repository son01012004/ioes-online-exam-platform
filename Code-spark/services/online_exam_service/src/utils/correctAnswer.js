// file: src/utils/correctAnswer.js

/**
 * Xác định chỉ số (index) của option đúng trong mảng `content.options`.
 *
 * `content.correctAnswer` có thể được lưu theo nhiều dạng:
 *  - chỉ số số: 0, 1, 2, 3 (dạng chuẩn của exam-service khi import từ Excel)
 *  - ký hiệu chữ: "A", "B", "C", "D" (dạng sinh từ AI)
 *  - chuỗi số: "0", "1", ...
 *
 * Trả về index trong mảng options, hoặc -1 nếu không xác định được.
 *
 * @param {*} correctAnswer - Giá trị correctAnswer đọc từ JSONB content.
 * @param {Array} options - Mảng option của câu hỏi.
 * @returns {number} Index của option đúng, hoặc -1.
 */
function resolveCorrectAnswerIndex(correctAnswer, options) {
  if (correctAnswer === undefined || correctAnswer === null || !Array.isArray(options)) {
    return -1;
  }

  // Dạng số (number hoặc chuỗi chỉ số)
  const trimmed = String(correctAnswer).trim();
  if (trimmed !== '') {
    const numeric = Number(trimmed);
    if (Number.isInteger(numeric) && numeric >= 0 && numeric < options.length) {
      return numeric;
    }
  }

  // Dạng ký hiệu chữ: "A" -> 0, "B" -> 1 ...
  const label = trimmed.toUpperCase();
  if (/^[A-Z]$/.test(label)) {
    const index = label.charCodeAt(0) - 65;
    return index < options.length ? index : -1;
  }

  // Dạng khớp chính xác với nội dung option
  const matchedIndex = options.findIndex((option) => {
    const text = typeof option === 'string' ? option : (option && (option.text || option.content));
    return typeof text === 'string' && text.trim().toLowerCase() === label.toLowerCase();
  });

  return matchedIndex;
}

module.exports = {
  resolveCorrectAnswerIndex,
};
