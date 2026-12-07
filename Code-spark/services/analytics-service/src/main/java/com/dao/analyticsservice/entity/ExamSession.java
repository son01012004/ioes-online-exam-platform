package com.dao.analyticsservice.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Phiên thi trong exam_db.exam_sessions — nguồn dữ liệu vi phạm và thời gian làm bài.
 */
@Entity
@Table(name = "exam_sessions")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ExamSession {

    @Id
    private UUID id;

    @Column(name = "exam_id")
    private UUID examId;

    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "submission_id")
    private UUID submissionId;

    @Column(name = "organization_id")
    private UUID organizationId;

    private String status;

    @Column(name = "start_time")
    private LocalDateTime startTime;

    @Column(name = "end_time")
    private LocalDateTime endTime;

    @Column(name = "max_severity_level")
    private String maxSeverityLevel;

    @Column(name = "high_severity_violation_count")
    private Integer highSeverityViolationCount;

    @Column(name = "violation_threshold_count")
    private Integer violationThresholdCount;

    @Column(name = "is_auto_closed")
    private Boolean isAutoClosed;

    @Column(name = "auto_fail_reason")
    private String autoFailReason;

    @Column(name = "created_at")
    private LocalDateTime createdAt;
}
