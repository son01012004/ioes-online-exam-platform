package com.dao.analyticsservice.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Mục tiêu học tập của một thí sinh và mức độ hoàn thành.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LearningGoalsResponse {

    private UUID userId;

    private List<Goal> goals;

    private GoalSummary summary;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Goal {
        private String key;
        private String title;
        private String description;
        private String metric;
        private double currentValue;
        private double targetValue;
        /** Phần trăm hoàn thành, đã giới hạn trong [0, 100]. */
        private double progressPercentage;
        private String status;
        private String period;
        /** Giá trị cần đạt thêm để hoàn thành mục tiêu. */
        private double remaining;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class GoalSummary {
        private int totalGoals;
        private int achievedGoals;
        private int inProgressGoals;
        private double overallProgress;
        private LocalDate generatedAt;
    }
}
