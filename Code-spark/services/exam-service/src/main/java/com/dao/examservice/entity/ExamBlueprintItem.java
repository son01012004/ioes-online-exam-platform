package com.dao.examservice.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

/**
 * Một ô của ma trận đề: bao nhiêu câu ở mức độ nhận thức {@code cognitiveLevel}
 * nằm trong khoảng độ khó {@code [difficultyMin, difficultyMax]}.
 */
@Entity
@Table(name = "exam_blueprint_items", indexes = {
    @Index(name = "idx_exam_blueprint_items_blueprint", columnList = "blueprint_id")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExamBlueprintItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(columnDefinition = "uuid")
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "blueprint_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_exam_blueprint_items_blueprints"))
    private ExamBlueprint blueprint;

    @Enumerated(EnumType.STRING)
    @Column(name = "cognitive_level", nullable = false, length = 20)
    private CognitiveLevel cognitiveLevel;

    @Column(name = "difficulty_min", nullable = false)
    @Builder.Default
    private Integer difficultyMin = 1;

    @Column(name = "difficulty_max", nullable = false)
    @Builder.Default
    private Integer difficultyMax = 10;

    @Column(name = "question_count", nullable = false)
    @Builder.Default
    private Integer questionCount = 0;

    @Column(name = "display_order", nullable = false)
    @Builder.Default
    private Integer displayOrder = 0;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
