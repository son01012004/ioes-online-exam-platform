// src/services/proctoring.service.js
// Proctoring service sử dụng exam_db (proctoring_db đã gộp vào exam_db)

const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');

const db = require('../models');
console.log('[PROCTORING SERVICE] Models loaded:', Object.keys(db));

const { Op } = db.Sequelize;

const aiService = require('./ai.service');
const {
  COUNTED_SEVERITIES,
  HIGH_SEVERITIES,
  DEFAULT_SEVERITY,
  AUTO_STOP_SEVERITIES,
  normalizeSeverity,
  isSavableEventType,
  isSevereEventType,
  describeEventType,
  severityForEventType,
} = require('../config/violations');

// --- IMPORT KAFKA PRODUCER TẠI ĐÂY ---
// Đã thêm đuôi .js để Node.js phân giải chính xác nhất
const { sendNotification } = require('./notification.producer.js');

const ACTIVE_SESSION_TIMEOUT_MS = 2 * 60 * 1000; // 2 phút
const activeSessionHeartbeats = new Map();

function pruneInactiveSessions() {
  const now = Date.now();
  for (const [sessionId, lastActive] of activeSessionHeartbeats.entries()) {
    if (now - lastActive > ACTIVE_SESSION_TIMEOUT_MS) {
      activeSessionHeartbeats.delete(sessionId);
    }
  }
}

function markSessionHeartbeat(sessionId) {
  if (!sessionId) return;
  activeSessionHeartbeats.set(sessionId, Date.now());
}

// Cac nguong vi pham (loai vi pham duoc luu, severity, muc do nghem trong) deu
// nam trong config/violation-thresholds.json — dung chung voi Python AI service.

function describeViolation(eventType) {
  return describeEventType(eventType);
}

const SCREENSHOT_DIR = path.resolve(__dirname, '../../uploads/screenshots');
const STORAGE_PATH_PREFIX = '/uploads/screenshots';

const generateUuid = () => (typeof crypto.randomUUID === 'function'
  ? crypto.randomUUID()
  : crypto.randomBytes(16).toString('hex'));

async function persistScreenshotFile({ screenshotBase64, eventType }) {
  if (!screenshotBase64) {
    return null;
  }

  try {
    await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

    let base64Payload = screenshotBase64.trim();
    let extension = 'jpg';

    const matches = base64Payload.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
    if (matches) {
      const mime = matches[1];
      const [, ext] = mime.split('/');
      if (ext) {
        extension = ext.replace(/^jpeg$/, 'jpg');
      }
      base64Payload = base64Payload.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    } else {
      base64Payload = base64Payload.replace(/^data:.*;base64,/, '');
    }

    const buffer = Buffer.from(base64Payload, 'base64');

    if (!buffer || buffer.length === 0) {
      console.warn('[ProctoringService] Buffer screenshot rỗng, bỏ qua lưu file');
      return null;
    }

    const safeEventType = (eventType || 'VIOLATION').toUpperCase();
    const timestamp = new Date().toISOString().replace(/[:.-]/g, '').replace('T', '').replace('Z', '');
    const fileName = `${safeEventType}_${timestamp}_${generateUuid()}.${extension}`;
    const absolutePath = path.join(SCREENSHOT_DIR, fileName);

    await fs.writeFile(absolutePath, buffer);

    const storagePath = path.posix.join(STORAGE_PATH_PREFIX, fileName);

    return {
      fileName,
      absolutePath,
      storagePath,
    };
  } catch (error) {
    console.error('[ProctoringService] Không thể lưu screenshot vi phạm', error);
    return null;
  }
}

/**
 * Chuyển đổi userId/examId sang UUID string
 * Hỗ trợ cả UUID, numeric string, và number
 */
function toUuid(value) {
  if (!value) return null;
  // Nếu đã là UUID string hợp lệ
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (typeof value === 'string' && uuidRegex.test(value)) {
    return value;
  }
  // Nếu là số hoặc numeric string, chuyển sang UUID (dùng 0000-0000-0000-0000 prefix)
  const num = Number(value);
  if (!Number.isNaN(num)) {
    // Tạo UUID từ số bằng cách padding
    const padded = num.toString().padStart(12, '0');
    return `${padded.slice(0, 8)}-${padded.slice(8, 12)}-0000-0000-000000000000`;
  }
  return null;
}

/**
 * Tạo một phiên giám sát mới (exam session)
 * userId và examId: UUID string hoặc giá trị có thể chuyển đổi sang UUID
 */
