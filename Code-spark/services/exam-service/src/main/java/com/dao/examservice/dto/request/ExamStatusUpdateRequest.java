package com.dao.examservice.dto.request;

import jakarta.validation.constraints.NotBlank;

public class ExamStatusUpdateRequest {
    @NotBlank(message = "status is required")
    public String status; // "DRAFT", "SCHEDULED", "ACTIVE", "COMPLETED", "CANCELLED"
}

