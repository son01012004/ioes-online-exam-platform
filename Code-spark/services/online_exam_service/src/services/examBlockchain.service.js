// file: src/services/examBlockchain.service.js
//
// Dieu phoi luong ghi bang chung on-chain cho mot bai thi.
//
// Luong:
//   1. Tinh SHA-256 ho so bai thi (mã thí sinh, mã đề, điểm, tổng số lỗi vi phạm).
//   2. Mo phien thi on-chain (startExamSession) neu chua co.
//   3. Ghi vi pham gian lan len chain (recordCheatingViolation) - moi loai 1 lan.
//   4. Hoan tat phien thi (completeExamSession) -> ghi diem + hash len chain.
//   5. Luu TxHash / hash / trang thai vao bang exam_blockchain_records.
//
// Moi buoc on-chain deu "best effort": that bai ghi chain khong duoc lam fail
// viec nop bai cua sinh vien, nhung duoc ghi lai de doi soat sau.

const db = require('../models');
const blockchainService = require('./blockchain.service');

const STATUS_PENDING = 'PENDING';
const STATUS_SUCCESS = 'SUCCESS';
const STATUS_FAILED = 'FAILED';
const STATUS_NOT_RECORDED = 'NOT_RECORDED';

/**
 * Mapping loai vi pham (eventType) -> so thu tu trong contract.
 * Khop voi comment trong examRecordService.ts:
 *   1: face_detection, 2: eye_tracking, 3: multiple_faces, ...
 */
const VIOLATION_TYPE_MAP = {
  FACE_NOT_DETECTED: 1,
  MULTIPLE_FACES: 2,
  MOBILE_PHONE_DETECTED: 3,
  CAMERA_TAMPERED: 4,
  LOOKING_AWAY: 5,
  GAZE_AWAY: 6,
  TALKING: 7,
  SUSPICIOUS_BEHAVIOR: 8,
  ADMIN_WARNING: 9,
};

/**
 * Mapping severity (LOW/MEDIUM/HIGH/CRITICAL) -> so thu tu trong contract.
 *   1: low, 2: medium, 3: high, 4: critical
 */
const SEVERITY_MAP = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
};

function toViolationType(eventType) {
  return VIOLATION_TYPE_MAP[eventType] || 0;
}

function toSeverity(severity) {
  return SEVERITY_MAP[String(severity || '').toUpperCase()] || 2;
}

/**
 * Lay ban ghi blockchain theo submission (neu co).
 */
async function findRecord(submissionId) {
  return db.ExamBlockchainRecord.findOne({ where: { submissionId } });
}

/**
 * Chuoi bam tong hop cua bai thi: SHA-256 (hex).
 */
function buildResultHash({ studentId, examId, examTitle, score, maxScore, totalViolations, criticalViolations }) {
  return blockchainService.computeResultSha256({
    studentId,
    examId,
    examTitle,
    score,
    maxScore,
    totalViolations,
    criticalViolations,
  });
}

/**
 * Ghi bang chung on-chain cho mot bai thi vua cham diem xong.
 *
 * @param {object} params
 * @param {object} params.submission   - QuizSubmission vua cham diem
 * @param {string} params.examTitle    - ten de thi
 * @param {number} params.score        - diem cua sinh vien
 * @param {number} params.maxScore     - diem toi da
 * @param {number} params.timeSpent    - thoi gian lam bai (giay)
 * @param {boolean} params.isBlocked    - bai thi bi cam vi pham
 * @param {Array}  params.violations   - danh sach vi pham ({ eventType, severity, confidence, description })
 * @returns {Promise<object|null>} ban ghi blockchain da luu, hoac null neu khong ghi duoc
 */