async function createSession({ user_id, exam_id }) {
  try {
    const userUuid = toUuid(user_id);
    const examUuid = toUuid(exam_id);

    if (!userUuid || !examUuid) {
      throw new Error(`Invalid UUID: user_id=${user_id}, exam_id=${exam_id}`);
    }

    // Kiem tra session da ton tai chua
    const existing = await db.ExamSession.findOne({
      where: {
        examId: examUuid,
        userId: userUuid,
        status: 'ACTIVE'
      },
      order: [['startTime', 'DESC']]
    });

    if (existing) {
      markSessionHeartbeat(existing.id);
      console.log(`[ProctoringService] Đã tim thay exam session dang hoat dong:`, existing.id);
      return existing;
    }

    // Phiên đã bị hệ thống tự động cấm -> không tạo phiên mới để lách quy chế
    const blockedSession = await db.ExamSession.findOne({
      where: {
        examId: examUuid,
        userId: userUuid,
        status: 'TERMINATED',
        isAutoClosed: true,
      },
      order: [['startTime', 'DESC']],
    });

    if (blockedSession) {
      console.warn(`[ProctoringService] Phiên ${blockedSession.id} đã bị cấm do vi phạm quy chế, không tạo phiên mới`);
      return blockedSession;
    }

    const newSession = await db.ExamSession.create({
      userId: userUuid,
      examId: examUuid,
      startTime: new Date(),
      status: 'ACTIVE',
      gracePeriodMinutes: 0,
      violationThresholdCount: 3,
      highSeverityViolationCount: 0,
    });
    // Cap nhat heartbeat ngay khi tao session de no khong bi prune
    markSessionHeartbeat(newSession.id);
    console.log(`[ProctoringService] Đã tạo exam session mới:`, newSession.id);
    return newSession;
  } catch (error) {
    // Neu la unique constraint error, thu tim lai session
    if (error.name === 'SequelizeUniqueConstraintError' || error.parent?.code === '23505') {
      const userUuid = toUuid(user_id);
      const examUuid = toUuid(exam_id);
      const existing = await db.ExamSession.findOne({
        where: { examId: examUuid, userId: userUuid, status: 'ACTIVE' },
        order: [['startTime', 'DESC']]
      });
      if (existing) {
        markSessionHeartbeat(existing.id);
        console.log(`[ProctoringService] Session da ton tai (unique constraint), tra ve:`, existing.id);
        return existing;
      }
    }
    console.error('Lỗi khi tạo exam session:', error);
    throw error;
  }
}

/**
 * Nhận dữ liệu giám sát từ AI
 *
 * @param {string} sessionId
 * @param {string} studentId
 * @param {string} imageBuffer base64 frame
 * @param {object} [options]
 * @param {string} [options.examId] exam id dùng khi session chưa có trong DB
 */
async function handleProctoringData(sessionId, studentId, imageBuffer, options = {}) {

  // Goi AI service qua HTTP (POST /analyze_frame).
  const result = await aiService.analyzeFrame(imageBuffer, sessionId, studentId, options.examId ?? null);
  const violations = result.events || [];

  if (result.error) {
    // AI service khong phan hoi (chet, sai port, timeout) -> nem loi ra de
    // frontend/sinh vien biet ngay thay vi im lang khong bao gi.
    const message = `AI service khong phan hoi: ${result.error}`;
    console.error(`[ProctoringService] ${message}`);
    const aiError = new Error(message);
    aiError.code = 'AI_SERVICE_UNAVAILABLE';
    throw aiError;
  }

  // Log performance stats
  if (result.stats && result.stats.total_ms) {
    console.log(`[AI] Processed in ${result.stats.total_ms}ms (YOLO:${result.stats.yolo_ms}ms MP:${result.stats.mp_ms}ms Rule:${result.stats.rule_ms}ms)`);
  }

  if (!violations || violations.length === 0) return;

  const filteredViolations = violations
    .filter(v => isSavableEventType(v.event_type))
    .map(v => ({
      event_type: v.event_type,
      severity: normalizeSeverity(v.severity || severityForEventType(v.event_type)),
      metadata: v.metadata || {},
      description: describeViolation(v.event_type),
      confidence: v.confidence ?? null,
      source: 'ai_service',
    }));

  if (filteredViolations.length === 0) {
    return;
  }

  // Luu qua khoang chung saveDetectionsAsEvents de vi pham duoc dem va
  // kich hoat co che tu dong cap khi vuot nguong.
  const session = await db.ExamSession.findByPk(sessionId);
  if (!session) {
    console.error(`Không tìm thấy session với ID: ${sessionId}`);
    return;
  }

  await saveDetectionsAsEvents({
    sessionId,
    examId: String(session.examId),
    studentId,
    detections: filteredViolations,
    // Luu anh chup cua frame vi pham de giang vien co bang chung kiem tra
    screenshotBase64: imageBuffer,
  });
}

