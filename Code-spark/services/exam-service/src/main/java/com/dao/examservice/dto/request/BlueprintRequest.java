package com.dao.examservice.dto.request;

import java.util.ArrayList;
import java.util.List;

/**
 * Yêu cầu tạo/cập nhật ma trận đề thi.
 */
public class BlueprintRequest {

    public String name;
    public Boolean shuffleQuestions = true;
    public Boolean shuffleOptions = true;
    public List<BlueprintItemRequest> items = new ArrayList<>();

    public static class BlueprintItemRequest {
        /** REMEMBER / UNDERSTAND / APPLY / ANALYZE */
        public String cognitiveLevel;
        public Integer difficultyMin = 1;
        public Integer difficultyMax = 10;
        public Integer questionCount = 0;
    }
}