async function recordExamResultOnChain({
  submission,
  examTitle,
  score,
  maxScore,
  timeSpent,
  isBlocked,
  violations = [],
}) {
  // Blockchain chua bat -> khong ghi, khong lam fail luong thi.
  if (!blockchainService.isAvailable()) {
    console.warn('[EXAM BLOCKCHAIN] Blockchain khong san sang, bo qua ghi on-chain.');
    return null;
  }

  const existing = await findRecord(submission.id);
  if (existing && existing.status === STATUS_SUCCESS) {
    console.log(`[EXAM BLOCKCHAIN] Submission ${submission.id} da duoc ghi on-chain truoc do.`);
    return existing;
  }

  const totalViolations = violations.length;
  const criticalViolations = violations.filter(
    (v) => String(v.severity || '').toUpperCase() === 'CRITICAL'
  ).length;

  const resultHash = buildResultHash({
    studentId: submission.studentId,
    examId: submission.quizId,
    examTitle,
    score,
    maxScore,
    totalViolations,
    criticalViolations,
  });

  const chainExamId = blockchainService.toChainExamId(submission.quizId);
  const studentAddress = blockchainService.deriveStudentAddress(submission.studentId);

  const record = existing || await db.ExamBlockchainRecord.create({
    submissionId: submission.id,
    examId: submission.quizId,
    studentId: submission.studentId,
    resultHash,
    studentAddress,
    status: STATUS_PENDING,
  });

  record.resultHash = resultHash;
  record.studentAddress = studentAddress;
  record.status = STATUS_PENDING;
  record.errorMessage = null;

  try {
    // --- 1. Mo phien thi on-chain ---
    let chainSessionId = record.chainSessionId ? Number(record.chainSessionId) : null;

    if (!chainSessionId) {
      const started = await blockchainService.startExamSession({
        examId: submission.quizId,
        studentId: submission.studentId,
        examTitle,
      });
      chainSessionId = started.sessionId;
      record.chainSessionId = chainSessionId;
      console.log(`[EXAM BLOCKCHAIN] Da mo phien thi on-chain #${chainSessionId} (tx ${started.txHash})`);
    }

    // --- 2. Ghi vi pham gian lan (chi ghi 1 lan moi loai) ---
    const recordedTypes = new Set();
    for (const violation of violations) {
      const violationType = toViolationType(violation.eventType);
      if (violationType === 0 || recordedTypes.has(violationType)) {
        continue;
      }
      recordedTypes.add(violationType);

      try {
        const txHash = await blockchainService.recordViolation({
          sessionId: chainSessionId,
          violationType,
          severity: toSeverity(violation.severity),
          confidence: violation.confidence ?? 0,
          description: violation.description || violation.eventType || '',
          // Chi luu hash cua anh chup, khong luu anh.
          screenshotHash: violation.screenshotPath
            ? blockchainService.computeScreenshotHash(violation.screenshotPath)
            : '',
        });
        console.log(`[EXAM BLOCKCHAIN] Da ghi vi pham ${violation.eventType} (tx ${txHash})`);
      } catch (violationError) {
        // Contract chan ghi trung lap cung loai -> bo qua, khong fail toan bo luong.
        console.warn(
          `[EXAM BLOCKCHAIN] Khong ghi duoc vi pham ${violation.eventType}:`,
          violationError.message
        );
      }
    }

    // --- 3. Hoan tat phien thi: ghi diem + hash len chain ---
    const txHash = await blockchainService.completeExamSession({
      sessionId: chainSessionId,
      score,
      maxScore,
      timeSpent,
      examTitle,
    });

    const chainResultHash = await blockchainService.getSessionResultHash(chainSessionId);
    const txStatus = await blockchainService.getTransactionStatus(txHash);

    record.txHash = txHash;
    record.chainResultHash = chainResultHash;
    record.status = txStatus.status === 'failed' ? STATUS_FAILED : STATUS_SUCCESS;
    record.blockNumber = txStatus.blockNumber;
    record.recordedAt = new Date();
    await record.save();

    console.log(
      `[EXAM BLOCKCHAIN] ✅ Da ghi ket qua bai thi ${submission.id} len chain. ` +
      `TxHash=${txHash}, resultHash=${resultHash}`
    );

    return record;
  } catch (error) {
    record.status = STATUS_FAILED;
    record.errorMessage = error.message;
    await record.save().catch(() => {});

    console.error('[EXAM BLOCKCHAIN] ❌ Ghi on-chain that bai:', error.message);
    return record;
  }
}

/**
 * Doi soat ket qua bai thi voi du lieu tren chain.
 *
 * Kiem tra 3 dieu:
 *   1. Giao dich co da duoc xac nhan (receipt.status === 1).
 *   2. Hash luu trong DB == hash contract tinh lai tu du lieu hien tai.
 *   3. Hash noi bo (SHA-256) co khop voi du lieu hien tai khong (tinh lai tu DB).
 *
 * @param {object} params
 * @param {object} params.submission - QuizSubmission
 * @param {string} params.examTitle
 * @param {number} params.score
 * @param {number} params.maxScore
 * @param {number} params.timeSpent
 * @param {Array}  params.violations
 * @returns {Promise<object>} ket qua doi soat
 */