/**
 * Đảm bảo proctoring session tồn tại
 */
async function ensureProctoringSession({ sessionId, examId, studentId }) {
  if (!sessionId && !examId) {
    console.warn('[ProctoringService] Không thể đảm bảo phiên giám sát vì thiếu sessionId và examId');
    return null;
  }

  let existingSession = null;

  if (sessionId) {
    existingSession = await db.ExamSession.findByPk(sessionId);
    if (existingSession) {
      // Cap nhat heartbeat ngay khi tim thay session
      markSessionHeartbeat(existingSession.id);
      return existingSession;
    }
  }

  if (examId && studentId) {
    const examUuid = toUuid(examId);
    const studentUuid = toUuid(studentId);

    if (examUuid && studentUuid) {
      existingSession = await db.ExamSession.findOne({
        where: {
          examId: examUuid,
          userId: studentUuid,
        },
        order: [['startTime', 'DESC']],
      });

      if (existingSession) {
        // Cap nhat heartbeat ngay khi tim thay session
        markSessionHeartbeat(existingSession.id);
        return existingSession;
      }
    }
  }

  if (!examId || !studentId) {
    console.warn('[ProctoringService] Thiếu examId hoặc studentId để tạo phiên giám sát');
    return null;
  }

  const examUuid = toUuid(examId);
  const studentUuid = toUuid(studentId);

  if (!examUuid || !studentUuid) {
    console.warn('[ProctoringService] examId hoặc studentId không hợp lệ', { examId, studentId });
    return null;
  }

  const payload = {
    examId: examUuid,
    userId: studentUuid,
    startTime: new Date(),
    status: 'ACTIVE',
    gracePeriodMinutes: 0,
    violationThresholdCount: 3,
    highSeverityViolationCount: 0,
  };

  if (sessionId) {
    payload.id = sessionId;
  }

  try {
    const createdSession = await db.ExamSession.create(payload);
    // Cap nhat heartbeat ngay khi tao de session khong bi prune
    markSessionHeartbeat(createdSession.id);
    console.log('[ProctoringService] Tạo mới exam session cho proctoring', createdSession.id);
    return createdSession;
  } catch (error) {
    // Neu la unique constraint error, thu tim lai session
    if (error.name === 'SequelizeUniqueConstraintError' || error.parent?.code === '23505') {
      const existing = await db.ExamSession.findOne({
        where: { examId: examUuid, userId: studentUuid, status: 'ACTIVE' },
        order: [['startTime', 'DESC']]
      });
      if (existing) {
        markSessionHeartbeat(existing.id);
        console.log('[ProctoringService] Session da ton tai khi ensure (unique), tra ve:', existing.id);
        return existing;
      }
    }
    console.error('[ProctoringService] Lỗi khi tạo exam session', error);
    return null;
  }
}

/**
 * Emit session status update to admin clients
 */
async function emitSessionStatusUpdate(sessionId, examId, statusUpdate) {
  try {
    const { getIO } = require('../config/websocket');
    const io = getIO();

    if (io && examId) {
      const updatePayload = {
        sessionId,
        examId: String(examId),
        timestamp: new Date().toISOString(),
        ...statusUpdate
      };

      io.to(String(examId)).emit('session_status_update', updatePayload);
      console.log(`[ProctoringService] Đã emit session_status_update cho session ${sessionId}`);
    }
  } catch (error) {
    console.warn('[ProctoringService] Không thể emit session_status_update', error);
  }
}

async function recordSessionActivity({ sessionId, examId, studentId }) {
  const session = await ensureProctoringSession({ sessionId, examId, studentId });

  if (!session) {
    return null;
  }

  if (session.status !== 'ACTIVE') {
    activeSessionHeartbeats.delete(session.id);
    return session;
  }

  markSessionHeartbeat(session.id);

  await emitSessionStatusUpdate(session.id, examId, {
    connectionStatus: 'online'
  });

  return session;
}

