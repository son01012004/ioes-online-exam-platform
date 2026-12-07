package com.dao.analyticsservice.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Kết quả thi đã chuẩn hoá — bảng exam_results do analytics-service tự quản lý.
 * Nguồn gốc là exam_db.quiz_submissions, được đồng bộ qua AnalyticsSyncService.
 */
@Entity
@Table(name = "exam_results")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ExamResult {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private UUID examId;

    private UUID submissionId;

    @Column(name = "user_id")
    private UUID userId;

    private double score;

    private LocalDateTime createdAt;
}
