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
 * Câu hỏi trong exam_db.questions — dùng cho phân tích theo mức độ nhận thức và độ khó.
 */
@Entity
@Table(name = "questions")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Question {

    @Id
    private UUID id;

    private String text;

    private String type;

    private Integer difficulty;

    @Column(name = "cognitive_level")
    private String cognitiveLevel;

    private Integer score;

    private String explanation;

    @Column(name = "organization_id")
    private UUID organizationId;

    @Column(name = "created_at")
    private LocalDateTime createdAt;
}
