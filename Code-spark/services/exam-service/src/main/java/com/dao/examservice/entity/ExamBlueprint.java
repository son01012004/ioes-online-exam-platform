package com.dao.examservice.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Ma trận đề thi — cấu hình phân bổ số câu theo mức độ nhận thức (Bloom) và độ khó.
 *
 * <p>Mỗi đề thi có tối đa một ma trận đang active. Khi sinh câu hỏi theo ma trận,
 * hệ thống chọn đúng số câu cho mỗi ô (mức độ nhận thức × khoảng độ khó).</p>
 */
@Entity
@Table(name = "exam_blueprints", indexes = {
    @Index(name = "idx_exam_blueprints_exam", columnList = "exam_id")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExamBlueprint {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(columnDefinition = "uuid")
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_exam_blueprints_exams"))
    private Exam exam;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(name = "total_questions", nullable = false)
    @Builder.Default
    private Integer totalQuestions = 0;

    /** Xáo trộn thứ tự câu hỏi theo từng phiên làm bài. */
    @Column(name = "shuffle_questions", nullable = false)
    @Builder.Default
    private Boolean shuffleQuestions = true;

    /** Xáo trộn thứ tự đáp án theo từng phiên làm bài. */
    @Column(name = "shuffle_options", nullable = false)
    @Builder.Default
    private Boolean shuffleOptions = true;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private Boolean isActive = true;

    @Column(name = "created_by", columnDefinition = "uuid")
    private UUID createdBy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "blueprint", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @OrderBy("displayOrder ASC")
    @Builder.Default
    private List<ExamBlueprintItem> items = new ArrayList<>();
}
