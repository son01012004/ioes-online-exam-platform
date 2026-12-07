package com.dao.examservice.service;

import com.dao.examservice.dto.request.BlueprintRequest;
import com.dao.examservice.dto.request.QuestionCreationRequest;
import com.dao.examservice.dto.request.QuestionSearchRequest;
import com.dao.examservice.entity.CognitiveLevel;
import com.dao.examservice.entity.Exam;
import com.dao.examservice.entity.ExamBlueprint;
import com.dao.examservice.entity.ExamBlueprintItem;
import com.dao.examservice.entity.Question;
import com.dao.examservice.entity.QuestionTag;
import com.dao.examservice.exception.ValidationException;
import com.dao.examservice.repository.ExamBlueprintItemRepository;
import com.dao.examservice.repository.ExamBlueprintRepository;
import com.dao.examservice.repository.ExamQuestionRepository;
import com.dao.examservice.repository.ExamRepository;
import com.dao.examservice.repository.QuestionOptionRepository;
import com.dao.examservice.repository.QuestionRepository;
import com.dao.examservice.repository.QuestionTagRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class QuestionService {

    private final QuestionRepository questionRepository;
    private final QuestionTagRepository questionTagRepository;
    private final ExamQuestionRepository examQuestionRepository;
    private final QuestionOptionRepository questionOptionRepository;
    private final ExamRepository examRepository;
    private final ExamBlueprintRepository examBlueprintRepository;
    private final ExamBlueprintItemRepository examBlueprintItemRepository;
    private final ObjectMapper objectMapper;

    @Transactional
    public Question create(QuestionCreationRequest request) {
        Question q = new Question();
        q.setType(request.type);
        q.setContent(request.content);
        q.setDifficulty(request.difficulty);
        q.setCognitiveLevel(parseCognitiveLevel(request.cognitiveLevel));
        q.setExplanation(request.explanation);
        q.setScore(request.score);
        q.setText(request.text);
        q = questionRepository.save(q);
        replaceTags(q, request.tags);
        return q;
    }

    /**
     * Ghi lai danh sach tag cua cau hoi (xoa tag cu truoc do).
     */
    private void replaceTags(Question question, Set<String> tags) {
        if (tags == null) {
            return;
        }
        questionTagRepository.deleteByQuestionId(question.getId());
        // Flush trước khi insert lại để không vi phạm ràng buộc duy nhất (question_id, tag)
        questionTagRepository.flush();
        for (String tag : tags) {
            if (tag == null || tag.isBlank()) {
                continue;
            }
            QuestionTag qt = new QuestionTag();
            qt.setQuestion(question);
            qt.setTag(tag.trim());
            questionTagRepository.save(qt);
        }
    }

    @Transactional
    public Question update(UUID id, QuestionCreationRequest request) {
        Question q = questionRepository.findById(id)
                .orElseThrow(() -> new ValidationException("Không tìm thấy câu hỏi với ID: " + id));
        if (request.type != null) {
            q.setType(request.type);
        }
        if (request.content != null) {
            q.setContent(request.content);
        }
        if (request.difficulty != null) {
            q.setDifficulty(request.difficulty);
        }
        if (request.cognitiveLevel != null) {
            q.setCognitiveLevel(parseCognitiveLevel(request.cognitiveLevel));
        }
        if (request.explanation != null) {
            q.setExplanation(request.explanation);
        }
        if (request.score != null) {
            q.setScore(request.score);
        }
        if (request.text != null) {
            q.setText(request.text);
        }
        q = questionRepository.save(q);
        replaceTags(q, request.tags);
        return q;
    }

    @Transactional(readOnly = true)
    public List<Question> search(QuestionSearchRequest request) {
        List<String> tags = request.tags == null ? Collections.emptyList() : new ArrayList<>(request.tags);
        if (request.cognitiveLevel == null || request.cognitiveLevel.isBlank()) {
            return questionRepository.search(tags, tags.isEmpty(), request.minDifficulty, request.maxDifficulty);
        }
        CognitiveLevel level = parseCognitiveLevel(request.cognitiveLevel);
        return questionRepository.searchByCognitiveLevel(
                tags, tags.isEmpty(), level, request.minDifficulty, request.maxDifficulty);
    }

    /**
     * Danh sách mức độ nhận thức Bloom kèm số câu hỏi hiện có trong ngân hàng.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> getCognitiveLevelStats() {
        Map<CognitiveLevel, Long> counts = new LinkedHashMap<>();
        for (CognitiveLevel level : CognitiveLevel.values()) {
            counts.put(level, 0L);
        }
        for (Object[] row : questionRepository.countGroupByCognitiveLevel()) {
            if (row[0] instanceof CognitiveLevel level) {
                counts.put(level, ((Number) row[1]).longValue());
            }
        }

        List<Map<String, Object>> levels = new ArrayList<>();
        for (CognitiveLevel level : CognitiveLevel.values()) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("code", level.name());
            entry.put("labelVi", level.getLabelVi());
            entry.put("order", level.getOrder());
            entry.put("questionCount", counts.getOrDefault(level, 0L));
            levels.add(entry);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("levels", levels);
        result.put("totalQuestions", counts.values().stream().mapToLong(Long::longValue).sum());
        return result;
    }

    /**
     * Generate random unique question IDs based on filter criteria.
     * Đảm bảo không trả về câu hỏi trùng lặp: so sánh theo trường JSON "content".
     *
     * @param request Filter criteria (tags, difficulty, count)
     * @return List of unique random question IDs
     * @throws IllegalArgumentException if not enough unique questions available
     */
    @Transactional(readOnly = true)
    public List<UUID> generateRandomIds(com.dao.examservice.dto.request.GenerateQuestionsRequest request) {
        QuestionSearchRequest filter = new QuestionSearchRequest();
        filter.tags = request.tags;
        filter.minDifficulty = request.minDifficulty;
        filter.maxDifficulty = request.maxDifficulty;

        List<Question> pool = search(filter);

        if (pool == null || pool.isEmpty() || request.count <= 0) {
            return Collections.emptyList();
        }

        // ✅ Loại trùng dựa trên nội dung JSON "content"
        Set<String> seenContents = new HashSet<>();
        List<Question> uniqueQuestions = new ArrayList<>();

        for (Question q : pool) {
            String normalizedContent = normalizeQuestionContent(q.getContent());
            if (normalizedContent == null || seenContents.add(normalizedContent)) {
                uniqueQuestions.add(q);
            }
        }

        // ✅ Validate we have enough unique questions
        if (uniqueQuestions.size() < request.count) {
            throw new IllegalArgumentException(
                String.format(
                    "Not enough unique questions available. Requested: %d, Available: %d (after removing %d duplicates). " +
                    "Please adjust filter criteria (tags: %s, difficulty: %d-%d)",
                    request.count,
                    uniqueQuestions.size(),
                    pool.size() - uniqueQuestions.size(),
                    request.tags,
                    request.minDifficulty,
                    request.maxDifficulty
                )
            );
        }

        // ✅ Shuffle and select random questions
        Collections.shuffle(uniqueQuestions);
        List<UUID> result = uniqueQuestions.stream()
                .limit(request.count)
                .map(Question::getId)
                .collect(Collectors.toList());

        return result;
    }

    /**
     * Sinh câu hỏi theo ma trận đề: mỗi ô (mức độ nhận thức × khoảng độ khó) lấy đúng
     * số câu yêu cầu. Nếu một ô không đủ câu, hệ thống lấy tối đa số có sẵn và báo
     * thiếu trong kết quả trả về.
     *
     * @param tags    bộ lọc môn học (tags của câu hỏi)
     * @param items   danh sách ô ma trận
     * @param exclude các ID đã chọn (tránh trùng khi ghép nhiều lần)
     * @return kết quả gồm danh sách ID và các ô bị thiếu câu
     */
    @Transactional(readOnly = true)
    public BlueprintGenerationResult generateByMatrix(Set<String> tags,
                                                     List<BlueprintRequest.BlueprintItemRequest> items,
                                                     Set<UUID> exclude) {
        List<String> tagList = tags == null ? Collections.emptyList() : new ArrayList<>(tags);
        boolean tagsEmpty = tagList.isEmpty();

        Set<String> seenContents = new HashSet<>();
        List<UUID> selected = new ArrayList<>();
        List<Map<String, Object>> shortages = new ArrayList<>();

        for (BlueprintRequest.BlueprintItemRequest item : items) {
            if (item == null || item.questionCount == null || item.questionCount <= 0) {
                continue;
            }
            CognitiveLevel level = parseCognitiveLevel(item.cognitiveLevel);
            int min = item.difficultyMin == null ? 1 : item.difficultyMin;
            int max = item.difficultyMax == null ? 10 : item.difficultyMax;
            int wanted = item.questionCount;

            List<Question> pool = questionRepository.searchByCognitiveLevel(
                    tagList, tagsEmpty, level, min, max);

            List<Question> candidates = new ArrayList<>();
            for (Question q : pool) {
                if (exclude != null && exclude.contains(q.getId())) {
                    continue;
                }
                String normalized = normalizeQuestionContent(q.getContent());
                if (normalized == null || seenContents.add(normalized)) {
                    candidates.add(q);
                }
            }

            Collections.shuffle(candidates);

            int taken = Math.min(wanted, candidates.size());
            for (int i = 0; i < taken; i++) {
                selected.add(candidates.get(i).getId());
            }

            if (taken < wanted) {
                Map<String, Object> shortage = new LinkedHashMap<>();
                shortage.put("cognitiveLevel", level.name());
                shortage.put("cognitiveLevelLabelVi", level.getLabelVi());
                shortage.put("difficultyMin", min);
                shortage.put("difficultyMax", max);
                shortage.put("requested", wanted);
                shortage.put("available", taken);
                shortages.add(shortage);
            }
        }

        return new BlueprintGenerationResult(selected, shortages);
    }

    /**
     * Lưu (hoặc thay thế) ma trận đề thi đang active cho một đề thi.
     */
    @Transactional
    public ExamBlueprint saveBlueprint(UUID examId, BlueprintRequest request, UUID createdBy) {
        if (request == null || request.items == null || request.items.isEmpty()) {
            throw new ValidationException("Ma trận đề thi phải có ít nhất một ô.");
        }

        List<ExamBlueprint> existing = examBlueprintRepository.findByExamId(examId);
        for (ExamBlueprint bp : existing) {
            bp.setIsActive(false);
            examBlueprintRepository.save(bp);
        }
        // Đẩy thay đổi xuống DB trước khi thêm ma trận mới: unique index
        // uq_exam_blueprints_active_exam chỉ cho phép một ma trận active mỗi đề.
        examBlueprintRepository.flush();

        ExamBlueprint blueprint = new ExamBlueprint();
        blueprint.setExam(examRepository.findById(examId)
                .orElseThrow(() -> new ValidationException("Không tìm thấy đề thi với ID: " + examId)));
        blueprint.setName(request.name == null || request.name.isBlank()
                ? "Ma trận đề thi" : request.name);
        blueprint.setShuffleQuestions(request.shuffleQuestions == null || request.shuffleQuestions);
        blueprint.setShuffleOptions(request.shuffleOptions == null || request.shuffleOptions);
        blueprint.setIsActive(true);
        blueprint.setCreatedBy(createdBy);

        int total = 0;
        int order = 0;
        for (BlueprintRequest.BlueprintItemRequest item : request.items) {
            if (item == null || item.questionCount == null || item.questionCount <= 0) {
                continue;
            }
            CognitiveLevel level = parseCognitiveLevel(item.cognitiveLevel);
            ExamBlueprintItem entity = new ExamBlueprintItem();
            entity.setBlueprint(blueprint);
            entity.setCognitiveLevel(level);
            entity.setDifficultyMin(item.difficultyMin == null ? 1 : item.difficultyMin);
            entity.setDifficultyMax(item.difficultyMax == null ? 10 : item.difficultyMax);
            entity.setQuestionCount(item.questionCount);
            entity.setDisplayOrder(order++);
            blueprint.getItems().add(entity);
            total += item.questionCount;
        }

        if (total == 0) {
            throw new ValidationException("Ma trận đề thi phải có ít nhất một ô với số câu > 0.");
        }
        blueprint.setTotalQuestions(total);

        return examBlueprintRepository.save(blueprint);
    }

    @Transactional(readOnly = true)
    public ExamBlueprint getActiveBlueprint(UUID examId) {
        return examBlueprintRepository.findActiveByExamId(examId).orElse(null);
    }

    private static final int QUESTION_PREFIX_LENGTH = 20;
    private static final int OPTION_PREFIX_LENGTH = 15;

    private CognitiveLevel parseCognitiveLevel(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return CognitiveLevel.valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new ValidationException(
                    "Mức độ nhận thức không hợp lệ: " + value
                    + ". Giá trị hợp lệ: REMEMBER, UNDERSTAND, APPLY, ANALYZE");
        }
    }

    private String normalizeQuestionContent(String content) {
        if (content == null) {
            return null;
        }

        try {
            JsonNode node = objectMapper.readTree(content);
            String questionKey = takePrefix(node.path("question").asText(null), QUESTION_PREFIX_LENGTH);

            List<String> optionKeys = new ArrayList<>();
            JsonNode optionsNode = node.path("options");
            if (optionsNode.isArray()) {
                for (JsonNode optionNode : optionsNode) {
                    if (optionNode.isTextual()) {
                        String optionKey = takePrefix(optionNode.asText(), OPTION_PREFIX_LENGTH);
                        if (optionKey != null) {
                            optionKeys.add(optionKey);
                        }
                    }
                }
            }

            if (questionKey == null && optionKeys.isEmpty()) {
                return takePrefix(content, QUESTION_PREFIX_LENGTH * 2);
            }

            int correctAnswerIndex = node.path("correctAnswer").isInt() ? node.path("correctAnswer").asInt() : -1;

            StringBuilder keyBuilder = new StringBuilder();
            if (questionKey != null) {
                keyBuilder.append("q:").append(questionKey);
            }
            if (!optionKeys.isEmpty()) {
                if (keyBuilder.length() > 0) {
                    keyBuilder.append("|");
                }
                keyBuilder.append("o:").append(String.join("|", optionKeys));
            }
            keyBuilder.append("|a:").append(correctAnswerIndex);

            return keyBuilder.toString();
        } catch (JsonProcessingException ex) {
            return takePrefix(content, QUESTION_PREFIX_LENGTH * 2);
        }
    }

    private String takePrefix(String value, int maxLength) {
        if (value == null) {
            return null;
        }

        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            return null;
        }

        return trimmed.length() > maxLength ? trimmed.substring(0, maxLength) : trimmed;
    }

    @Transactional
    public void delete(UUID id) {
        // Xoá các liên kết tham chiếu tới câu hỏi trước, nếu không sẽ vi phạm khoá ngoại
        Set<UUID> questionIds = Set.of(id);
        examQuestionRepository.deleteAllByQuestionIdIn(questionIds);
        questionOptionRepository.deleteAllByQuestionIdIn(questionIds);
        questionTagRepository.deleteAllByQuestionIdIn(questionIds);

        questionRepository.deleteById(id);
        questionRepository.flush();
    }

    @Transactional(readOnly = true)
    public List<String> getAllSubjects() {
        return questionRepository.findAllUniqueTags();
    }

    /** Kết quả sinh câu hỏi theo ma trận kèm danh sách ô bị thiếu câu. */
    public record BlueprintGenerationResult(List<UUID> questionIds, List<Map<String, Object>> shortages) {
    }
}
