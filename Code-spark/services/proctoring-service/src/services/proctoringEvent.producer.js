// file: src/services/proctoringEvent.producer.js
const { Kafka } = require('kafkajs');

// Topic do analytics-service consume để dựng dashboard giám sát
const TOPIC = 'proctoring-events';

const kafka = new Kafka({
  clientId: process.env.KAFKA_CLIENT_ID || 'proctoring-service',
  brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
});

const producer = kafka.producer();
let isConnected = false;

async function connectProducer() {
  try {
    await producer.connect();
    isConnected = true;
    console.log('✅ [KAFKA] Đã kết nối thành công Kafka Producer (proctoring-events)!');
  } catch (error) {
    console.error('❌ [KAFKA ERROR] Lỗi kết nối Kafka Producer (proctoring-events):', error);
    isConnected = false;
  }
}

/**
 * Đẩy sự kiện giám sát lên topic proctoring-events.
 *
 * @param {Object} event
 * @param {string} event.sessionId - UUID phiên giám sát (exam_sessions.id).
 * @param {string} event.eventType - Loại sự kiện (FACE_ABSENT, TAB_SWITCH, ...).
 * @param {Object} [event.eventData] - Dữ liệu bổ sung của sự kiện.
 * @param {Date}   [event.timestamp] - Thời điểm ghi nhận.
 */
async function sendProctoringEvent(event) {
  if (!isConnected) {
    console.warn('⚠️ [KAFKA] Producer chưa kết nối, bỏ qua gửi sự kiện proctoring-events.');
    return;
  }

  try {
    const payload = {
      sessionId: event.sessionId,
      eventType: event.eventType,
      // eventData lưu vào cột TEXT nên gửi dạng chuỗi JSON,
      // khớp với cách proctoring-service đã lưu trực tiếp vào bảng.
      eventData: typeof event.eventData === 'string'
        ? event.eventData
        : (event.eventData ? JSON.stringify(event.eventData) : null),
      // epoch millis để khớp với trường Long của consumer.
      timestamp: event.timestamp instanceof Date
        ? event.timestamp.getTime()
        : (typeof event.timestamp === 'number' ? event.timestamp : Date.now()),
    };

    await producer.send({
      topic: TOPIC,
      messages: [{ key: event.sessionId, value: JSON.stringify(payload) }],
    });

    console.log(`📤 [KAFKA] Đã gửi sự kiện giám sát ${event.eventType} (session ${event.sessionId})`);
  } catch (error) {
    console.error('❌ [KAFKA ERROR] Lỗi khi gửi sự kiện proctoring-events:', error);
  }
}

module.exports = {
  connectProducer,
  sendProctoringEvent,
};