async function saveDetectionsAsEvents({ sessionId, examId, studentId, detections, screenshotBase64 }) {
  if (!detections || detections.length === 0) {
    return [];
  }

  const session = await recordSessionActivity({ sessionId, examId, studentId });

  if (!session) {
    console.warn('[ProctoringService] Không thể lưu sự kiện vì không tìm thấy hoặc tạo được session', {
      sessionId, examId, studentId,
    });
    return [];
  }

  // Phiên đã bị đóng (nộp bài / bị cấm) thì không ghi nhận vi phạm mới nữa
  if (session.status !== 'ACTIVE') {
    console.log(`[ProctoringService] Session ${session.id} đang ở trạng thái ${session.status}, bỏ qua vi phạm mới`);
    return [];
  }

  const savedEvents = [];
  const baseTimestamp = new Date();

  for (const detection of detections) {
    const eventType = detection.event_type || detection.type;
    if (!eventType) {
      continue;
    }

    const severity = normalizeSeverity(
      detection.severity || severityForEventType(eventType)
    );

    const recentDuplicate = await db.ProctoringEvent.findOne({
      where: {
        sessionId: session.id,
        eventType,
        // Model ProctoringEvent dùng tên attribute là `created_at` (đặt tên cột trực tiếp)
        created_at: {
          [Op.gt]: new Date(baseTimestamp.getTime() - 3000),
        },
      },
      order: [['created_at', 'DESC']],
    });

    if (recentDuplicate) {
      continue;
    }

    let captureInfo = null;
    if (screenshotBase64) {
      captureInfo = await persistScreenshotFile({
        screenshotBase64,
        eventType,
      });
    }

    const metadataPayload = {
      ...(detection.metadata || {}),
      description: detection.description,
      confidence: detection.confidence,
      examId,
      studentId,
      source: detection.source || 'ai_service',
      screenshotCaptured: Boolean(captureInfo),
    };

    if (captureInfo) {
      metadataPayload.mediaCapturePath = captureInfo.storagePath;
    }

    // --- [SỬA ĐỔI ĐỂ KHỚP VỚI JAVA] ---
    const customData = {
      severity,
      ...metadataPayload
    };

    try {
      const savedEvent = await db.ProctoringEvent.create({
        sessionId: session.id,
        eventType,
        eventData: JSON.stringify(customData), // Gộp vào eventData
        timestamp: new Date() // Java bắt buộc có trường này
      });

      savedEvents.push(savedEvent);

      // Đẩy sự kiện giám sát lên Kafka cho dashboard giám thị (analytics-service)
      try {
        const { sendProctoringEvent } = require('./proctoringEvent.producer');
        await sendProctoringEvent({
          sessionId: session.id,
          eventType,
          eventData: customData,
          timestamp: savedEvent.timestamp,
        });
      } catch (kafkaError) {
        console.warn('[ProctoringService] Không thể gửi sự kiện proctoring-events lên Kafka', kafkaError);
      }

      // Đẩy cảnh báo vi phạm tới sinh viên + giám thị qua WebSocket
      try {
        const { getIO } = require('../config/websocket');
        const io = getIO();
        if (io && session.examId) {
          io.to(String(session.examId)).emit('proctoring_alert', savedEvent);
        }
      } catch (notifyError) {
        console.warn('[ProctoringService] Không thể emit proctoring_alert qua socket', notifyError);
      }

      if (captureInfo) {
        try {
          await db.MediaCapture.create({
            sessionId: session.id,
            captureType: 'SCREENSHOT',
            captureUrl: captureInfo.storagePath,
            timestamp: new Date(),
          });
        } catch (mediaError) {
          console.error('[ProctoringService] Không thể tạo bản ghi media capture', {
            storagePath: captureInfo.storagePath,
            error: mediaError,
          });
        }
      }

      // ==========================================
      // BỔ SUNG: GỬI NOTIFICATION QUA KAFKA KHI CÓ VI PHẠM NGHIÊM TRỌNG (Cho Giám Thị)
      // ==========================================
      if (isSevereEventType(eventType)) {
        await sendNotification({
          recipientUserId: `PROCTORS_OF_EXAM_${examId}`, // Quy ước gửi broadcast cho giám thị
          title: "Hệ thống AI phát hiện gian lận",
          content: `Phát hiện vi phạm: ${eventType} từ sinh viên ID: ${studentId}`,
          type: "AI_ALERT",
          severity: severity.toLowerCase(),
          extraData: {
            examId: examId,
            sessionId: session.id,
            studentId: studentId,
            violationType: eventType,
            eventId: savedEvent.id,
            imageUrl: captureInfo ? captureInfo.storagePath : null // Truyền cả link ảnh nếu có
          }
        });
      }

    } catch (error) {
      console.error('[ProctoringService] Lỗi khi lưu sự kiện proctoring', {
        eventType,
        severity,
        sessionId: session.id,
        error,
      });
    }
  }

  if (savedEvents.length > 0) {
    const statusUpdate = {};

    const faceNotDetected = savedEvents.some(e => e.eventType === 'FACE_NOT_DETECTED' || e.eventType === 'CAMERA_TAMPERED');
    const multipleFaces = savedEvents.some(e => e.eventType === 'MULTIPLE_FACES');

    if (faceNotDetected) {
      statusUpdate.faceDetected = false;
      statusUpdate.cameraEnabled = false;
    } else if (multipleFaces) {
      statusUpdate.faceDetected = true;
      statusUpdate.faceCount = 2;
    } else {
      statusUpdate.faceDetected = true;
      statusUpdate.faceCount = 1;
    }

    await emitSessionStatusUpdate(sessionId, examId, statusUpdate);

    // Đếm vi phạm và tự động cấm khi vượt ngưỡng
    await evaluateViolationThreshold(session.id);
  }

  return savedEvents;
}

