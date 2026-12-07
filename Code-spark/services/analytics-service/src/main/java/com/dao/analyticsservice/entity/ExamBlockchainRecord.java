package com.dao.analyticsservice.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Bản ghi bằng chứng blockchain của một bài nộp — exam_db.exam_blockchain_records.
 * Dùng để báo cáo trạng thái xác thực on-chain cho từng thí sinh.
 */
@Entity
@Table(name = "exam_blockchain_records")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ExamBlockchainRecord {

    @Id
    private UUID id;

    @jakarta.persistence.Column(name = "submission_id")
    private UUID submissionId;

    @jakarta.persistence.Column(name = "exam_id")
    private UUID examId;

    @jakarta.persistence.Column(name = "student_id")
    private UUID studentId;

    @jakarta.persistence.Column(name = "student_address")
    private String studentAddress;

    @jakarta.persistence.Column(name = "result_hash")
    private String resultHash;

    @jakarta.persistence.Column(name = "chain_result_hash")
    private String chainResultHash;

    @jakarta.persistence.Column(name = "tx_hash")
    private String txHash;

    private String status;

    @jakarta.persistence.Column(name = "block_number")
    private Long blockNumber;

    @jakarta.persistence.Column(name = "error_message")
    private String errorMessage;

    @jakarta.persistence.Column(name = "recorded_at")
    private LocalDateTime recordedAt;
}
