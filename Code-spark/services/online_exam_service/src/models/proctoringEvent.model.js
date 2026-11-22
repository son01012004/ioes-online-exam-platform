// file: src/models/proctoringEvent.model.js
// exam_db: proctoring_events table — CHỈ ĐỌC (read-only)
//
// Ranh giới sở hữu bảng:
//   • proctoring-service  = chủ sở hữu & là bên ghi dữ liệu (mọi sự kiện vi phạm).
//   • online_exam_service = chỉ đọc danh sách hành vi vi phạm để hiển thị ở trang kết quả bài thi.
//   • Service này KHÔNG được sync/ALTER bảng này và KHÔNG được ghi trực tiếp vào đây.
module.exports = (sequelize, DataTypes) => {
  const ProctoringEvent = sequelize.define('ProctoringEvent', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    sessionId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'session_id',
    },
    eventType: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'event_type',
    },
    eventData: {
      type: DataTypes.TEXT,
      field: 'event_data',
    },
    timestamp: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  }, {
    tableName: 'proctoring_events',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  });
  return ProctoringEvent;
};
