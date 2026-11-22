/**
 * Kịch bản kiểm thử end-to-end luồng giám sát AI.
 *
 * Luồng: client kết nối Socket.IO -> gửi frame -> proctoring-service gọi AI
 * -> AI trả event -> service lưu proctoring_events -> emit proctoring_alert.
 *
 * Chạy: node scripts/e2e-proctoring-test.js
 */
const fs = require('fs');
const path = require('path');
const { io } = require('socket.io-client');

const SERVICE_URL = process.env.PROCTORING_WS_URL || 'http://127.0.0.1:8082';
const EXAM_ID = process.env.TEST_EXAM_ID || '05bac3ad-66c2-4965-ac60-a6cc4980b999';
const USER_ID = process.env.TEST_USER_ID || 'c8e58f3b-af84-4bd8-8c1d-170abcc8d93b';

const SHOTS_DIR = path.resolve(__dirname, '../uploads/screenshots');
// Các frame dùng để kiểm thử, đặt tên theo tình huống kỳ vọng.
const TEST_CASES = [
  {
    name: 'Nhìn xuống / liếc mắt (LOOKING_AWAY + GAZE_AWAY)',
    file: 'LOOKING_AWAY_20261115011014433_0f9b7d1a-1599-41d5-bcdb-ee82dd66974f.jpg',
    expect: ['LOOKING_AWAY', 'GAZE_AWAY'],
  },
  {
    name: 'Nhiều người trong khung hình (MULTIPLE_FACES)',
    file: 'MULTIPLE_FACES_20261115011014392_65405e78-b812-4aab-a487-fb418c06fb31.jpg',
    expect: ['MULTIPLE_FACES'],
  },
  {
    name: 'Gaze gần như chính giữa (không kỳ vọng GAZE_AWAY)',
    file: 'LOOKING_AWAY_20261115011018681_ecbcda0c-3a83-4111-9744-119ba973c82c.jpg',
    expect: ['LOOKING_AWAY'],
    forbid: ['GAZE_AWAY'],
  },
];

function findFile(name) {
  const direct = path.join(SHOTS_DIR, name);
  if (fs.existsSync(direct)) {
    return direct;
  }
  const files = fs.readdirSync(SHOTS_DIR);
  const match = files.find((f) => f.startsWith(name.split('_')[0]));
  if (!match) {
    throw new Error(`Không tìm thấy file test: ${name}`);
  }
  return path.join(SHOTS_DIR, match);
}

function connect() {
  return new Promise((resolve, reject) => {
    const socket = io(SERVICE_URL, {
      path: '/socket.io',
      query: { examId: EXAM_ID, userId: USER_ID, userType: 'student' },
      transports: ['polling'],
      reconnection: false,
      timeout: 15000,
    });
    const timer = setTimeout(() => reject(new Error('Timeout kết nối Socket.IO')), 15000);
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForEvent(socket, eventName, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timeout ${timeoutMs}ms chờ event '${eventName}'`));
    }, timeoutMs);
    const handler = (data) => {
      clearTimeout(timer);
      socket.off(eventName, handler);
      resolve(data);
    };
    socket.on(eventName, handler);
  });
}

/**
 * Mở lại phiên thi để test chạy lại được nhiều lần.
 * Phiên bị TERMINATED sau khi đạt ngưỡng vi phạm nên không nhận vi phạm mới.
 */
async function resetSession(sessionId) {
  const db = require('../src/models');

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

  console.log('🔄 Đã reset phiên thi về ACTIVE và xoá vi phạm cũ');
}

async function main() {
  const socket = await connect();
  console.log(`✅ Đã kết nối ${SERVICE_URL} (socket ${socket.id})`);

  // Chờ backend trả session_id để gửi frame đúng phiên.
  const sessionInfo = await waitForEvent(socket, 'session_info', 15000);
  const sessionId = sessionInfo.sessionId;
  console.log(`📌 session_id = ${sessionId}`);
  console.log(`   exam_id=${sessionInfo.examId} user_id=${sessionInfo.userId}`);

  await resetSession(sessionId);

  const alerts = [];
  socket.on('proctoring_alert', (data) => {
    alerts.push(data);
    console.log(`   📨 proctoring_alert: ${data.eventType}`);
  });

  const results = [];

  for (const testCase of TEST_CASES) {
    console.log(`\n▶️  ${testCase.name}`);
    const filePath = findFile(testCase.file);
    const image = `data:image/jpeg;base64,${fs.readFileSync(filePath).toString('base64')}`;

    // Mỗi test case dùng phiên sạch: vi phạm tích lũy sẽ kích hoạt tự đóng phiên.
    await resetSession(sessionId);

    const before = alerts.length;
    socket.emit('stream_frame_for_ai', {
      image,
      sessionId,
      studentId: USER_ID,
      examId: EXAM_ID,
      timestamp: Date.now(),
    });

    // Chờ frame_processed (AI đã xong) rồi thêm chút để alert về tới.
    try {
      await waitForEvent(socket, 'frame_processed', 60000);
    } catch (error) {
      console.log(`   ❌ ${error.message}`);
      results.push({ testCase, passed: false, reason: error.message });
      continue;
    }

    await new Promise((r) => setTimeout(r, 1200));

    const newAlerts = alerts.slice(before);
    const types = newAlerts.map((a) => a.eventType);
    const missing = testCase.expect.filter((t) => !types.includes(t));
    const forbidden = (testCase.forbid || []).filter((t) => types.includes(t));

    if (missing.length > 0 || forbidden.length > 0) {
      console.log(`   ❌ Thiếu: ${missing.join(', ') || '-'} | Có dư: ${forbidden.join(', ') || '-'}`);
      console.log(`      Nhận được: ${types.join(', ') || '(không có)'}`);
      results.push({ testCase, passed: false, types, missing, forbidden });
    } else {
      console.log(`   ✅ Nhận đúng: ${types.join(', ')}`);
      results.push({ testCase, passed: true, types });
    }

    // Service chống trùng vi phạm cùng loại trong 3s -> chờ trước test case kế tiếp.
    await new Promise((r) => setTimeout(r, 3500));
  }

  console.log('\n===== TỔNG KẾT =====');  const passed = results.filter((r) => r.passed).length;
  console.log(`${passed}/${results.length} test case PASS`);
  results.forEach((r) => {
    console.log(`  ${r.passed ? '✅' : '❌'} ${r.testCase.name}`);
  });
  console.log(`session_id để tra cứu DB: ${sessionId}`);

  socket.disconnect();
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((error) => {
  console.error('Lỗi:', error.message);
  process.exit(1);
});
