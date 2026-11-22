// file: src/models/mediaCapture.model.js
// exam_db: media_captures table — proctoring-service là CHỦ SỞ HỮU (ghi + sync schema).
// ERD (khớp entity MediaCapture của exam-service):
//   media_captures(id uuid PK, session_id uuid FK, capture_type,
//                  capture_url text, thumbnail_url text, duration_seconds int,
//                  timestamp timestamptz, created_at timestamptz)
module.exports = (sequelize, DataTypes) => {
  const MediaCapture = sequelize.define('MediaCapture', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    // Session ID - UUID FK đến exam_sessions table
    sessionId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'session_id',
    },
    // Capture type: SCREENSHOT, WEBCAM_FRAME, AUDIO_CLIP, VIDEO_CLIP
    captureType: {
      type: DataTypes.STRING(50),
      allowNull: false,
      field: 'capture_type',
    },
    // URL/đường dẫn tới file media đã lưu
    captureUrl: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'capture_url',
    },
    thumbnailUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'thumbnail_url',
    },
    durationSeconds: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'duration_seconds',
    },
    timestamp: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  }, {
    tableName: 'media_captures',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  });
  return MediaCapture;
};
