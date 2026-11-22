/**
 * Kiểm thử cơ chế tự động xử lý theo mức độ nghiêm trọng.
 *
 * Kịch bản: gửi liên tiếp các frame gây vi phạm cho tới khi vượt ngưỡng,
 * kiểm tra phiên thi bị tự động đóng (is_auto_closed) với lý do đúng.
 *
 * Chạy: node scripts/auto-close-test.js
 */
const fs = require('fs');
const path = require('path');
const { io } = require('socket.io-client');

const SERVICE_URL = process.env.PROCTORING_WS_URL || 'http://127.0.0.1:8082';
const EXAM_ID = process.env.TEST_EXAM_ID || '05bac3ad-66c2-4965-ac60-a6cc4980b999';
const USER_ID = process.env.TEST_USER_ID || 'c8e58f3b-af84-4bd8-8c1d-170abcc8d93b';
const SHOTS_DIR = path.resolve(__dirname, '../uploads/screenshots');

const db = require('../src/models');

function findFile(prefix) {
  const match = fs.readdirSync(SHOTS_DIR).find((f) => f.startsWith(prefix));
  if (!match) {
    throw new Error(`Không tìm thấy file test bắt đầu bằng: ${prefix}`);
  }
  return path.join(SHOTS_DIR, match);
}

function waitForEvent(socket, eventName, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timeout ${timeoutMs}ms chờ '${eventName}'`));
    }, timeoutMs);
    const handler = (data) => {
      clearTimeout(timer);
      socket.off(eventName, handler);
      resolve(data);
    };
    socket.on(eventName, handler);
  });
}

async function main() {
  const socket = await io(SERVICE_URL, {
    path: '/socket.io',
    query: { examId: EXAM_ID, userId: USER_ID, userType: 'student' },
    transports: ['polling'],
    reconnection: false,
    timeout: 15000,
  }).on('connect', () => {}).on('connect_error', (e) => { throw e; });

  await new Promise((resolve) => socket.on('connect', resolve));
  const sessionInfo = await waitForEvent(socket, 'session_info', 15000);
  const sessionId = sessionInfo.sessionId;
  console.log(`📌 session_id = ${sessionId}`);

  // Reset phiên về ACTIVE và xoá vi phạm cũ.
  await db.ExamSession.update(
    {
      status: 'ACTIVE',
      isAutoClosed: false,
      autoFailReason: null,
      highSeverityViolationCount: 0,
      maxSeverityLevel: null,
    },
    { where: { id: sessionId } }
  );
  await db.ProctoringEvent.destroy({ where: { sessionId } });

  const image = `data:image/jpeg;base64,${fs
    .readFileSync(findFile('MULTIPLE_FACES_'))
    .toString('base64')}`;

  const threshold = (await db.ExamSession.findByPk(sessionId)).violationThresholdCount || 3;
  console.log(`🎯 Ngưỡng vi phạm của phiên: ${threshold}`);

  let closed = false;
  for (let i = 1; i <= threshold + 2; i++) {
    socket.emit('stream_frame_for_ai', {
      image,
      sessionId,
      studentId: USER_ID,
      examId: EXAM_ID,
      timestamp: Date.now(),
    });

    // Chờ đủ lâu để qua cửa sổ chống trùng 3s.
    await new Promise((r) => setTimeout(r, 4000));

    const session = await db.ExamSession.findByPk(sessionId);
    const events = await db.ProctoringEvent.count({ where: { sessionId } });
    console.log(
      `   Lần ${i}: vi phạm=${events}, status=${session.status}, autoClosed=${session.isAutoClosed}`
    );

    if (session.isAutoClosed) {
      closed = true;
      console.log(`   🔒 ĐÃ TỰ ĐÓNG PHIÊN`);
      console.log(`      Lý do: ${session.autoFailReason}`);
      console.log(`      maxSeverityLevel=${session.maxSeverityLevel}, highSeverityCount=${session.highSeverityViolationCount}`);
      break;
    }
  }

  console.log(closed ? '\n✅ PASS: phiên thi bị tự động khóa khi vượt ngưỡng vi phạm' : '\n❌ FAIL: phiên thi không bị tự đóng');
  socket.disconnect();
  process.exit(closed ? 0 : 1);
}

main().catch((error) => {
  console.error('Lỗi:', error.message);
  process.exit(1);
});
