package com.dao.examservice.repository;

import com.dao.examservice.entity.ExamQuestion;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface ExamQuestionRepository extends JpaRepository<ExamQuestion, UUID> {

    /**
     * Find all questions for a specific exam, ordered by displayOrder.
     * Used to retrieve exam questions for display/taking the exam.
     * Eagerly fetches the linked question: controllers map entities to DTOs
     * after the service transaction has closed (open-in-view disabled).
     */
    @EntityGraph(attributePaths = {"question"})
    @Query("SELECT eq FROM ExamQuestion eq WHERE eq.exam.id = :examId ORDER BY eq.displayOrder")
    List<ExamQuestion> findByExamIdOrderByDisplayOrder(@Param("examId") UUID examId);

    /**
     * Count total questions in an exam.
     * Used for validation and statistics.
     */
    @Query("SELECT COUNT(eq) FROM ExamQuestion eq WHERE eq.exam.id = :examId")
    long countByExamId(@Param("examId") UUID examId);

    /**
     * Delete all questions from an exam.
     * Used when regenerating exam questions or deleting exam.
     */
    void deleteByExamId(UUID examId);

    /**
     * Check if a specific question exists in an exam.
     * Used to prevent duplicate questions in same exam.
     */
    boolean existsByExamIdAndQuestionId(UUID examId, UUID questionId);

    /**
     * Xoá các liên kết câu hỏi - đề cho một tập câu hỏi.
     * Cần gọi trước khi xoá Question để tránh vi phạm khoá ngoại.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM ExamQuestion eq WHERE eq.question.id IN :questionIds")
    void deleteAllByQuestionIdIn(@Param("questionIds") Collection<UUID> questionIds);

    /**
     * Đếm số liên kết đề - câu hỏi cho một tập câu hỏi.
     */
    @Query("SELECT COUNT(eq) FROM ExamQuestion eq WHERE eq.question.id IN :questionIds")
    long countByQuestionIdIn(@Param("questionIds") Collection<UUID> questionIds);
}

