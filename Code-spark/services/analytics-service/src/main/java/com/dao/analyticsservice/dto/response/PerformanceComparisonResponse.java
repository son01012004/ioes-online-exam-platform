package com.dao.analyticsservice.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

/**
 * So sánh kết quả của một thí sinh với mức trung bình của hệ thống.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PerformanceComparisonResponse {

    private UUID userId;

    private String userName;

    private double userAverageScore;

    private double systemAverageScore;

    /** Chênh lệch điểm so với trung bình hệ thống (có dấu). */
    private double scoreDifference;

    /** Phần trăm vượt/trượt mức trung bình hệ thống. */
    private double percentileRank;

    private String performanceTier;

    private long totalAttempts;

    private long totalStudents;

    private List<ExamComparison> perExam;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExamComparison {
        private UUID examId;
        private String examTitle;
        private double userAverageScore;
        private double systemAverageScore;
        private double scoreDifference;
        private long userAttempts;
        private long totalAttempts;
    }
}