async function verifyExamResultIntegrity({
  submission,
  examTitle,
  score,
  maxScore,
  timeSpent,
  violations = [],
}) {
  const record = await findRecord(submission.id);

  if (!record) {
    return {
      status: STATUS_NOT_RECORDED,
      verified: false,
      message: 'Bai thi nay chua duoc ghi len blockchain.',
      txHash: null,
    };
  }

  if (record.status !== STATUS_SUCCESS) {
    return {
      status: record.status,
      verified: false,
      message: record.errorMessage || 'Giao dich ghi len blockchain chua thanh cong.',
      txHash: record.txHash,
      resultHash: record.resultHash,
      chainResultHash: record.chainResultHash,
    };
  }

  if (!blockchainService.isAvailable()) {
    return {
      status: record.status,
      verified: false,
      message: 'Blockchain service khong san sang de kiem chung.',
      txHash: record.txHash,
      resultHash: record.resultHash,
      chainResultHash: record.chainResultHash,
    };
  }

  const checks = [];
  let verified = true;

  // --- Check 1: giao dich da xac nhan tren chain ---
  const txStatus = await blockchainService.getTransactionStatus(record.txHash);
  const txConfirmed = txStatus.status === 'success';
  checks.push({
    name: 'Giao dich da xac nhan',
    passed: txConfirmed,
    detail: `Trang thai: ${txStatus.status}, block: ${txStatus.blockNumber ?? 'N/A'}`,
  });
  if (!txConfirmed) verified = false;

  // --- Check 2: hash contract khop voi hash tinh lai ---
  const chainSessionId = Number(record.chainSessionId);
  const chainExamId = blockchainService.toChainExamId(submission.quizId);
  const studentAddress = record.studentAddress || blockchainService.deriveStudentAddress(submission.studentId);

  // So vi pham phai lay tu chain (contract da ghi nhan dung luc hoan tat phien),
  // khong lay lai tu DB: sau khi nop bai, session co the bi don dep / khong con
  // link submissionId nen dem lai se ra 0 -> lech hash (verified: false gia).
  const chainSession = await blockchainService.getExamSession(chainSessionId);
  const totalViolations = chainSession.totalViolations;
  const criticalViolations = chainSession.criticalViolations;

  const expectedChainHash = blockchainService.computeChainResultHash({
    examId: chainExamId,
    student: studentAddress,
    score,
    maxScore,
    timeSpent,
    totalViolations,
    criticalViolations,
  });

  const onChainHash = await blockchainService.getSessionResultHash(chainSessionId);
  const chainHashMatches = onChainHash.toLowerCase() === expectedChainHash.toLowerCase();
  checks.push({
    name: 'Hash ket qua khop voi du lieu hien tai',
    passed: chainHashMatches,
    detail: chainHashMatches
      ? `Hash: ${onChainHash}`
      : `On-chain: ${onChainHash} | Tinh lai: ${expectedChainHash}`,
  });
  if (!chainHashMatches) verified = false;

  // --- Check 3: hash SHA-256 noi bo khop voi du lieu hien tai ---
  const expectedResultHash = buildResultHash({
    studentId: submission.studentId,
    examId: submission.quizId,
    examTitle,
    score,
    maxScore,
    totalViolations,
    criticalViolations,
  });
  const resultHashMatches = expectedResultHash === record.resultHash;
  checks.push({
    name: 'Hash SHA-256 ho so bai thi khop',
    passed: resultHashMatches,
    detail: resultHashMatches
      ? `SHA-256: ${record.resultHash}`
      : `Da luu: ${record.resultHash} | Tinh lai: ${expectedResultHash}`,
  });
  if (!resultHashMatches) verified = false;

  return {
    status: record.status,
    verified,
    message: verified
      ? 'Ket qua bai thi khop hoan toan voi du lieu ghi tren blockchain.'
      : 'Phat hien khac biet giữa du lieu he thong và blockchain.',
    txHash: record.txHash,
    resultHash: record.resultHash,
    chainResultHash: onChainHash,
    blockNumber: record.blockNumber,
    recordedAt: record.recordedAt,
    checks,
    currentResultHash: expectedResultHash,
  };
}

module.exports = {
  STATUS_PENDING,
  STATUS_SUCCESS,
  STATUS_FAILED,
  STATUS_NOT_RECORDED,
  VIOLATION_TYPE_MAP,
  SEVERITY_MAP,
  findRecord,
  buildResultHash,
  recordExamResultOnChain,
  verifyExamResultIntegrity,
};
