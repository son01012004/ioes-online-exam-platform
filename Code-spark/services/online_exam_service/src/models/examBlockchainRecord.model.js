// file: src/models/examBlockchainRecord.model.js
// exam_db: exam_blockchain_records table
//
// Luu bang chung on-chain cho mot bai thi:
//   • result_hash       = SHA-256 ho so bai thi (hash noi bo, dung de doi soat)
//   • chain_result_hash = keccak256 ghi tren contract (hash cong kiem chung)
//   • tx_hash           = hash giao dich ghi len chain
//
// Bang nay thuoc so huu cua online_exam_service.
module.exports = (sequelize, DataTypes) => {
  const ExamBlockchainRecord = sequelize.define('ExamBlockchainRecord', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    submissionId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'submission_id',
    },
    examId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'exam_id',
    },
    studentId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'student_id',
    },
    // sessionId on-chain (contract tu sinh)
    chainSessionId: {
      type: DataTypes.BIGINT,
      allowNull: true,
      field: 'chain_session_id',
    },
    // Dia chi on-chain dinh danh cho thi sinh
    studentAddress: {
      type: DataTypes.STRING(42),
      allowNull: true,
      field: 'student_address',
    },
    // SHA-256 ho so bai thi
    resultHash: {
      type: DataTypes.STRING(64),
      allowNull: false,
      field: 'result_hash',
    },
    // keccak256 ghi tren contract
    chainResultHash: {
      type: DataTypes.STRING(66),
      allowNull: true,
      field: 'chain_result_hash',
    },
    txHash: {
      type: DataTypes.STRING(66),
      allowNull: true,
      field: 'tx_hash',
    },
    // PENDING | SUCCESS | FAILED | NOT_RECORDED
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    blockNumber: {
      type: DataTypes.BIGINT,
      allowNull: true,
      field: 'block_number',
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'error_message',
    },
    recordedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'recorded_at',
    },
  }, {
    tableName: 'exam_blockchain_records',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      { unique: true, fields: ['submission_id'], name: 'uq_exam_blockchain_records_submission' },
      { fields: ['student_id'], name: 'idx_exam_blockchain_records_student' },
      { fields: ['exam_id'], name: 'idx_exam_blockchain_records_exam' },
      { fields: ['tx_hash'], name: 'idx_exam_blockchain_records_tx' },
    ],
  });
  return ExamBlockchainRecord;
};