/**
 * Đếm số vi phạm của phiên và tự động cấm khi vượt ngưỡng cho phép.
 *
 * Hai cơ chế tự động xử lý theo mức độ nghiêm trọng (xem config/violation-thresholds.json):
 *  1. Ngưỡng số lần: vi phạm mức MEDIUM trở lên đủ `violation_threshold_count` lần → cấm.
 *  2. Vi phạm mức CRITICAL: đủ `autoStopViolationCount` lần → cấm ngay, không chờ tổng số lần.
 *
 * Ngưỡng lấy từ exam_sessions.violation_threshold_count (mặc định 3).
 */
async function evaluateViolationThreshold(sessionId) {
  try {
    const session = await db.ExamSession.findByPk(sessionId);
    if (!session || session.status !== 'ACTIVE') {
      return { violationCount: 0, autoClosed: false };
    }

    const events = await db.ProctoringEvent.findAll({
      where: { sessionId: session.id },
      order: [['timestamp', 'ASC']],
    });

    const counted = events.filter((event) => {
      const severity = extractSeverity(event);
      return COUNTED_SEVERITIES.includes(severity);
    });

    const highSeverityCount = counted.filter(
      (event) => HIGH_SEVERITIES.includes(extractSeverity(event))
    ).length;

    const criticalCount = counted.filter(
      (event) => extractSeverity(event) === 'CRITICAL'
    ).length;

    const maxSeverity = counted.reduce((acc, event) => {
      const severity = extractSeverity(event);
      const order = ['MEDIUM', 'HIGH', 'CRITICAL'];
      return order.indexOf(severity) > order.indexOf(acc) ? severity : acc;
    }, 'MEDIUM');

    session.highSeverityViolationCount = highSeverityCount;
    session.maxSeverityLevel = maxSeverity;
    await session.save();

    const threshold = session.violationThresholdCount || 3;
    console.log(`[ProctoringService] Session ${session.id}: ${counted.length}/${threshold} vi phạm được tính điểm (cao độ: ${criticalCount} critical)`);

    // Cơ chế 1: vi phạm mức CRITICAL đạt ngưỡng riêng → cấm ngay
    const criticalThreshold = AUTO_STOP_SEVERITIES.includes('CRITICAL')
      ? (session.violationThresholdCount || 3)
      : Infinity;

    if (criticalCount >= criticalThreshold) {
      await autoCloseSession(session, {
        reason: `Phát hiện ${criticalCount} vi phạm mức nghiêm trọng (ngưỡng ${criticalThreshold} lần)`,
        violationCount: counted.length,
      });
      return { violationCount: counted.length, autoClosed: true };
    }

    // Cơ chế 2: tổng số vi phạm mức MEDIUM trở lên đạt ngưỡng → cấm
    if (counted.length >= threshold) {
      await autoCloseSession(session, {
        reason: `Vi phạm quy chế thi ${counted.length} lần (vượt ngưỡng ${threshold} lần)`,
        violationCount: counted.length,
      });
      return { violationCount: counted.length, autoClosed: true };
    }

    await emitSessionStatusUpdate(session.id, String(session.examId), {
      violationCount: counted.length,
      violationThreshold: threshold,
      criticalViolationCount: criticalCount,
      maxSeverityLevel: maxSeverity,
    });

    return { violationCount: counted.length, autoClosed: false };
  } catch (error) {
    console.error('[ProctoringService] Lỗi khi đánh giá ngưỡng vi phạm:', error);
    return { violationCount: 0, autoClosed: false };
  }
}

