package com.dao.analyticsservice.repository;

import com.dao.analyticsservice.entity.ProctoringEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ProctoringEventRepository extends JpaRepository<ProctoringEvent, UUID> {

    List<ProctoringEvent> findBySessionId(UUID sessionId);

    /**
     * Kiểm tra sự kiện đã tồn tại để consumer Kafka không ghi trùng với bản ghi
     * mà proctoring-service đã lưu trực tiếp vào bảng.
     */
    boolean existsBySessionIdAndEventTypeAndTimestamp(UUID sessionId, String eventType,
                                                      java.time.Instant timestamp);

    /**
     * Sự kiện giám sát của một đề thi — đi qua bảng exam_sessions.
     */
    @Query("SELECT pe FROM ProctoringEvent pe "
            + "JOIN ExamSession es ON es.id = pe.sessionId "
            + "WHERE es.examId = :examId")
    List<ProctoringEvent> findByExamId(UUID examId);

    /**
     * Sự kiện giám sát của một thí sinh — đi qua bảng exam_sessions.
     */
    @Query("SELECT pe FROM ProctoringEvent pe "
            + "JOIN ExamSession es ON es.id = pe.sessionId "
            + "WHERE es.userId = :userId")
    List<ProctoringEvent> findByUserId(UUID userId);

    /**
     * Phân bố loại sự kiện trong một đề thi.
     */
    @Query("SELECT pe.eventType, COUNT(pe) FROM ProctoringEvent pe "
            + "JOIN ExamSession es ON es.id = pe.sessionId "
            + "WHERE es.examId = :examId "
            + "GROUP BY pe.eventType")
    List<Object[]> countEventTypesByExam(@Param("examId") UUID examId);
}
