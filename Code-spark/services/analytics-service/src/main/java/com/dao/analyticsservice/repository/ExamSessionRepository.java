package com.dao.analyticsservice.repository;

import com.dao.analyticsservice.entity.ExamSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ExamSessionRepository extends JpaRepository<ExamSession, UUID> {

    List<ExamSession> findByExamId(UUID examId);

    List<ExamSession> findByUserId(UUID userId);

    /**
     * Tổng số vi phạm mức cao của một thí sinh.
     */
    @Query("SELECT COALESCE(SUM(es.highSeverityViolationCount), 0) "
            + "FROM ExamSession es WHERE es.userId = :userId")
    long sumHighSeverityViolations(@Param("userId") UUID userId);

    /**
     * Thời gian làm bài trung bình (phút) của một thí sinh.
     */
    @Query("SELECT AVG(timestampdiff(second, es.startTime, es.endTime)) / 60.0 "
            + "FROM ExamSession es "
            + "WHERE es.userId = :userId AND es.endTime IS NOT NULL")
    Double findAverageDurationMinutes(@Param("userId") UUID userId);
}
