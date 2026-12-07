package com.dao.examservice.dto.request;

import java.util.Set;

/**
 * Yêu cầu sinh câu hỏi cho đề thi.
 *
 * <p>Hỗ trợ hai chế độ:</p>
 * <ul>
 *   <li>Chế độ phẳng: {@code count} + {@code tags} + khoảng độ khó (như cũ).</li>
 *   <li>Chế độ ma trận: {@code blueprint} mô tả phân bổ theo mức độ nhận thức Bloom
 *       × khoảng độ khó.</li>
 * </ul>
 */
public class GenerateQuestionsRequest {
    public int count;
    public Set<String> tags;
    public Integer minDifficulty;
    public Integer maxDifficulty;

    /** Ma trận đề thi dạng inline (mức độ nhận thức × độ khó → số câu). */
    public BlueprintRequest blueprint;

    /** Lưu ma trận vào DB để dùng lại và báo cáo. */
    public boolean persistBlueprint = true;
}
