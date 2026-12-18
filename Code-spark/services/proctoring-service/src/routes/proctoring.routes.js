// file: proctoring-service/src/routes/proctoring.routes.js

const express = require('express');
const router = express.Router();
const proctoringController = require('../controllers/proctoring.controller');
const { authenticateToken, checkPermission } = require('../middleware/auth');
const { requireSessionOwnership } = require('../middleware/proctoringAccess');

// Route: Lay chi tiet mot phien theo ID (thí sinh chi xem duoc phien cua chinh minh)
router.get('/sessions/:sessionId', authenticateToken, requireSessionOwnership, proctoringController.getSessionById);

// Route cu: Lay lich su vi pham (chi giam thi / giang vien / quan tri)
router.get('/sessions/:sessionId/events', authenticateToken, checkPermission('proctoring:events:read'), proctoringController.getEventsBySession);

// Route: Lay tat ca cac phien giam sat dang hoat dong
// (thí sinh chi duoc thay cac phien cua chinh minh — controller loc theo quyen)
router.get('/sessions', authenticateToken, proctoringController.getActiveSessions);

// Route: Bat dau mot phien giam sat (thi sinh tu tao phien cua chinh minh)
router.post('/sessions/start-monitoring', authenticateToken, proctoringController.startProctoringSession);

// Route: Ket thuc phien giam sat
router.post('/sessions/:sessionId/terminate', authenticateToken, checkPermission('PROCTORING_SESSION_TERMINATE'), proctoringController.terminateSession);

// Route: Danh dau phien hoan thanh (thi sinh ket thuc bai thi)
router.post('/sessions/:sessionId/complete', authenticateToken, requireSessionOwnership, proctoringController.completeSession);

// Route: Gui canh bao
router.post('/sessions/:sessionId/warning', authenticateToken, checkPermission('PROCTORING_SESSION_WARNING'), proctoringController.sendWarning);

// Route: Danh dau su kien da review
router.patch('/events/:eventId/review', authenticateToken, checkPermission('proctoring:events:read'), proctoringController.reviewEvent);

// Route: Luu snapshot man hinh nen (5s/lan, hoac khi chuyen tab / dung chia se)
router.post('/sessions/:sessionId/screenshots', authenticateToken, requireSessionOwnership, proctoringController.uploadScreenSnapshot);

// Route: Lay media (screenshot/video) cua mot phien thi
router.get('/sessions/:sessionId/media', authenticateToken, requireSessionOwnership, proctoringController.getMediaBySession);

// Route: Phan tich frame camera bang AI
router.post('/analyze-frame', authenticateToken, proctoringController.analyzeFrame);

// Route test
router.get('/test', (req, res) => {
  res.json({
    message: 'Proctoring service is working through API Gateway!',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
