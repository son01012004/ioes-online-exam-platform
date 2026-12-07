package com.dao.analyticsservice.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

/**
 * Sự kiện giám sát trong exam_db.proctoring_events.
 * Bảng này gắn với exam_sessions qua session_id (không có exam_id/submission_id).
 *
 * <p>timestamp/created_at là cột {@code timestamp with time zone} nên ánh xạ sang
 * {@link Instant} để giữ đúng mốc thời gian, tránh lệch do múi giờ của JVM.
 */
@Entity
@Table(name = "proctoring_events")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ProctoringEvent {

    @Id
    private UUID id;

    @Column(name = "session_id")
    private UUID sessionId;

    @Column(name = "event_type")
    private String eventType;

    @Column(name = "event_data", columnDefinition = "text")
    private String eventData;

    @Column(name = "timestamp")
    private Instant timestamp;

    @Column(name = "created_at")
    private Instant createdAt;
}
