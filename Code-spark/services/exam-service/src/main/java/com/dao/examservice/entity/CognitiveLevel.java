package com.dao.examservice.entity;

/**
 * Mức độ nhận thức theo thang đo Bloom (rút gọn 4 mức).
 *
 * <ul>
 *   <li>{@code REMEMBER} — Ghi nhớ (nhận diện, gọi nhớ)</li>
 *   <li>{@code UNDERSTAND} — Thông hiểu (diễn giải, giải thích)</li>
 *   <li>{@code APPLY} — Vận dụng (áp dụng, thực hiện)</li>
 *   <li>{@code ANALYZE} — Phân tích (phân tích, đánh giá)</li>
 * </ul>
 */
public enum CognitiveLevel {
    REMEMBER(1, "Ghi nhớ"),
    UNDERSTAND(2, "Thông hiểu"),
    APPLY(3, "Vận dụng"),
    ANALYZE(4, "Phân tích");

    private final int order;
    private final String labelVi;

    CognitiveLevel(int order, String labelVi) {
        this.order = order;
        this.labelVi = labelVi;
    }

    public int getOrder() {
        return order;
    }

    public String getLabelVi() {
        return labelVi;
    }
}
