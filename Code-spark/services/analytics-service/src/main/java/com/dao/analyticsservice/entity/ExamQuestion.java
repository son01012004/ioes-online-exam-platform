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
 * Bảng nối exam_db.exam_questions giữa đề thi và câu hỏi.
 */
@Entity
@Table(name = "exam_questions")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ExamQuestion {

    @Id
    private UUID id;

    @Column(name = "exam_id")
    private UUID examId;

    @Column(name = "question_id")
    private UUID questionId;

    @Column(name = "display_order")
    private Integer displayOrder;

    private Integer score;

    @Column(name = "created_at")
    private LocalDateTime createdAt;
}
