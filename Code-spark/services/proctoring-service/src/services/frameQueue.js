// src/services/frameQueue.js
// Hàng đợi xử lý frame cho proctoring.
//
// Mục đích: giữ event loop của Node không bị chặn bởi inference AI.
// Mỗi session có tối đa 1 frame đang xử lý; frame mới đến khi đang xử lý
// sẽ bị bỏ qua (thay vì xếp hàng dài) để không dồn ứng và không tăng tải AI.
//
// Luồng: socket handler -> enqueue() -> xử lý nền -> emit kết quả về socket.

const { EventEmitter } = require('events');

// Số session xử lý song song tối đa (mỗi session 1 frame đang chạy).
const MAX_CONCURRENT_SESSIONS = Number(process.env.PROCTORING_MAX_CONCURRENT_SESSIONS || 8);
// Số frame tối đa chờ xử lý cho 1 session trước khi bị drop.
const MAX_QUEUED_PER_SESSION = Number(process.env.PROCTORING_MAX_QUEUED_FRAMES || 2);

class FrameQueue extends EventEmitter {
  constructor() {
    super();
    // sessionId -> { queue: [], running: boolean }
    this._sessions = new Map();
  }

  /**
   * Đưa frame vào hàng đợi. Trả về true nếu frame được nhận, false nếu bị drop.
   */
  enqueue(sessionId, payload) {
    if (!sessionId) {
      return false;
    }

    let entry = this._sessions.get(sessionId);
    if (!entry) {
      entry = { queue: [], running: false };
      this._sessions.set(sessionId, entry);
    }

    if (entry.queue.length >= MAX_QUEUED_PER_SESSION) {
      this.emit('dropped', { sessionId, reason: 'queue_full' });
      return false;
    }

    entry.queue.push(payload);

    if (!entry.running) {
      entry.running = true;
      // Không await ở đây — vòng lặp xử lý chạy nền, không chặn caller.
      this._drain(sessionId).catch((error) => {
        console.error('[FrameQueue] Drain error', { sessionId, error });
      });
    }

    return true;
  }

  async _drain(sessionId) {
    const entry = this._sessions.get(sessionId);
    if (!entry) {
      return;
    }

    try {
      while (entry.queue.length > 0) {
        const payload = entry.queue.shift();
        try {
          await this.emit('process', payload);
        } catch (error) {
          console.error('[FrameQueue] Lỗi khi xử lý frame', { sessionId, error });
        }
      }
    } finally {
      entry.running = false;
      if (entry.queue.length === 0) {
        this._sessions.delete(sessionId);
      }
    }
  }

  /**
   * Số frame đang chờ (chưa tính frame đang xử lý).
   */
  pendingCount(sessionId) {
    const entry = this._sessions.get(sessionId);
    return entry ? entry.queue.length : 0;
  }

  /**
   * Xóa toàn bộ hàng đợi của một session (ví dụ khi session bị đóng).
   */
  clear(sessionId) {
    const entry = this._sessions.get(sessionId);
    if (entry) {
      entry.queue.length = 0;
      this._sessions.delete(sessionId);
    }
  }
}

module.exports = new FrameQueue();
module.exports.FrameQueue = FrameQueue;
module.exports.MAX_CONCURRENT_SESSIONS = MAX_CONCURRENT_SESSIONS;
module.exports.MAX_QUEUED_PER_SESSION = MAX_QUEUED_PER_SESSION;
