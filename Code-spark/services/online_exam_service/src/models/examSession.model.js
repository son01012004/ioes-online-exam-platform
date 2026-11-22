// file: src/models/examSession.model.js
// exam_db: exam_sessions table — CHỈ ĐỌC (read-only)
//
// Ranh giới sở hữu bảng:
//   • proctoring-service  = chủ sở hữu & là bên ghi dữ liệu (start/complete/auto-close session).
//   • online_exam_service = chỉ đọc trạng thái giám sát (đã bị cấm hay chưa) khi trả kết quả bài thi.
//   • Service này KHÔNG được sync/ALTER bảng này và KHÔNG được ghi trực tiếp vào đây.
module.exports = (sequelize, DataTypes) => {
  const ExamSession = sequelize.define('ExamSession', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    organizationId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'organization_id',
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'user_id',
    },
    examId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'exam_id',
    },
    submissionId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'submission_id',
    },
    startTime: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'start_time',
    },
    endTime: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'end_time',
    },
    // ACTIVE | COMPLETED | TERMINATED | ABANDONED
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    gracePeriodMinutes: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'grace_period_minutes',
    },
    violationThresholdCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 3,
      field: 'violation_threshold_count',
    },
    maxSeverityLevel: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: 'max_severity_level',
    },
    highSeverityViolationCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'high_severity_violation_count',
    },
    isAutoClosed: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_auto_closed',
    },
    autoFailReason: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: 'auto_fail_reason',
    },
    reviewNotes: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'review_notes',
    },
    reviewerId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'reviewer_id',
    },
  }, {
    tableName: 'exam_sessions',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });
  return ExamSession;
};
