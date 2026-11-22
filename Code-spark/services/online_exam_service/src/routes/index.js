const express = require('express');
const router = express.Router();

const studentQuizRoutes = require('./student.quiz.routes');
const instructorQuizRoutes = require('./instructor.quiz.routes');
const submissionRoutes = require('./submission.routes');
const proctoringRoutes = require('./proctoring.routes');
const studentQuizController = require('../controllers/student.quiz.controller');
const blockchainController = require('../controllers/blockchain.controller');
const { authenticateToken } = require('../middleware/auth.middleware');

/**
 * CẤU TRÚC ROUTE:
 * API Gateway rewrite /api/exam/** -> /api/**, nên toàn bộ endpoint của service
 * nằm dưới prefix /api (ví dụ: /api/quizzes, /api/instructor/quizzes, ...).
 */
const apiRouter = express.Router();

// Gắn các routes con vào apiRouter
apiRouter.use('/quizzes', studentQuizRoutes);
apiRouter.use('/instructor/quizzes', instructorQuizRoutes); 
apiRouter.use('/submissions', submissionRoutes); 
apiRouter.use('/proctoring', proctoringRoutes);

// Route lấy submissions của chính mình
apiRouter.get('/my-submissions', authenticateToken, studentQuizController.getMySubmissions);

// Route tra cuu bang chung on-chain + doi soat ket qua bai thi
apiRouter.get('/blockchain/status', authenticateToken, blockchainController.getBlockchainStatus);

router.use('/api', apiRouter);

module.exports = router;
