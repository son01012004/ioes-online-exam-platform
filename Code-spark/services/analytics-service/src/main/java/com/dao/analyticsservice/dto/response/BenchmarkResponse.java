package com.dao.analyticsservice.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

/**
 * Xếp hạng và thống kê so sánh giữa các bài thi / thí sinh.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BenchmarkResponse {

    private UUID examId;

    private String examTitle;

    private int passScore;

    private BenchmarkStats stats;

    private List<BenchmarkEntry> leaderboard;

    private List<QuestionBenchmark> questionAnalysis;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BenchmarkStats {
        private long totalAttempts;
        private long totalStudents;
        private double averageScore;
        private double medianScore;
        private double highestScore;
        private double lowestScore;
        /** Tỉ lệ đạt điểm đạt (0-100). */
        private double passRate;
        /** Độ lệch chuẩn điểm. */
        private double standardDeviation;
        private double averageDurationMinutes;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BenchmarkEntry {
        private int rank;
        private UUID userId;
        private String userName;
        private double score;
        private double percentage;
        private boolean passed;
        private int attempts;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class QuestionBenchmark {
        private UUID questionId;
        private String questionText;
        private String questionType;
        private Integer difficulty;
        private String cognitiveLevel;
        private long answerCount;
        private long correctCount;
        /** Tỉ lệ đúng của câu hỏi (0-100). */
        private double correctRate;
        /** Phân loại độ khó suy ra từ tỉ lệ đúng. */
        private String difficultyClassification;
    }
}
