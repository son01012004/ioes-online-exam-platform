// file: src/models/examSessionShuffle.model.js
// Lưu thứ tự câu hỏi / đáp án đã xáo trộn của từng phiên làm bài.
// Mỗi thí sinh nhận cùng một đề nhưng khác thứ tự, chống nhìn bài từ thí sinh khác.
module.exports = (sequelize, DataTypes) => {
  const ExamSessionShuffle = sequelize.define('ExamSessionShuffle', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    submissionId: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
      field: 'submission_id'
    },
    quizId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'quiz_id'
    },
    studentId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'student_id'
    },
    // Mảng UUID câu hỏi theo thứ tự hiển thị cho thí sinh này
    questionOrder: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
      field: 'question_order'
    },
    // Object: { [questionId]: [optionId, ...] } — thứ tự đáp án của từng câu
    optionOrder: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
      field: 'option_order'
    },
    seed: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'seed'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at'
    }
  }, {
    tableName: 'exam_session_shuffles',
    timestamps: false,
  });
  return ExamSessionShuffle;
};