function extractSeverity(event) {
  try {
    const data = typeof event.eventData === 'string' ? JSON.parse(event.eventData) : (event.eventData || {});
    return normalizeSeverity(data.severity);
  } catch {
    return DEFAULT_SEVERITY;
  }
}

/**
 * Tự động cấm phiên thi khi sinh viên vi phạm quá số lần cho phép.
 * - Đóng session (TERMINATED + is_auto_closed)
 * - Báo cho sinh viên qua WebSocket (proctoring_session_terminated)
 * - Gửi notification qua Kafka
 */
async function autoCloseSession(session, { reason, violationCount } = {}) {
  const closeReason = reason || 'Vi phạm quy chế thi quá số lần cho phép';

  session.status = 'TERMINATED';
  session.isAutoClosed = true;
  session.autoFailReason = closeReason.slice(0, 100);
  session.endTime = new Date();
  await session.save();
  activeSessionHeartbeats.delete(session.id);

  console.log(`[ProctoringService] ⛔ TỰ ĐỘNG CẤM session ${session.id} - ${closeReason}`);

  try {
    const { getIO } = require('../config/websocket');
    const io = getIO();
    if (io && session.examId) {
      const terminatePayload = {
        sessionId: session.id,
        examId: String(session.examId),
        userId: String(session.userId),
        terminatedBy: null,
        reason: closeReason,
        isAutoClosed: true,
        violationCount,
      };
      io.to(String(session.examId)).emit('proctoring_session_terminated', terminatePayload);
      console.log(`[ProctoringService] Đã emit auto-terminate cho session ${session.id}`);
    }
  } catch (notifyError) {
    console.warn('[ProctoringService] Không thể thông báo auto-terminate qua socket', notifyError);
  }

  try {
    await sendNotification({
      recipientUserId: session.userId,
      title: "BÀI THI BỊ DỪNG - VI PHẠM QUY CHẾ",
      content: `Bài thi của bạn đã bị dừng do ${closeReason}. Kết quả sẽ được tính là 0 điểm.`,
      type: "TERMINATE",
      severity: "high",
      extraData: {
        examId: session.examId,
        sessionId: session.id,
        violationCount,
        isAutoClosed: true,
      },
    });
  } catch (notifyError) {
    console.warn('[ProctoringService] Không thể gửi notification auto-close', notifyError);
  }

  await emitSessionStatusUpdate(session.id, String(session.examId), {
    status: 'TERMINATED',
    isAutoClosed: true,
    violationCount,
    reason: closeReason,
  });

  return session;
}

/**
 * Lấy danh sách các sự kiện vi phạm của một phiên thi
 */
async function getEventsBySession(sessionId) {
  try {
    const events = await db.ProctoringEvent.findAll({
      where: { sessionId },
      order: [['created_at', 'ASC']],
    });
    return events;
  } catch (error) {
    console.error(`Lỗi khi lấy sự kiện cho phiên thi ${sessionId}:`, error);
    return [];
  }
}

/**
 * Lấy tất cả các phiên thi đang hoạt động
 */
async function getActiveSessions() {
  try {
    // Doc trang thai tu DB thay vi activeSessionHeartbeats (in-memory):
    // cache bi mat sau khi restart service, lam mat phien ACTIVE tren dashboard giam thi.
    return await db.ExamSession.findAll({
      where: { status: 'ACTIVE' },
      order: [['startTime', 'DESC']],
    });
  } catch (error) {
    console.error(`Lỗi khi lấy các phiên đang hoạt động:`, error);
    return [];
  }
}

/**
 * Lấy tất cả các sinh viên đang thi trong một kỳ thi
 */
async function getStudentsInExam(examId) {
  try {
    const examUuid = toUuid(examId) || examId;
    const students = await db.ExamSession.findAll({
      where: {
        examId: examUuid,
        status: 'ACTIVE'
      },
    });
    return students;
  } catch (error) {
    console.error(`Lỗi khi lấy sinh viên cho kỳ thi ${examId}:`, error);
    return [];
  }
}

/**
 * Kết thúc phiên giám sát (terminated by admin)
 */
