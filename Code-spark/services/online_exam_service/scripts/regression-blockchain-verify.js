const assert = require('node:assert/strict');

const dbPath = require.resolve('../src/models');
const blockchainPath = require.resolve('../src/services/blockchain.service');

const record = {
  submissionId: 'sub-1',
  examId: 'exam-1',
  studentId: 'student-1',
  resultHash: JSON.stringify({
    studentId: 'student-1',
    examId: 'exam-1',
    examTitle: 'De thi',
    score: 0,
    maxScore: 100,
    totalViolations: 1,
    criticalViolations: 0,
  }),
  chainSessionId: 7,
  studentAddress: '0x1111111111111111111111111111111111111111',
  txHash: '0xtx',
  status: 'SUCCESS',
};

const submission = { id: 'sub-1', quizId: 'exam-1', studentId: 'student-1' };

const blockchainStub = {
  isAvailable: () => true,
  toChainExamId: () => 123n,
  deriveStudentAddress: () => record.studentAddress,
  computeResultSha256: (input) => JSON.stringify(input),
  computeChainResultHash: () => '0xchainhash',
  getTransactionStatus: async () => ({ status: 'success', blockNumber: 99 }),
  getExamSession: async () => ({ totalViolations: 1, criticalViolations: 0 }),
  getSessionResultHash: async () => '0xchainhash',
};

require.cache[blockchainPath] = { id: blockchainPath, filename: blockchainPath, loaded: true, exports: blockchainStub };
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    ExamBlockchainRecord: { findOne: async () => record },
  },
};

const service = require('../src/services/examBlockchain.service');

(async () => {
  const result = await service.verifyExamResultIntegrity({
    submission,
    examTitle: 'De thi',
    score: 0,
    maxScore: 100,
    timeSpent: 13,
    violations: [],
  });

  assert.equal(result.checks[1].passed, true, 'chain hash check must use on-chain violation counts');
  assert.equal(result.checks[2].passed, true, 'SHA-256 check must use on-chain violation counts');
  assert.equal(result.verified, true, 'verification must pass when chain counts are used');
  console.log('PASS: verify uses chain violation counts');
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
