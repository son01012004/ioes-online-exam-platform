package com.dao.analyticsservice.service;

import com.dao.analyticsservice.dto.response.AnswerOverlapResponse;
import com.dao.analyticsservice.dto.response.BenchmarkResponse;
import com.dao.analyticsservice.dto.response.ExamReportResponse;
import com.dao.analyticsservice.dto.response.LearningGoalsResponse;
import com.dao.analyticsservice.dto.response.PerformanceComparisonResponse;
import com.dao.analyticsservice.dto.response.StudentSegmentsResponse;
import com.dao.analyticsservice.entity.Answer;
import com.dao.analyticsservice.entity.Exam;
import com.dao.analyticsservice.entity.ExamBlockchainRecord;
import com.dao.analyticsservice.entity.ExamSession;
import com.dao.analyticsservice.entity.QuizSubmission;
import com.dao.analyticsservice.repository.AnswerRepository;
import com.dao.analyticsservice.repository.ExamBlockchainRecordRepository;
import com.dao.analyticsservice.repository.ExamRepository;
import com.dao.analyticsservice.repository.ExamSessionRepository;
import com.dao.analyticsservice.repository.ExamQuestionRepository;
import com.dao.analyticsservice.repository.ProctoringEventRepository;
import com.dao.analyticsservice.repository.QuizSubmissionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Phân tích nâng cao dựa trên dữ liệu thi thật trong exam_db.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AdvancedAnalyticsService {

    private final QuizSubmissionRepository quizSubmissionRepository;
    private final AnswerRepository answerRepository;
    private final ExamRepository examRepository;
    private final ExamQuestionRepository examQuestionRepository;
    private final ExamSessionRepository examSessionRepository;
    private final ProctoringEventRepository proctoringEventRepository;
    private final ExamBlockchainRecordRepository blockchainRecordRepository;
    private final ExamResultSyncService examResultSyncService;

    /** Ngưỡng phân loại độ khó câu hỏi theo tỉ lệ đúng (%). */
    private static final double HARD_QUESTION_THRESHOLD = 50.0;
    private static final double MEDIUM_QUESTION_THRESHOLD = 80.0;

    // ==================== SO SÁNH HIỆU SUẤT ====================

    public PerformanceComparisonResponse getPerformanceComparison(UUID userId) {
        List<QuizSubmission> userSubmissions = quizSubmissionRepository.findByStudentId(userId);
        List<QuizSubmission> finalUserSubmissions = userSubmissions.stream()
                .filter(sub -> Boolean.TRUE.equals(sub.getIsFinal()))
                .toList();

        double userAverage = finalUserSubmissions.stream()
                .mapToInt(sub -> sub.getScore() != null ? sub.getScore() : 0)
                .average()
                .orElse(0.0);

        double systemAverage = Optional.ofNullable(quizSubmissionRepository.findOverallAverageScore())
                .orElse(0.0);

        // Xếp hạng phần trăm: đếm số thí sinh có điểm thấp hơn thí sinh này.
        double percentileRank = calculatePercentileRank(userAverage);

        List<PerformanceComparisonResponse.ExamComparison> perExam =
                buildPerExamComparison(finalUserSubmissions);

        return PerformanceComparisonResponse.builder()
                .userId(userId)
                .userName(resolveUserName(userId))
                .userAverageScore(round(userAverage))
                .systemAverageScore(round(systemAverage))
                .scoreDifference(round(userAverage - systemAverage))
                .percentileRank(round(percentileRank))
                .performanceTier(resolvePerformanceTier(userAverage, systemAverage))
                .totalAttempts(finalUserSubmissions.size())
                .totalStudents(countDistinctStudents())
                .perExam(perExam)
                .build();
    }

    private List<PerformanceComparisonResponse.ExamComparison> buildPerExamComparison(
            List<QuizSubmission> userSubmissions) {
        Map<UUID, Object[]> systemBreakdown = quizSubmissionRepository.getExamLeaderboard().stream()
                .collect(Collectors.toMap(row -> (UUID) row[0], row -> row, (a, b) -> a));

        Map<UUID, List<QuizSubmission>> userByExam = userSubmissions.stream()
                .collect(Collectors.groupingBy(QuizSubmission::getQuizId));

        Map<UUID, String> examTitles = loadExamTitles(userByExam.keySet());

        List<PerformanceComparisonResponse.ExamComparison> comparisons = new ArrayList<>();
        for (Map.Entry<UUID, List<QuizSubmission>> entry : userByExam.entrySet()) {
            UUID examId = entry.getKey();
            List<QuizSubmission> subs = entry.getValue();

            double userAvg = subs.stream()
                    .mapToInt(sub -> sub.getScore() != null ? sub.getScore() : 0)
                    .average()
                    .orElse(0.0);

            Object[] systemRow = systemBreakdown.get(examId);
            double systemAvg = systemRow != null
                    ? ((Number) systemRow[1]).doubleValue()
                    : 0.0;

            long totalAttempts = systemRow != null
                    ? ((Number) systemRow[2]).longValue()
                    : 0L;

            comparisons.add(PerformanceComparisonResponse.ExamComparison.builder()
                    .examId(examId)
                    .examTitle(examTitles.getOrDefault(examId, "Exam " + examId))
                    .userAverageScore(round(userAvg))
                    .systemAverageScore(round(systemAvg))
                    .scoreDifference(round(userAvg - systemAvg))
                    .userAttempts((long) subs.size())
                    .totalAttempts(totalAttempts)
                    .build());
        }

        comparisons.sort(Comparator.comparingDouble(
                PerformanceComparisonResponse.ExamComparison::getUserAverageScore).reversed());
        return comparisons;
    }

    private double calculatePercentileRank(double userAverage) {
        List<Object[]> allUserStats = quizSubmissionRepository.getExamLeaderboard();
        if (allUserStats.isEmpty()) {
            return 0.0;
        }

        // Tính điểm trung bình theo từng thí sinh rồi so sánh.
        Map<UUID, List<Double>> perStudent = new HashMap<>();
        for (QuizSubmission submission : quizSubmissionRepository.findAll()) {
            if (!Boolean.TRUE.equals(submission.getIsFinal())) {
                continue;
            }
            perStudent.computeIfAbsent(submission.getStudentId(), key -> new ArrayList<>())
                    .add(submission.getScore() != null ? submission.getScore().doubleValue() : 0.0);
        }

        if (perStudent.isEmpty()) {
            return 0.0;
        }

        long below = perStudent.values().stream()
                .map(scores -> scores.stream().mapToDouble(Double::doubleValue).average().orElse(0.0))
                .filter(avg -> avg < userAverage)
                .count();

        return (double) below / perStudent.size() * 100.0;
    }

    private String resolvePerformanceTier(double userAverage, double systemAverage) {
        double ratio = systemAverage > 0 ? userAverage / systemAverage : 0.0;
        if (ratio >= 1.2) return "EXCELLENT";
        if (ratio >= 1.0) return "ABOVE_AVERAGE";
        if (ratio >= 0.8) return "AVERAGE";
        if (ratio > 0) return "BELOW_AVERAGE";
        return "NO_DATA";
    }

    // ==================== PHÂNH NHÓM THÍ SINH ====================

    public StudentSegmentsResponse getStudentSegments() {
        Map<UUID, List<QuizSubmission>> byStudent = quizSubmissionRepository.findAll().stream()
                .filter(sub -> Boolean.TRUE.equals(sub.getIsFinal()))
                .collect(Collectors.groupingBy(QuizSubmission::getStudentId));

        int totalStudents = byStudent.size();

        List<QuizSubmission> allFinal = byStudent.values().stream().flatMap(List::stream).toList();
        double systemAverage = allFinal.stream()
                .mapToInt(sub -> sub.getScore() != null ? sub.getScore() : 0)
                .average()
                .orElse(0.0);

        List<StudentSegmentsResponse.Segment> segments = new ArrayList<>();

        // Các nhóm theo điểm: mỗi thí sinh chỉ thuộc duy nhất một nhóm.
        segments.add(buildScoreSegment("high_performer", "Thành tích cao",
                "Điểm trung bình cao hơn 20% so với mức trung bình hệ thống",
                byStudent, systemAverage * 1.2, Double.POSITIVE_INFINITY, totalStudents));

        segments.add(buildScoreSegment("above_average", "Trên trung bình",
                "Điểm trung bình từ mức trung bình hệ thống trở lên",
                byStudent, systemAverage, systemAverage * 1.2, totalStudents));

        segments.add(buildScoreSegment("average", "Trung bình",
                "Điểm trung bình thấp hơn mức trung bình hệ thống nhưng trên 60%",
                byStudent, systemAverage * 0.8, systemAverage, totalStudents));

        segments.add(buildScoreSegment("needs_support", "Cần hỗ trợ",
                "Điểm trung bình dưới 80% mức trung bình hệ thống",
                byStudent, Double.NEGATIVE_INFINITY, systemAverage * 0.8, totalStudents));

        segments.add(buildPersistentSegment("consistent_performer", "Thi đều đặn",
                "Có từ 2 lượt thi trở lên và điểm không biến động lớn",
                byStudent, totalStudents));

        segments.add(buildPersistentSegment("improving", "Đang tiến bộ",
                "Điểm lượt thi cuối cao hơn điểm trung bình các lượt trước",
                byStudent, totalStudents));

        segments.add(buildPersistentSegment("declining", "Đang suy giảm",
                "Điểm lượt thi cuối thấp hơn điểm trung bình các lượt trước",
                byStudent, totalStudents));

        return StudentSegmentsResponse.builder()
                .totalStudents(totalStudents)
                .segments(segments)
                .build();
    }

    /**
     * Nhóm theo điểm dùng khoảng nửa mở (lower, upper]: mỗi thí sinh rơi vào đúng một nhóm.
     */
    private StudentSegmentsResponse.Segment buildScoreSegment(
            String key, String name, String description,
            Map<UUID, List<QuizSubmission>> byStudent,
            double lowerBound, double upperBound, int totalStudents) {

        List<UUID> matched = new ArrayList<>();
        double scoreSum = 0.0;

        for (Map.Entry<UUID, List<QuizSubmission>> entry : byStudent.entrySet()) {
            double avg = entry.getValue().stream()
                    .mapToInt(sub -> sub.getScore() != null ? sub.getScore() : 0)
                    .average().orElse(0.0);

            if (avg > lowerBound && avg <= upperBound) {
                matched.add(entry.getKey());
                scoreSum += avg;
            }
        }

        double averageScore = matched.isEmpty() ? 0.0 : scoreSum / matched.size();

        return StudentSegmentsResponse.Segment.builder()
                .key(key)
                .name(name)
                .description(description)
                .studentCount(matched.size())
                .percentage(totalStudents > 0 ? round((double) matched.size() / totalStudents * 100.0) : 0.0)
                .averageScore(round(averageScore))
                .averageAttempts(round(matched.isEmpty() ? 0.0
                        : matched.stream().mapToDouble(id -> byStudent.get(id).size()).average().orElse(0.0)))
                .studentIds(matched)
                .build();
    }

    private StudentSegmentsResponse.Segment buildPersistentSegment(
            String key, String name, String description,
            Map<UUID, List<QuizSubmission>> byStudent, int totalStudents) {

        List<UUID> matched = new ArrayList<>();
        double attemptSum = 0.0;

        for (Map.Entry<UUID, List<QuizSubmission>> entry : byStudent.entrySet()) {
            List<QuizSubmission> submissions = entry.getValue();
            if (submissions.size() < 2) {
                continue;
            }

            List<QuizSubmission> chronological = submissions.stream()
                    .sorted(Comparator.comparing(
                            QuizSubmission::getSubmittedAt,
                            Comparator.nullsLast(Comparator.naturalOrder())))
                    .toList();

            double lastScore = scoreOf(chronological.get(chronological.size() - 1));
            double previousAverage = chronological.subList(0, chronological.size() - 1).stream()
                    .mapToDouble(this::scoreOf)
                    .average().orElse(0.0);

            boolean matched2 = switch (key) {
                case "consistent_performer" ->
                        Math.abs(lastScore - previousAverage) <= 10.0;
                case "improving" -> lastScore > previousAverage;
                case "declining" -> lastScore < previousAverage;
                default -> false;
            };

            if (matched2) {
                matched.add(entry.getKey());
                attemptSum += submissions.size();
            }
        }

        return StudentSegmentsResponse.Segment.builder()
                .key(key)
                .name(name)
                .description(description)
                .studentCount(matched.size())
                .percentage(totalStudents > 0 ? round((double) matched.size() / totalStudents * 100.0) : 0.0)
                .averageScore(0.0)
                .averageAttempts(round(matched.isEmpty() ? 0.0 : attemptSum / matched.size()))
                .studentIds(matched)
                .build();
    }

    // ==================== MỤC TIÊU HỌC TẬP ====================

    public LearningGoalsResponse getLearningGoals(UUID userId) {
        List<QuizSubmission> submissions = quizSubmissionRepository.findByStudentId(userId).stream()
                .filter(sub -> Boolean.TRUE.equals(sub.getIsFinal()))
                .toList();

        double averageScore = submissions.stream()
                .mapToInt(sub -> sub.getScore() != null ? sub.getScore() : 0)
                .average().orElse(0.0);

        Integer bestScore = quizSubmissionRepository.findBestScore(userId);
        long attemptCount = quizSubmissionRepository.countFinalSubmissions(userId);
        long violationCount = examSessionRepository.sumHighSeverityViolations(userId);

        // Điểm danh sạch tích luỹ — bài thi không có phiên thi vi phạm nghiêm trọng.
        Set<UUID> examsWithViolations = examSessionRepository.findByUserId(userId).stream()
                .filter(session -> session.getHighSeverityViolationCount() != null
                        && session.getHighSeverityViolationCount() > 0)
                .map(ExamSession::getExamId)
                .collect(Collectors.toSet());

        double cleanScore = submissions.stream()
                .filter(sub -> !examsWithViolations.contains(sub.getQuizId()))
                .mapToDouble(this::scoreOf)
                .sum();

        List<LearningGoalsResponse.Goal> goals = new ArrayList<>();

        goals.add(buildGoal("target_score", "Đạt điểm mục tiêu",
                "Điểm trung bình đạt tối thiểu 70 điểm",
                "average_score", averageScore, 70.0, "ALL_TIME"));

        goals.add(buildGoal("exam_mastery", "Làm chủ đề thi",
                "Đạt điểm tối đa trong một bài thi",
                "best_score", bestScore != null ? bestScore : 0.0, 90.0, "ALL_TIME"));

        goals.add(buildGoal("practice_goals", "Tích lũy lượt thi",
                "Hoàn thành tối thiểu 5 lượt thi",
                "attempts", attemptCount, 5.0, "ALL_TIME"));

        goals.add(buildGoal("integrity_score", "Điểm liêm chính",
                "Không vi phạm nghiêm trọng trong kỳ thi",
                "violations", violationCount, 0.0, "ALL_TIME", true));

        goals.add(buildGoal("clean_score", "Điểm không vi phạm",
                "Tích luỹ 100 điểm từ các bài thi không vi phạm",
                "clean_score", cleanScore, 100.0, "ALL_TIME"));

        int achieved = (int) goals.stream().filter(g -> "ACHIEVED".equals(g.getStatus())).count();
        int inProgress = (int) goals.stream().filter(g -> "IN_PROGRESS".equals(g.getStatus())).count();
        double overallProgress = goals.stream()
                .mapToDouble(LearningGoalsResponse.Goal::getProgressPercentage)
                .average().orElse(0.0);

        return LearningGoalsResponse.builder()
                .userId(userId)
                .goals(goals)
                .summary(LearningGoalsResponse.GoalSummary.builder()
                        .totalGoals(goals.size())
                        .achievedGoals(achieved)
                        .inProgressGoals(inProgress)
                        .overallProgress(round(overallProgress))
                        .generatedAt(LocalDate.now())
                        .build())
                .build();
    }

    private LearningGoalsResponse.Goal buildGoal(
            String key, String title, String description, String metric,
            double currentValue, double targetValue, String period) {
        return buildGoal(key, title, description, metric, currentValue, targetValue, period, false);
    }

    private LearningGoalsResponse.Goal buildGoal(
            String key, String title, String description, String metric,
            double currentValue, double targetValue, String period, boolean lowerIsBetter) {

        double progress;
        double remaining;

        if (lowerIsBetter) {
            progress = targetValue == 0
                    ? (currentValue == 0 ? 100.0 : 0.0)
                    : Math.max(0.0, (1 - currentValue / Math.max(targetValue, 1)) * 100.0);
            remaining = Math.max(0.0, currentValue - targetValue);
        } else {
            progress = targetValue == 0
                    ? (currentValue >= 0 ? 100.0 : 0.0)
                    : Math.min(100.0, currentValue / targetValue * 100.0);
            remaining = Math.max(0.0, targetValue - currentValue);
        }

        String status = progress >= 100.0 ? "ACHIEVED" : (progress > 0 ? "IN_PROGRESS" : "NOT_STARTED");

        return LearningGoalsResponse.Goal.builder()
                .key(key)
                .title(title)
                .description(description)
                .metric(metric)
                .currentValue(round(currentValue))
                .targetValue(round(targetValue))
                .progressPercentage(round(Math.min(100.0, Math.max(0.0, progress))))
                .status(status)
                .period(period)
                .remaining(round(remaining))
                .build();
    }

    // ==================== BENCHMARK ĐỀ THI ====================

    public BenchmarkResponse getBenchmark(UUID examId, int limit) {
        Exam exam = examRepository.findById(examId).orElse(null);

        List<QuizSubmission> submissions = quizSubmissionRepository.findByQuizId(examId).stream()
                .filter(sub -> Boolean.TRUE.equals(sub.getIsFinal()))
                .toList();

        List<Integer> scores = submissions.stream()
                .map(sub -> sub.getScore() != null ? sub.getScore() : 0)
                .sorted()
                .toList();

        int passScore = exam != null && exam.getPassScore() != null ? exam.getPassScore() : 50;

        long passedCount = scores.stream().filter(score -> score >= passScore).count();

        double average = scores.stream().mapToInt(Integer::intValue).average().orElse(0.0);
        double median = median(scores);
        double stdDev = standardDeviation(scores, average);
        double avgDuration = submissions.stream()
                .filter(sub -> sub.getTimeSpentSeconds() != null)
                .mapToInt(QuizSubmission::getTimeSpentSeconds)
                .average().orElse(0.0) / 60.0;

        BenchmarkResponse.BenchmarkStats stats = BenchmarkResponse.BenchmarkStats.builder()
                .totalAttempts(submissions.size())
                .totalStudents(countDistinctStudents(submissions))
                .averageScore(round(average))
                .medianScore(round(median))
                .highestScore(scores.isEmpty() ? 0 : scores.get(scores.size() - 1))
                .lowestScore(scores.isEmpty() ? 0 : scores.get(0))
                .passRate(submissions.isEmpty() ? 0 : round((double) passedCount / submissions.size() * 100.0))
                .standardDeviation(round(stdDev))
                .averageDurationMinutes(round(avgDuration))
                .build();

        List<BenchmarkResponse.BenchmarkEntry> leaderboard = buildLeaderboard(submissions, passScore, limit);
        List<BenchmarkResponse.QuestionBenchmark> questionAnalysis = buildQuestionBenchmark(examId);

        return BenchmarkResponse.builder()
                .examId(examId)
                .examTitle(exam != null ? exam.getTitle() : "Exam " + examId)
                .passScore(passScore)
                .stats(stats)
                .leaderboard(leaderboard)
                .questionAnalysis(questionAnalysis)
                .build();
    }

    private List<BenchmarkResponse.BenchmarkEntry> buildLeaderboard(
            List<QuizSubmission> submissions, int passScore, int limit) {

        Map<UUID, List<QuizSubmission>> byStudent = submissions.stream()
                .collect(Collectors.groupingBy(QuizSubmission::getStudentId));

        List<BenchmarkResponse.BenchmarkEntry> entries = byStudent.entrySet().stream()
                .map(entry -> {
                    double best = entry.getValue().stream()
                            .mapToInt(sub -> sub.getScore() != null ? sub.getScore() : 0)
                            .max().orElse(0);

                    return BenchmarkResponse.BenchmarkEntry.builder()
                            .userId(entry.getKey())
                            .userName(resolveUserName(entry.getKey()))
                            .score(best)
                            .percentage(round(best))
                            .passed(best >= passScore)
                            .attempts(entry.getValue().size())
                            .build();
                })
                .sorted(Comparator.comparingDouble(BenchmarkResponse.BenchmarkEntry::getScore).reversed())
                .limit(limit)
                .collect(Collectors.toList());

        for (int i = 0; i < entries.size(); i++) {
            entries.get(i).setRank(i + 1);
        }
        return entries;
    }

    private List<BenchmarkResponse.QuestionBenchmark> buildQuestionBenchmark(UUID examId) {
        return answerRepository.getExamQuestionDifficulty(examId).stream()
                .map(row -> {
                    long answerCount = ((Number) row[5]).longValue();
                    long correctCount = row[6] != null ? ((Number) row[6]).longValue() : 0L;
                    double correctRate = answerCount > 0 ? (double) correctCount / answerCount * 100.0 : 0.0;

                    return BenchmarkResponse.QuestionBenchmark.builder()
                            .questionId((UUID) row[0])
                            .questionText(row[1] != null ? truncate((String) row[1], 120) : null)
                            .questionType((String) row[2])
                            .difficulty(row[3] != null ? ((Number) row[3]).intValue() : null)
                            .cognitiveLevel((String) row[4])
                            .answerCount(answerCount)
                            .correctCount(correctCount)
                            .correctRate(round(correctRate))
                            .difficultyClassification(classifyQuestionDifficulty(correctRate))
                            .build();
                })
                .sorted(Comparator.comparingDouble(BenchmarkResponse.QuestionBenchmark::getCorrectRate))
                .toList();
    }

    // ==================== PHÁT HIỆN TRÙNG ĐÁP ÁN (READ-ONLY) ====================

    public AnswerOverlapResponse getAnswerOverlap(UUID examId, int minShared, int limit) {
        List<QuizSubmission> submissions = quizSubmissionRepository.findByQuizId(examId).stream()
                .filter(sub -> Boolean.TRUE.equals(sub.getIsFinal()))
                .toList();
        if (submissions.size() < 2) {
            return AnswerOverlapResponse.builder().examId(examId).totalSubmissions(submissions.size())
                    .pairs(List.of()).build();
        }

        Map<UUID, Map<UUID, Answer>> bySubmission = new LinkedHashMap<>();
        List<UUID> ids = submissions.stream().map(QuizSubmission::getId).toList();
        for (Answer answer : answerRepository.findBySubmissionIdIn(ids)) {
            bySubmission.computeIfAbsent(answer.getSubmissionId(), k -> new LinkedHashMap<>())
                    .putIfAbsent(answer.getQuestionId(), answer);
        }
        Map<UUID, QuizSubmission> submissionById = submissions.stream()
                .collect(Collectors.toMap(QuizSubmission::getId, s -> s));

        List<AnswerOverlapResponse.OverlapPair> pairs = new ArrayList<>();
        for (int i = 0; i < ids.size(); i++) {
            for (int j = i + 1; j < ids.size(); j++) {
                UUID idA = ids.get(i), idB = ids.get(j);
                Map<UUID, Answer> answersA = bySubmission.getOrDefault(idA, Map.of());
                Map<UUID, Answer> answersB = bySubmission.getOrDefault(idB, Map.of());
                long shared = 0, matching = 0, wrongMatching = 0;
                for (Map.Entry<UUID, Answer> entry : answersA.entrySet()) {
                    Answer other = answersB.get(entry.getKey());
                    if (other == null || entry.getValue().getSelectedAnswer() == null) continue;
                    shared++;
                    if (entry.getValue().getSelectedAnswer().equals(other.getSelectedAnswer())) {
                        matching++;
                        if (!Boolean.TRUE.equals(entry.getValue().getIsCorrect())
                                && !Boolean.TRUE.equals(other.getIsCorrect())) {
                            wrongMatching++;
                        }
                    }
                }
                if (shared < minShared || matching == 0) continue;
                QuizSubmission a = submissionById.get(idA), b = submissionById.get(idB);
                double overlap = round((double) matching / shared * 100.0);
                double suspicion = round((double) wrongMatching / shared * 100.0);
                pairs.add(AnswerOverlapResponse.OverlapPair.builder()
                        .submissionIdA(idA).submissionIdB(idB)
                        .studentIdA(a.getStudentId()).studentIdB(b.getStudentId())
                        .sharedQuestions(shared).matchingAnswers(matching)
                        .wrongMatchingAnswers(wrongMatching)
                        .overlapRate(overlap).suspicionScore(suspicion)
                        .submittedAtA(a.getSubmittedAt()).submittedAtB(b.getSubmittedAt())
                        .build());
            }
        }
        pairs.sort(Comparator.comparingDouble(AnswerOverlapResponse.OverlapPair::getSuspicionScore).reversed()
                .thenComparingDouble(AnswerOverlapResponse.OverlapPair::getOverlapRate).reversed());
        return AnswerOverlapResponse.builder()
                .examId(examId)
                .totalSubmissions(submissions.size())
                .pairs(pairs.stream().limit(limit).toList())
                .build();
    }

    // ==================== BÁO CÁO TỔNG HỢP ====================

    public ExamReportResponse getExamReport(UUID examId) {
        // Nạp bài nộp mới vào exam_results để số liệu báo cáo luôn cập nhật sau khi demo nộp bài.
        examResultSyncService.syncIfStale();

        Exam exam = examRepository.findById(examId).orElse(null);

        List<QuizSubmission> submissions = quizSubmissionRepository.findByQuizId(examId).stream()
                .filter(sub -> Boolean.TRUE.equals(sub.getIsFinal()))
                .toList();

        List<Integer> scores = submissions.stream()
                .map(sub -> sub.getScore() != null ? sub.getScore() : 0)
                .sorted()
                .toList();

        int passScore = exam != null && exam.getPassScore() != null ? exam.getPassScore() : 50;

        // Đếm theo THÍ SINH UNIQUE (mỗi người tính 1 lần, dùng điểm cao nhất của họ)
        // để passedStudents luôn <= totalStudents. totalAttempts mới đếm theo lượt thi.
        Map<UUID, Integer> bestScoreByStudent = new LinkedHashMap<>();
        for (QuizSubmission sub : submissions) {
            int score = sub.getScore() != null ? sub.getScore() : 0;
            bestScoreByStudent.merge(sub.getStudentId(), score, Math::max);
        }
        int totalStudents = bestScoreByStudent.size();
        int passedCount = (int) bestScoreByStudent.values().stream().filter(score -> score >= passScore).count();
        int failedCount = totalStudents - passedCount;

        ExamReportResponse.Summary summary = ExamReportResponse.Summary.builder()
                .totalAttempts(submissions.size())
                .totalStudents(totalStudents)
                .passedStudents(passedCount)
                .failedStudents(failedCount)
                .passRate(totalStudents > 0 ? round((double) passedCount / totalStudents * 100.0) : 0)
                .averageScore(round(scores.stream().mapToInt(Integer::intValue).average().orElse(0.0)))
                .medianScore(round(median(scores)))
                .highestScore(scores.isEmpty() ? 0 : scores.get(scores.size() - 1))
                .lowestScore(scores.isEmpty() ? 0 : scores.get(0))
                .averageDurationMinutes(round(submissions.stream()
                        .filter(sub -> sub.getTimeSpentSeconds() != null)
                        .mapToInt(QuizSubmission::getTimeSpentSeconds)
                        .average().orElse(0.0) / 60.0))
                .averageCorrectAnswers(round(submissions.stream()
                        .filter(sub -> sub.getCorrectAnswers() != null)
                        .mapToInt(QuizSubmission::getCorrectAnswers)
                        .average().orElse(0.0)))
                .averageWrongAnswers(round(submissions.stream()
                        .filter(sub -> sub.getWrongAnswers() != null)
                        .mapToInt(QuizSubmission::getWrongAnswers)
                        .average().orElse(0.0)))
                .build();

        ExamReportResponse.QuestionAnalysis questionAnalysis = buildQuestionAnalysis(examId);
        ExamReportResponse.IntegrityAnalysis integrity = buildIntegrityAnalysis(examId);
        ExamReportResponse.BlockchainAnalysis blockchain = buildBlockchainAnalysis(examId);
        List<ExamReportResponse.StudentResult> students = buildStudentResults(submissions, passScore);

        return ExamReportResponse.builder()
                .examId(examId)
                .examTitle(exam != null ? exam.getTitle() : "Exam " + examId)
                .examStatus(exam != null ? exam.getStatus() : null)
                .passScore(passScore)
                .generatedAt(LocalDateTime.now())
                .summary(summary)
                .questionAnalysis(questionAnalysis)
                .integrity(integrity)
                .blockchain(blockchain)
                .students(students)
                .build();
    }

    private ExamReportResponse.QuestionAnalysis buildQuestionAnalysis(UUID examId) {
        List<ExamReportResponse.LevelBreakdown> byCognitiveLevel =
                answerRepository.getCorrectnessByCognitiveLevel(examId).stream()
                        .map(row -> toBreakdown(row[0], row[1], row[2]))
                        .toList();

        List<ExamReportResponse.LevelBreakdown> byDifficulty =
                answerRepository.getCorrectnessByDifficulty(examId).stream()
                        .map(row -> toBreakdown(row[0], row[1], row[2]))
                        .sorted(Comparator.comparingDouble(ExamReportResponse.LevelBreakdown::getCorrectRate).reversed())
                        .toList();

        List<ExamReportResponse.LevelBreakdown> byQuestionType =
                answerRepository.getCorrectnessByQuestionType(examId).stream()
                        .map(row -> toBreakdown(row[0], row[1], row[2]))
                        .toList();

        List<ExamReportResponse.DifficultQuestion> hardest =
                answerRepository.getFailedQuestionsByExam(examId).stream()
                        .map(row -> {
                            long answerCount = ((Number) row[5]).longValue();
                            long correctCount = row[6] != null ? ((Number) row[6]).longValue() : 0L;
                            double correctRate = answerCount > 0 ? (double) correctCount / answerCount * 100.0 : 0.0;

                            return ExamReportResponse.DifficultQuestion.builder()
                                    .questionId((UUID) row[0])
                                    .questionText(row[1] != null ? truncate((String) row[1], 120) : null)
                                    .questionType((String) row[2])
                                    .difficulty(row[3] != null ? ((Number) row[3]).intValue() : null)
                                    .cognitiveLevel((String) row[4])
                                    .answerCount(answerCount)
                                    .correctCount(correctCount)
                                    .correctRate(round(correctRate))
                                    .build();
                        })
                        .limit(10)
                        .toList();

        long totalQuestions = examQuestionRepository.countByExamId(examId);
        long attemptedQuestions = answerRepository.getExamQuestionDifficulty(examId).size();

        return ExamReportResponse.QuestionAnalysis.builder()
                .byCognitiveLevel(byCognitiveLevel)
                .byDifficulty(byDifficulty)
                .byQuestionType(byQuestionType)
                .hardestQuestions(hardest)
                .totalQuestions((int) totalQuestions)
                .attemptedQuestions((int) attemptedQuestions)
                .build();
    }

    private ExamReportResponse.LevelBreakdown toBreakdown(Object label, Object count, Object correct) {
        long total = count != null ? ((Number) count).longValue() : 0L;
        long correctCount = correct != null ? ((Number) correct).longValue() : 0L;
        double correctRate = total > 0 ? (double) correctCount / total * 100.0 : 0.0;

        return ExamReportResponse.LevelBreakdown.builder()
                .label(label != null ? label.toString() : "UNKNOWN")
                .count(total)
                .correctCount(correctCount)
                .correctRate(round(correctRate))
                .build();
    }

    private ExamReportResponse.IntegrityAnalysis buildIntegrityAnalysis(UUID examId) {
        List<ExamSession> sessions = examSessionRepository.findByExamId(examId);

        long activeCount = sessions.stream()
                .filter(s -> "ACTIVE".equals(s.getStatus())).count();
        long completedCount = sessions.stream()
                .filter(s -> "COMPLETED".equals(s.getStatus())).count();
        long terminatedCount = sessions.stream()
                .filter(s -> "TERMINATED".equals(s.getStatus())).count();
        long autoClosedCount = sessions.stream()
                .filter(ExamSession::getIsAutoClosed).count();

        List<ExamReportResponse.EventTypeCount> eventDistribution =
                proctoringEventRepository.countEventTypesByExam(examId).stream()
                        .map(row -> ExamReportResponse.EventTypeCount.builder()
                                .eventType((String) row[0])
                                .count(((Number) row[1]).longValue())
                                .build())
                        .sorted(Comparator.comparingLong(ExamReportResponse.EventTypeCount::getCount).reversed())
                        .toList();

        long totalEvents = eventDistribution.stream()
                .mapToLong(ExamReportResponse.EventTypeCount::getCount).sum();

        long violatingSessions = sessions.stream()
                .filter(s -> s.getHighSeverityViolationCount() != null && s.getHighSeverityViolationCount() > 0)
                .count();

        double violationRate = sessions.isEmpty() ? 0 : (double) violatingSessions / sessions.size() * 100.0;

        Map<UUID, Long> eventsBySession = proctoringEventRepository.findByExamId(examId).stream()
                .collect(Collectors.groupingBy(
                        com.dao.analyticsservice.entity.ProctoringEvent::getSessionId,
                        Collectors.counting()));

        List<ExamReportResponse.SuspiciousSubmission> suspicious = sessions.stream()
                .filter(s -> s.getHighSeverityViolationCount() != null && s.getHighSeverityViolationCount() > 0)
                .map(s -> ExamReportResponse.SuspiciousSubmission.builder()
                        .submissionId(s.getSubmissionId())
                        .studentId(s.getUserId())
                        .severityLevel(s.getMaxSeverityLevel())
                        .highSeverityViolations(s.getHighSeverityViolationCount())
                        .autoClosed(Boolean.TRUE.equals(s.getIsAutoClosed()))
                        .autoFailReason(s.getAutoFailReason())
                        .proctoringEventCount(eventsBySession.getOrDefault(s.getId(), 0L))
                        .build())
                .sorted(Comparator.comparingInt(
                        ExamReportResponse.SuspiciousSubmission::getHighSeverityViolations).reversed())
                .toList();

        return ExamReportResponse.IntegrityAnalysis.builder()
                .totalSessions(sessions.size())
                .activeSessions(activeCount)
                .completedSessions(completedCount)
                .terminatedSessions(terminatedCount)
                .autoClosedSessions(autoClosedCount)
                .totalProctoringEvents(totalEvents)
                .violationRate(round(violationRate))
                .eventTypeDistribution(eventDistribution)
                .suspiciousSubmissions(suspicious)
                .build();
    }

    private ExamReportResponse.BlockchainAnalysis buildBlockchainAnalysis(UUID examId) {
        List<ExamBlockchainRecord> records = blockchainRecordRepository.findByExamId(examId);

        long confirmed = records.stream()
                .filter(r -> "CONFIRMED".equals(r.getStatus())).count();
        long pending = records.stream()
                .filter(r -> "PENDING".equals(r.getStatus())).count();
        long failed = records.stream()
                .filter(r -> "FAILED".equals(r.getStatus())).count();

        List<ExamReportResponse.BlockchainRecord> mapped = records.stream()
                .map(r -> ExamReportResponse.BlockchainRecord.builder()
                        .submissionId(r.getSubmissionId())
                        .studentId(r.getStudentId())
                        .status(r.getStatus())
                        .txHash(r.getTxHash())
                        .blockNumber(r.getBlockNumber())
                        .resultHash(r.getResultHash())
                        .recordedAt(r.getRecordedAt())
                        .build())
                .toList();

        return ExamReportResponse.BlockchainAnalysis.builder()
                .totalRecords(records.size())
                .confirmedRecords(confirmed)
                .pendingRecords(pending)
                .failedRecords(failed)
                .verificationRate(records.isEmpty() ? 0 : round((double) confirmed / records.size() * 100.0))
                .records(mapped)
                .build();
    }

    private List<ExamReportResponse.StudentResult> buildStudentResults(
            List<QuizSubmission> submissions, int passScore) {

        return submissions.stream()
                .sorted(Comparator.comparing(
                        QuizSubmission::getSubmittedAt,
                        Comparator.nullsLast(Comparator.naturalOrder())).reversed())
                .map(sub -> ExamReportResponse.StudentResult.builder()
                        .submissionId(sub.getId())
                        .studentId(sub.getStudentId())
                        .studentName(resolveUserName(sub.getStudentId()))
                        .score(sub.getScore() != null ? sub.getScore() : 0)
                        .percentage(round(sub.getScore() != null ? sub.getScore() : 0))
                        .passed((sub.getScore() != null ? sub.getScore() : 0) >= passScore)
                        .correctAnswers(sub.getCorrectAnswers() != null ? sub.getCorrectAnswers() : 0)
                        .wrongAnswers(sub.getWrongAnswers() != null ? sub.getWrongAnswers() : 0)
                        .totalQuestions(sub.getTotalQuestions() != null ? sub.getTotalQuestions() : 0)
                        .timeSpentSeconds(sub.getTimeSpentSeconds())
                        .finalSubmission(Boolean.TRUE.equals(sub.getIsFinal()))
                        .submittedAt(sub.getSubmittedAt())
                        .build())
                .toList();
    }

    // ==================== TIỆN ÍCH ====================

    private Map<UUID, String> loadExamTitles(java.util.Collection<UUID> examIds) {
        if (examIds.isEmpty()) {
            return Map.of();
        }
        return examRepository.findByIdIn(List.copyOf(examIds)).stream()
                .collect(Collectors.toMap(Exam::getId, Exam::getTitle, (a, b) -> a));
    }

    private long countDistinctStudents() {
        return quizSubmissionRepository.findAll().stream()
                .filter(sub -> Boolean.TRUE.equals(sub.getIsFinal()))
                .map(QuizSubmission::getStudentId)
                .distinct()
                .count();
    }

    private long countDistinctStudents(List<QuizSubmission> submissions) {
        return submissions.stream()
                .map(QuizSubmission::getStudentId)
                .distinct()
                .count();
    }

    private double scoreOf(QuizSubmission submission) {
        return submission.getScore() != null ? submission.getScore() : 0;
    }

    private double median(List<Integer> sortedScores) {
        if (sortedScores.isEmpty()) {
            return 0.0;
        }
        int mid = sortedScores.size() / 2;
        if (sortedScores.size() % 2 == 0) {
            return (sortedScores.get(mid - 1) + sortedScores.get(mid)) / 2.0;
        }
        return sortedScores.get(mid);
    }

    private double standardDeviation(List<Integer> scores, double average) {
        if (scores.size() < 2) {
            return 0.0;
        }
        double variance = scores.stream()
                .mapToDouble(score -> Math.pow(score - average, 2))
                .sum() / scores.size();
        return Math.sqrt(variance);
    }

    private String classifyQuestionDifficulty(double correctRate) {
        if (correctRate < HARD_QUESTION_THRESHOLD) return "HARD";
        if (correctRate < MEDIUM_QUESTION_THRESHOLD) return "MEDIUM";
        return "EASY";
    }

    /**
     * Tên hiển thị của thí sinh — dùng tên nhóm tạm cho tới khi có dịch vụ danh tính.
     */
    private String resolveUserName(UUID userId) {
        return userId == null ? "Unknown" : "User " + userId.toString().substring(0, 8);
    }

    private String truncate(String text, int maxLength) {
        if (text == null) {
            return null;
        }
        return text.length() <= maxLength ? text : text.substring(0, maxLength) + "...";
    }

    private double round(double value) {
        return Math.round(value * 10.0) / 10.0;
    }
}
