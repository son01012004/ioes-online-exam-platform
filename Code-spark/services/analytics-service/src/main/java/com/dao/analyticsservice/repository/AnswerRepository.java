package com.dao.analyticsservice.repository;

import com.dao.analyticsservice.entity.Answer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface AnswerRepository extends JpaRepository<Answer, UUID> {

    List<Answer> findBySubmissionId(UUID submissionId);

    List<Answer> findBySubmissionIdIn(List<UUID> submissionIds);

    /**
     * Tỉ lệ đúng theo mức độ nhận thức, chỉ tính trong một đề thi.
     */
    @Query("SELECT q.cognitiveLevel, COUNT(a), SUM(CASE WHEN a.isCorrect = true THEN 1 ELSE 0 END) "
            + "FROM Answer a JOIN Question q ON q.id = a.questionId "
            + "WHERE q.cognitiveLevel IS NOT NULL "
            + "AND a.submissionId IN (SELECT qs.id FROM QuizSubmission qs WHERE qs.quizId = :quizId) "
            + "GROUP BY q.cognitiveLevel")
    List<Object[]> getCorrectnessByCognitiveLevel(@Param("quizId") UUID quizId);

    /**
     * Tỉ lệ đúng theo độ khó, chỉ tính trong một đề thi.
     */
    @Query("SELECT q.difficulty, COUNT(a), SUM(CASE WHEN a.isCorrect = true THEN 1 ELSE 0 END) "
            + "FROM Answer a JOIN Question q ON q.id = a.questionId "
            + "WHERE q.difficulty IS NOT NULL "
            + "AND a.submissionId IN (SELECT qs.id FROM QuizSubmission qs WHERE qs.quizId = :quizId) "
            + "GROUP BY q.difficulty")
    List<Object[]> getCorrectnessByDifficulty(@Param("quizId") UUID quizId);

    /**
     * Tỉ lệ đúng theo loại câu hỏi, chỉ tính trong một đề thi.
     */
    @Query("SELECT q.type, COUNT(a), SUM(CASE WHEN a.isCorrect = true THEN 1 ELSE 0 END) "
            + "FROM Answer a JOIN Question q ON q.id = a.questionId "
            + "WHERE q.type IS NOT NULL "
            + "AND a.submissionId IN (SELECT qs.id FROM QuizSubmission qs WHERE qs.quizId = :quizId) "
            + "GROUP BY q.type")
    List<Object[]> getCorrectnessByQuestionType(@Param("quizId") UUID quizId);

    /**
     * Độ khó của từng câu hỏi trong một đề thi (tỉ lệ sai) — phân tích câu hỏi vấp.
     */
    @Query("SELECT a.questionId, q.text, q.type, q.difficulty, q.cognitiveLevel, "
            + "COUNT(a), SUM(CASE WHEN a.isCorrect = true THEN 1 ELSE 0 END) "
            + "FROM Answer a JOIN Question q ON q.id = a.questionId "
            + "WHERE a.submissionId IN (SELECT qs.id FROM QuizSubmission qs WHERE qs.quizId = :quizId) "
            + "GROUP BY a.questionId, q.text, q.type, q.difficulty, q.cognitiveLevel")
    List<Object[]> getExamQuestionDifficulty(@Param("quizId") UUID quizId);

    /**
     * Câu hỏi thí sinh sai nhiều nhất trong một đề thi.
     */
    @Query("SELECT a.questionId, q.text, q.type, q.difficulty, q.cognitiveLevel, "
            + "COUNT(a), SUM(CASE WHEN a.isCorrect = true THEN 1 ELSE 0 END) "
            + "FROM Answer a JOIN Question q ON q.id = a.questionId "
            + "WHERE a.submissionId IN (SELECT qs.id FROM QuizSubmission qs WHERE qs.quizId = :quizId) "
            + "GROUP BY a.questionId, q.text, q.type, q.difficulty, q.cognitiveLevel "
            + "HAVING SUM(CASE WHEN a.isCorrect = true THEN 1 ELSE 0 END) < COUNT(a) "
            + "ORDER BY COUNT(a) DESC")
    List<Object[]> getFailedQuestionsByExam(@Param("quizId") UUID quizId);
}
