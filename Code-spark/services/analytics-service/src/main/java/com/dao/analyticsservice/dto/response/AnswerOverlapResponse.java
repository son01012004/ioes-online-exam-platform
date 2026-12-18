package com.dao.analyticsservice.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Read-only report: pairs of submissions with suspiciously similar answers.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AnswerOverlapResponse {

    private UUID examId;
    private int totalSubmissions;
    private List<OverlapPair> pairs;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OverlapPair {
        private UUID submissionIdA;
        private UUID submissionIdB;
        private UUID studentIdA;
        private UUID studentIdB;
        private long sharedQuestions;
        private long matchingAnswers;
        private long wrongMatchingAnswers;
        private double overlapRate;
        private double suspicionScore;
        private LocalDateTime submittedAtA;
        private LocalDateTime submittedAtB;
    }
}
