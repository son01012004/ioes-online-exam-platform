package com.dao.analyticsservice.repository;

import com.dao.analyticsservice.entity.ExamBlockchainRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ExamBlockchainRecordRepository extends JpaRepository<ExamBlockchainRecord, UUID> {

    List<ExamBlockchainRecord> findByExamId(UUID examId);

    List<ExamBlockchainRecord> findByStudentId(UUID studentId);

    List<ExamBlockchainRecord> findBySubmissionId(UUID submissionId);

    /**
     * Số bản ghi theo trạng thái xác thực on-chain.
     */
    @Query("SELECT r.status, COUNT(r) FROM ExamBlockchainRecord r GROUP BY r.status")
    List<Object[]> countGroupByStatus();
}