async function terminateSession(sessionId, { terminatedBy, reason } = {}) {
  if (!sessionId) {
    throw new Error('Session ID is required');
  }

  try {
    const session = await db.ExamSession.findByPk(sessionId);
    if (!session) {
      return null;
    }

    session.status = 'TERMINATED';
    session.endTime = new Date();

    if (terminatedBy) {
      session.reviewerId = toUuid(terminatedBy) || terminatedBy;
    }

    if (reason) {
      session.reviewNotes = reason;
    }

    await session.save();
    activeSessionHeartbeats.delete(sessionId);

    try {
      const { getIO } = require('../config/websocket');
      const io = getIO();
      if (io && session.examId) {
        const terminatePayload = {
          sessionId,
          examId: String(session.examId),
          userId: String(session.userId),
          terminatedBy: terminatedBy ?? null,
          reason: reason ?? null,
        };
        io.to(String(session.examId)).emit('proctoring_session_terminated', terminatePayload);
        console.log(`[ProctoringService] Đã emit terminate event cho session ${sessionId}`);
      }
    } catch (notifyError) {
      console.warn('[ProctoringService] Không thể thông báo sự kiện terminate qua socket', notifyError);
    }

    // ==========================================
    // BỔ SUNG: GỬI NOTIFICATION QUA KAFKA (Cho Sinh Viên bị đình chỉ)
    // ==========================================
    await sendNotification({
      recipientUserId: session.userId,
      title: "ĐÌNH CHỈ THI",
      content: reason ? `Bài thi của bạn đã bị đình chỉ với lý do: ${reason}` : "Bài thi của bạn đã bị đình chỉ do vi phạm quy chế.",
      type: "TERMINATE",
      severity: "high",
      extraData: {
        examId: session.examId,
        sessionId: session.id,
        terminatedBy: terminatedBy
      }
    });

    return session;
  } catch (error) {
    console.error('[ProctoringService] Lỗi khi dừng phiên giám sát', error);
    throw error;
  }
}

/**
 * Đánh dấu session là completed khi user hoàn thành bài thi
 */
async function completeSession(sessionId, { submissionId } = {}) {
  if (!sessionId) {
    throw new Error('Session ID is required');
  }

  try {
    const session = await db.ExamSession.findByPk(sessionId);
    if (!session) {
      console.warn(`[ProctoringService] Không tìm thấy session ${sessionId} để complete`);
      return null;
    }

    if (session.status !== 'ACTIVE') {
      console.log(`[ProctoringService] Session ${sessionId} đã có status ${session.status}, không cần complete`);
      return session;
    }

    session.status = 'COMPLETED';
    session.endTime = new Date();
    if (submissionId) {
      session.submissionId = submissionId;
    }
    await session.save();
    activeSessionHeartbeats.delete(sessionId);

    try {
      const { getIO } = require('../config/websocket');
      const io = getIO();
      if (io && session.examId) {
        const completePayload = {
          sessionId,
          examId: String(session.examId),
          userId: String(session.userId),
        };
        io.to(String(session.examId)).emit('proctoring_session_completed', completePayload);
        console.log(`[ProctoringService] Đã emit completed event cho session ${sessionId}`);
      }
    } catch (notifyError) {
      console.warn('[ProctoringService] Không thể thông báo sự kiện completed qua socket', notifyError);
    }

    return session;
  } catch (error) {
    console.error('[ProctoringService] Lỗi khi complete phiên giám sát', error);
    throw error;
  }
}

/**
 * Gửi cảnh báo từ admin đến student
 */
