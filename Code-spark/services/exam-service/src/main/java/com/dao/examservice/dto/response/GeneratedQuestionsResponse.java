package com.dao.examservice.dto.response;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public class GeneratedQuestionsResponse {
    public List<UUID> questionIds;

    /**
     * Các ô ma trận không đủ câu trong ngân hàng — mỗi phần tử mô tả
     * mức độ nhận thức, khoảng độ khó, số câu yêu cầu và số câu thực tế lấy được.
     */
    public List<Map<String, Object>> shortages;
}
