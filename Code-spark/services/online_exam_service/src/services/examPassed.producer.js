// file: src/services/examPassed.producer.js

const { Kafka } = require('kafkajs');

// Topic do profile-service consume (messaging/dto/ExamPassedEvent.java)
const TOPIC = 'exam.passed';

const kafka = new Kafka({
  clientId: process.env.KAFKA_CLIENT_ID || 'online-exam-service',
  brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
});

const producer = kafka.producer();
let isConnected = false;

async function connectProducer() {
  try {
    await producer.connect();
    isConnected = true;
    console.log('✅ [KAFKA] Đã kết nối thành công Kafka Producer (exam.passed)!');
  } catch (error) {
    console.error('❌ [KAFKA ERROR] Lỗi kết nối Kafka Producer (exam.passed):', error);
    isConnected = false;
  }
}

/**
 * Gửi sự kiện học sinh đỗ kỳ thi lên topic exam.passed.
 * profile-service dùng event này để cộng examsPassed và điểm vào profile.
 *
 * @param {Object} data
 * @param {string} data.examId - UUID của kỳ thi.
 * @param {string} data.userId - UUID user từ identity-service.
 * @param {string} [data.courseId] - UUID course (nếu có).
 * @param {string} [data.examTitle] - Tên kỳ thi.
 * @param {number} data.score - Điểm thi.
 */
async function sendExamPassed(data) {
  if (!isConnected) {
    console.warn('⚠️ [KAFKA] Producer chưa kết nối, bỏ qua gửi sự kiện exam.passed.');
    return;
  }

  try {
    const payload = {
      examId: data.examId,
      userId: data.userId,
      courseId: data.courseId || null,
      examTitle: data.examTitle || '',
      score: data.score,
      timestamp: Date.now(),
    };

    await producer.send({
      topic: TOPIC,
      messages: [{ key: data.examId, value: JSON.stringify(payload) }],
    });

    console.log(`📤 [KAFKA] Đã gửi sự kiện exam.passed cho user: ${data.userId}`);
  } catch (error) {
    console.error('❌ [KAFKA ERROR] Lỗi khi gửi sự kiện exam.passed:', error);
  }
}

module.exports = {
  connectProducer,
  sendExamPassed,
};
