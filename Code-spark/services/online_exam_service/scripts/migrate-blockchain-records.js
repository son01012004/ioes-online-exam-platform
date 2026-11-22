// scripts/migrate-blockchain-records.js
// Tao bang exam_blockchain_records trong exam_db.
//
// Cach dung:
//   node scripts/migrate-blockchain-records.js

const { Sequelize, DataTypes } = require('sequelize');
const config = require('../src/config');

async function migrate() {
  const sequelize = new Sequelize(
    config.db.database,
    config.db.username,
    config.db.password,
    {
      host: config.db.host,
      port: config.db.port,
      dialect: 'postgres',
      logging: console.log,
    }
  );

  try {
    await sequelize.authenticate();
    console.log('✅ Da ket noi DB:', `${config.db.host}:${config.db.port}/${config.db.database}`);

    const ExamBlockchainRecord = sequelize.define('ExamBlockchainRecord', {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      submissionId: { type: DataTypes.UUID, allowNull: false, field: 'submission_id' },
      examId: { type: DataTypes.UUID, allowNull: false, field: 'exam_id' },
      studentId: { type: DataTypes.UUID, allowNull: false, field: 'student_id' },
      chainSessionId: { type: DataTypes.BIGINT, allowNull: true, field: 'chain_session_id' },
      studentAddress: { type: DataTypes.STRING(42), allowNull: true, field: 'student_address' },
      resultHash: { type: DataTypes.STRING(64), allowNull: false, field: 'result_hash' },
      chainResultHash: { type: DataTypes.STRING(66), allowNull: true, field: 'chain_result_hash' },
      txHash: { type: DataTypes.STRING(66), allowNull: true, field: 'tx_hash' },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'PENDING' },
      blockNumber: { type: DataTypes.BIGINT, allowNull: true, field: 'block_number' },
      errorMessage: { type: DataTypes.TEXT, allowNull: true, field: 'error_message' },
      recordedAt: { type: DataTypes.DATE, allowNull: true, field: 'recorded_at' },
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

    await ExamBlockchainRecord.sync();
    console.log('✅ Bang exam_blockchain_records da san sang.');
  } catch (error) {
    console.error('❌ Migration that bai:', error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

migrate();
