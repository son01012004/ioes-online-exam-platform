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
 * Đề thi trong exam_db.exams.
 */
@Entity
@Table(name = "exams")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Exam {

    @Id
    private UUID id;

    @Column(name = "course_id")
    private UUID courseId;

    private String title;

    private String description;

    @Column(name = "pass_score")
    private Integer passScore;

    @Column(name = "total_questions")
    private Integer totalQuestions;

    @Column(name = "duration_minutes")
    private Integer durationMinutes;

    @Column(name = "max_attempts")
    private Integer maxAttempts;

    @Column(name = "exam_type")
    private String examType;

    private Integer difficulty;

    private String status;

    @Column(name = "created_at")
    private LocalDateTime createdAt;
}