async function sendWarning(sessionId, { sentBy, message } = {}) {
  if (!sessionId) {
    throw new Error('Session ID is required');
  }

  try {
    const session = await db.ExamSession.findByPk(sessionId);
    if (!session) {
      return null;
    }

    // --- [SỬA ĐỔI ĐỂ KHỚP VỚI JAVA] ---
    const customData = {
      severity: 'MEDIUM',
      isReviewed: false,
      sentBy: sentBy ?? null,
      message: message ?? 'Bạn đã nhận được cảnh báo từ giám thị'
    };

    const warningEvent = await db.ProctoringEvent.create({
      sessionId: sessionId,
      eventType: 'ADMIN_WARNING',
      eventData: JSON.stringify(customData), // Ép thành String để lưu vào cột TEXT
      timestamp: new Date() // Java bắt buộc có trường này
    });

    // Đẩy sự kiện giám sát lên Kafka cho dashboard giám thị (analytics-service)
    try {
      const { sendProctoringEvent } = require('./proctoringEvent.producer');
      await sendProctoringEvent({
        sessionId: sessionId,
        eventType: 'ADMIN_WARNING',
        eventData: customData,
        timestamp: warningEvent.timestamp,
      });
    } catch (kafkaError) {
      console.warn('[ProctoringService] Không thể gửi sự kiện proctoring-events lên Kafka', kafkaError);
    }

    try {
      const { getIO } = require('../config/websocket');
      const io = getIO();

      if (io && session.examId) {
        const warningPayload = {
          sessionId,
          examId: String(session.examId),
          userId: String(session.userId),
          sentBy: sentBy ?? null,
          message: message ?? 'Bạn đã nhận được cảnh báo từ giám thị',
          timestamp: new Date().toISOString(),
          eventId: warningEvent.id
        };
        io.to(String(session.examId)).emit('admin_warning', warningPayload);
        console.log(`[ProctoringService] Đã gửi cảnh báo đến session ${sessionId}`);
      }
    } catch (notifyError) {
      console.warn('[ProctoringService] Không thể thông báo cảnh báo qua socket', notifyError);
    }

    // ==========================================
    // BỔ SUNG: GỬI NOTIFICATION QUA KAFKA (Cho Sinh Viên)
    // ==========================================
    await sendNotification({
      recipientUserId: session.userId,
      title: "Cảnh báo vi phạm nội quy phòng thi",
      content: message ?? 'Bạn đã nhận được cảnh báo từ giám thị. Vui lòng tuân thủ quy định.',
      type: "WARNING",
      severity: "medium",
      extraData: {
        examId: session.examId,
        sessionId: session.id,
        sentBy: sentBy,
        eventId: warningEvent.id
      }
    });

    return warningEvent;
  } catch (error) {
    console.error('[ProctoringService] Lỗi khi gửi cảnh báo', error);
    throw error;
  }
}

/**
 * Lay chi tiet mot phiên giám sát theo ID
 */
async function getSessionById(sessionId) {
  if (!sessionId) {
    throw new Error('Session ID is required');
  }

  try {
    const session = await db.ExamSession.findByPk(sessionId);
    return session;
  } catch (error) {
    console.error(`Loi khi lay session ${sessionId}:`, error);
    throw error;
  }
}

/**
 * Danh dau mot su kien da duoc review (isReviewed = true/false)
 */
async function reviewEvent(eventId, isReviewed) {
  if (!eventId) {
    throw new Error('Event ID is required');
  }

  try {
    const event = await db.ProctoringEvent.findByPk(eventId);
    if (!event) {
      return null;
    }

    event.isReviewed = isReviewed;
    await event.save();
    return event;
  } catch (error) {
    console.error(`Loi khi review event ${eventId}:`, error);
    throw error;
  }
}

/**
 * Lay danh sach media (screenshot/video) cua mot phien thi.
 * media_captures lien ket bang session_id (schema khong co event_id).
 */
async function getMediaBySession(sessionId) {
  if (!sessionId) {
    throw new Error('Session ID is required');
  }

  try {
    const media = await db.MediaCapture.findAll({
      where: { sessionId },
      order: [['created_at', 'ASC']],
    });
    return media;
  } catch (error) {
    console.error(`Loi khi lay media cho session ${sessionId}:`, error);
    return [];
  }
}

/**
 * Store a compressed screen snapshot (periodic or on tab switch / share stop).
 * Read-only to business flows: only writes a MediaCapture row.
 */
async function saveScreenSnapshot(sessionId, imageData, label = 'SCREEN_SNAPSHOT') {
  if (!sessionId || !imageData) return null;
  if (typeof imageData !== 'string' || imageData.length > 2_000_000) {
    console.warn('[ProctoringService] Snapshot payload invalid or too large');
    return null;
  }
  const captureInfo = await persistScreenshotFile({ screenshotBase64: imageData, eventType: label });
  if (!captureInfo) return null;
  try {
    return await db.MediaCapture.create({
      sessionId,
      captureType: 'SCREENSHOT',
      captureUrl: captureInfo.storagePath,
      timestamp: new Date(),
    });
  } catch (error) {
    console.error('[ProctoringService] Không thể lưu media snapshot màn hình', error);
    return null;
  }
}

module.exports = {
  createSession,
  handleProctoringData,
  saveDetectionsAsEvents,
  getEventsBySession,
  getActiveSessions,
  getStudentsInExam,
  recordSessionActivity,
  terminateSession,
  completeSession,
  evaluateViolationThreshold,
  autoCloseSession,
  sendWarning,
  emitSessionStatusUpdate,
  toUuid,
  getSessionById,
  reviewEvent,
  getMediaBySession,
  saveScreenSnapshot,
};
