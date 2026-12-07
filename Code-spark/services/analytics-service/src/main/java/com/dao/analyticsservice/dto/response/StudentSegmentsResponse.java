package com.dao.analyticsservice.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

/**
 * Phân nhóm thí sinh theo hành vi học tập.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StudentSegmentsResponse {

    private int totalStudents;

    private List<Segment> segments;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Segment {
        private String key;
        private String name;
        private String description;
        private long studentCount;
        /** Tỉ lệ phần trăm so với tổng số thí sinh. */
        private double percentage;
        private double averageScore;
        private double averageAttempts;
        private List<UUID> studentIds;
    }
}
