package com.dao.examservice.dto.response;

import com.dao.examservice.entity.Question;
import java.time.Instant;
import java.util.UUID;

public class QuestionResponse {
    public UUID id;
    public Question.QuestionType type;
    public String content;
    public Integer difficulty;
    /** Mức độ nhận thức theo thang đo Bloom. */
    public String cognitiveLevel;
    public String cognitiveLevelLabelVi;
    public String explanation;
    public Integer score;
    public String text;
    public Instant createdAt;
    public Instant updatedAt;
}
