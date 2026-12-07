package com.dao.analyticsservice.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Báo cáo tổng hợp cho một bài thi: kết quả, phân tích câu hỏi, vi phạm và xác thực blockchain.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExamReportResponse {

    private UUID examId;

    private String examTitle;

    private String examStatus;

    private Integer passScore;

    private LocalDateTime generatedAt;

    private Summary summary;

    private QuestionAnalysis questionAnalysis;

    private IntegrityAnalysis integrity;

    private BlockchainAnalysis blockchain;

    private List<StudentResult> students;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Summary {
        private long totalAttempts;
        private long totalStudents;
        private long passedStudents;
        private long failedStudents;
        private double passRate;
        private double averageScore;
        private double medianScore;
        private double highestScore;
        private double lowestScore;
        private double averageDurationMinutes;
        private double averageCorrectAnswers;
        private double averageWrongAnswers;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class QuestionAnalysis {
        /** Phân bố câu hỏi theo mức độ nhận thức. */
        private List<LevelBreakdown> byCognitiveLevel;
        /** Phân bố câu hỏi theo độ khó. */
        private List<LevelBreakdown> byDifficulty;
        /** Tỉ lệ đúng theo loại câu hỏi. */
        private List<LevelBreakdown> byQuestionType;
        /** Câu hỏi có tỉ lệ đúng thấp nhất — thí sinh hay vấp. */
        private List<DifficultQuestion> hardestQuestions;
        private int totalQuestions;
        private int attemptedQuestions;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LevelBreakdown {
        private String label;
        private long count;
        private long correctCount;
        private double correctRate;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DifficultQuestion {
        private UUID questionId;
        private String questionText;
        private String questionType;
        private Integer difficulty;
        private String cognitiveLevel;
        private long answerCount;
        private long correctCount;
        private double correctRate;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class IntegrityAnalysis {
        private long totalSessions;
        private long activeSessions;
        private long completedSessions;
        private long terminatedSessions;
        private long autoClosedSessions;
        private long totalProctoringEvents;
        private double violationRate;
        private List<EventTypeCount> eventTypeDistribution;
        private List<SuspiciousSubmission> suspiciousSubmissions;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EventTypeCount {
        private String eventType;
        private long count;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SuspiciousSubmission {
        private UUID submissionId;
        private UUID studentId;
        private String severityLevel;
        private int highSeverityViolations;
        private boolean autoClosed;
        private String autoFailReason;
        private long proctoringEventCount;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BlockchainAnalysis {
        private long totalRecords;
        private long confirmedRecords;
        private long pendingRecords;
        private long failedRecords;
        /** Tỉ lệ xác thực thành công (0-100). */
        private double verificationRate;
        private List<BlockchainRecord> records;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BlockchainRecord {
        private UUID submissionId;
        private UUID studentId;
        private String status;
        private String txHash;
        private Long blockNumber;
        private String resultHash;
        private LocalDateTime recordedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StudentResult {
        private UUID submissionId;
        private UUID studentId;
        private String studentName;
        private int score;
        private double percentage;
        private boolean passed;
        private int correctAnswers;
        private int wrongAnswers;
        private int totalQuestions;
        private Integer timeSpentSeconds;
        private boolean finalSubmission;
        private LocalDateTime submittedAt;
    }
}
