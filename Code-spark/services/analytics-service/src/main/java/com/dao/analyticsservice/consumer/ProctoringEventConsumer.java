package com.dao.analyticsservice.consumer;

import com.dao.analyticsservice.entity.ProctoringEvent;
import com.dao.analyticsservice.repository.ProctoringEventRepository;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.UUID;

/**
 * Kafka Consumer nhận sự kiện giám sát từ proctoring-service (topic proctoring-events).
 *
 * <p>proctoring-service ghi trực tiếp vào bảng {@code exam_db.proctoring_events} và đồng thời
 * bắn event lên Kafka. Consumer này đồng bộ sang bảng của analytics-service theo cách idempotent
 * (khớp theo session + eventType + timestamp) nên chạy song song với ghi trực tiếp vẫn không
 * tạo bản ghi trùng.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class ProctoringEventConsumer {

    private final ProctoringEventRepository proctoringEventRepository;

    @KafkaListener(
            topics = "${kafka.topic.proctoring-events:proctoring-events}",
            groupId = "${spring.kafka.consumer.group-id:analytics-service}",
            properties = "spring.json.value.default.type=com.dao.analyticsservice.consumer.ProctoringEventConsumer$ProctoringEventMessage")
    public void consumeProctoringEvent(ProctoringEventMessage message) {
        if (message == null || message.getSessionId() == null) {
            log.warn("Bỏ qua proctoring event không có sessionId");
            return;
        }

        try {
            Instant eventTime = message.resolveTimestamp();

            boolean exists = proctoringEventRepository.existsBySessionIdAndEventTypeAndTimestamp(
                    message.getSessionId(), message.getEventType(), eventTime);
            if (exists) {
                log.debug("Sự kiện giám sát đã tồn tại, bỏ qua: session={}, type={}",
                        message.getSessionId(), message.getEventType());
                return;
            }

            ProctoringEvent event = new ProctoringEvent();
            event.setId(UUID.randomUUID());
            event.setSessionId(message.getSessionId());
            event.setEventType(message.getEventType());
            event.setEventData(message.resolveEventData());
            event.setTimestamp(eventTime);
            event.setCreatedAt(Instant.now());

            proctoringEventRepository.save(event);
            log.info("Đã đồng bộ sự kiện giám sát: session={}, type={}",
                    message.getSessionId(), message.getEventType());
        } catch (Exception e) {
            log.error("Lỗi khi đồng bộ sự kiện giám sát session={}: {}",
                    message.getSessionId(), e.getMessage(), e);
        }
    }

    /**
     * Payload của sự kiện giám sát do proctoring-service gửi lên topic proctoring-events.
     *
     * <p>timestamp và eventData nhận nhiều kiểu dữ liệu (epoch millis / ISO-8601, chuỗi JSON /
     * object) để tương thích với các message đã phát trước khi đổi contract.
     */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class ProctoringEventMessage {
        private UUID sessionId;
        private String eventType;
        private Object eventData;
        private Object timestamp;

        public UUID getSessionId() { return sessionId; }
        public void setSessionId(UUID sessionId) { this.sessionId = sessionId; }
        public String getEventType() { return eventType; }
        public void setEventType(String eventType) { this.eventType = eventType; }
        public Object getEventData() { return eventData; }
        public void setEventData(Object eventData) { this.eventData = eventData; }
        public Object getTimestamp() { return timestamp; }
        public void setTimestamp(Object timestamp) { this.timestamp = timestamp; }

        /**
         * Chuyển timestamp về Instant, chấp nhận epoch millis hoặc ISO-8601.
         */
        public Instant resolveTimestamp() {
            if (timestamp instanceof Number number) {
                return Instant.ofEpochMilli(number.longValue());
            }
            if (timestamp instanceof String text && !text.isBlank()) {
                try {
                    return Instant.parse(text);
                } catch (DateTimeParseException ignored) {
                    try {
                        return Instant.ofEpochMilli(Long.parseLong(text.trim()));
                    } catch (NumberFormatException ignoredToo) {
                        // Không đọc được thì dùng thời điểm hiện tại.
                    }
                }
            }
            return Instant.now();
        }

        /**
         * eventData lưu vào cột TEXT nên chuẩn hoá về chuỗi JSON.
         */
        public String resolveEventData() {
            if (eventData == null) {
                return null;
            }
            if (eventData instanceof String text) {
                return text;
            }
            try {
                return new ObjectMapper().writeValueAsString(eventData);
            } catch (JsonProcessingException e) {
                return String.valueOf(eventData);
            }
        }
    }
}
