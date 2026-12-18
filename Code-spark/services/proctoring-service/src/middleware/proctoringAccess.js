// src/middleware/proctoringAccess.js
//
// Phân quyền trong proctoring-service:
//   - Giám thị / giảng viên / quản trị viên (quyền `proctoring_management`) xem toàn bộ phiên.
//   - Thí sinh chỉ được xem / thao tác trên phiên giám sát của chính mình.

const proctoringService = require('../services/proctoring.service');

/** Người dùng có quyền quản lý giám sát hay không. */
function canManage(req) {
  const permissions = req.user?.permissions || [];
  return permissions.includes('proctoring_management');
}

/** ID người gọi (UUID trong claim `userId`). */
function callerUserId(req) {
  return req.user?.userId ?? req.user?.id ?? req.user?.user_id ?? null;
}

/** Session có thuộc về người gọi hay không. */
function isOwner(session, req) {
  const owner = session?.userId ?? session?.user_id ?? null;
  const caller = callerUserId(req);
  if (!owner || !caller) return false;
  return String(owner) === String(caller);
}

/**
 * Middleware: thí sinh chỉ được truy cập phiên của chính mình.
 * Người có `proctoring_management` đi qua không cần kiểm tra.
 */
async function requireSessionOwnership(req, res, next) {
  try {
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!UUID_RE.test(req.params.sessionId || '')) {
      return res.status(400).json({ message: 'Session ID không hợp lệ.' });
    }
    if (canManage(req)) {
      return next();
    }

    const session = await proctoringService.getSessionById(req.params.sessionId);
    if (!session) {
      return res.status(404).json({ message: 'Khong tim thay phien giam sat.' });
    }
    if (!isOwner(session, req)) {
      return res.status(403).json({
        message: 'Forbidden: Ban khong co quyen truy cap phien giam sat cua nguoi khac.',
      });
    }

    req.proctoringSession = session;
    next();
  } catch (error) {
    console.error('[proctoringAccess] Loi khi kiem tra quyen so huu phien:', error);
    next(error);
  }
}

module.exports = {
  canManage,
  callerUserId,
  isOwner,
  requireSessionOwnership,
};
