package com.dao.analyticsservice.repository;

import com.dao.analyticsservice.entity.QuizSubmission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface QuizSubmissionRepository extends JpaRepository<QuizSubmission, UUID> {

    List<QuizSubmission> findByStudentId(UUID studentId);

    List<QuizSubmission> findByQuizId(UUID quizId);

    List<QuizSubmission> findByStudentIdAndQuizId(UUID studentId, UUID quizId);

    long countByStudentId(UUID studentId);

    /**
     * Điểm trung bình của một thí sinh trên tất cả bài thi.
     */
    @Query("SELECT AVG(qs.score) FROM QuizSubmission qs WHERE qs.studentId = :studentId AND qs.isFinal = true")
    Double findAverageScoreByStudent(@Param("studentId") UUID studentId);

    /**
     * Điểm trung bình của toàn bộ thí sinh trên tất cả bài thi — mốc so sánh.
     */
    @Query("SELECT AVG(qs.score) FROM QuizSubmission qs WHERE qs.isFinal = true")
    Double findOverallAverageScore();

    /**
     * Tổng số lượt thi của một thí sinh.
     */
    @Query("SELECT COUNT(qs) FROM QuizSubmission qs WHERE qs.studentId = :studentId AND qs.isFinal = true")
    long countFinalSubmissions(@Param("studentId") UUID studentId);

    /**
     * Điểm cao nhất của một thí sinh.
     */
    @Query("SELECT MAX(qs.score) FROM QuizSubmission qs WHERE qs.studentId = :studentId AND qs.isFinal = true")
    Integer findBestScore(@Param("studentId") UUID studentId);

    /**
     * Điểm trung bình theo từng bài thi trên toàn hệ thống.
     */
    @Query("SELECT qs.quizId, AVG(qs.score), COUNT(qs) "
            + "FROM QuizSubmission qs "
            + "WHERE qs.isFinal = true "
            + "GROUP BY qs.quizId")
    List<Object[]> getExamLeaderboard();
}
