// file: src/controllers/blockchain.controller.js
//
// API doi soat bang chung on-chain cho ket qua bai thi.

const db = require('../models');
const quizService = require('../services/quiz.service');
const examBlockchainService = require('../services/examBlockchain.service');
const blockchainService = require('../services/blockchain.service');

/**
 * GET /api/submissions/:submissionId/blockchain
 * Tra ve thong tin giao dich on-chain + ket qua doi soat tinh toan.
 */
async function getSubmissionBlockchain(req, res) {
  try {
    const { submissionId } = req.params;
    const userId = req.userId || req.user?.userId || req.user?.sub || req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'User ID not found in token. Please login again.'
      });
    }

    const submission = await db.QuizSubmission.findOne({
      where: { id: submissionId, studentId: userId },
    });

    if (!submission) {
      return res.status(404).json({
        success: false,
        message: 'Submission not found or access denied.'
      });
    }

    if (!submission.submittedAt) {
      return res.status(400).json({
        success: false,
        message: 'Bai thi nay chua nop bai.'
      });
    }

    const quiz = await db.Quiz.findByPk(submission.quizId, { attributes: ['title'] });
    const examTitle = quiz?.title || 'Unknown Quiz';

    const violations = await getViolations(submission);

    const verification = await examBlockchainService.verifyExamResultIntegrity({
      submission,
      examTitle,
      score: submission.score || 0,
      maxScore: 100,
      timeSpent: submission.timeSpentSeconds || 0,
      violations,
    });

    res.status(200).json({
      success: true,
      data: {
        submissionId: submission.id,
        examId: submission.quizId,
        examTitle,
        score: submission.score || 0,
        ...verification,
      },
    });
  } catch (error) {
    console.error('Lỗi trong getSubmissionBlockchain controller:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * GET /api/blockchain/status
 * Trang thai ket noi blockchain (dung cho trang ket qua de hien thi canh bao).
 */
async function getBlockchainStatus(req, res) {
  try {
    res.status(200).json({
      success: true,
      data: blockchainService.getStatus(),
    });
  } catch (error) {
    console.error('Lỗi trong getBlockchainStatus controller:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * Doc danh sach vi pham cua submission (dung cho viec doi soat hash).
 *
 * Phai dung CUNG logic tim session voi quiz.service.getProctoringInfo, neu
 * khong thi so luong vi pham se khac nhau giua luc ghi hash va luc doi soat
 * (session chua duoc link submissionId khi submit xong truoc).
 */
async function getViolations(submission) {
  try {
    const proctoring = await quizService.getProctoringInfo(submission);
    return proctoring.violations || [];
  } catch (error) {
    console.warn('Khong the doc danh sach vi pham de doi soat:', error.message || error);
    return [];
  }
}

module.exports = {
  getSubmissionBlockchain,
  getBlockchainStatus,
};
