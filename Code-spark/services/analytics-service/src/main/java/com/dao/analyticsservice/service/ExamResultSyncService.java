package com.dao.analyticsservice.service;

import com.dao.analyticsservice.entity.ExamResult;
import com.dao.analyticsservice.entity.QuizSubmission;
import com.dao.analyticsservice.repository.ExamResultRepository;
import com.dao.analyticsservice.repository.QuizSubmissionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Đồng bộ exam_db.quiz_submissions sang bảng exam_results để các báo cáo cũ
 * (overview, top-performers, score-trend) có dữ liệu thật.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ExamResultSyncService implements ApplicationRunner {

    private final QuizSubmissionRepository quizSubmissionRepository;
    private final ExamResultRepository examResultRepository;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        try {
            sync();
        } catch (Exception e) {
            log.error("Không đồng bộ được exam_results: {}", e.getMessage(), e);
        }
    }

    /**
     * Đồng bộ nhưng chỉ khi có bài nộp mới chưa có trong exam_results.
     * Dùng trước khi trả lời các báo cáo để số liệu luôn mới mà không cần restart service.
     */
    @Transactional
    public int syncIfStale() {
        try {
            return sync();
        } catch (Exception e) {
            log.warn("Bỏ qua đồng bộ exam_results: {}", e.getMessage());
            return 0;
        }
    }

    @Transactional
    public int sync() {
        List<QuizSubmission> submissions = quizSubmissionRepository.findAll().stream()
                .filter(sub -> Boolean.TRUE.equals(sub.getIsFinal()))
                .toList();

        Set<java.util.UUID> existingSubmissionIds = new HashSet<>();
        examResultRepository.findAll().forEach(result -> existingSubmissionIds.add(result.getSubmissionId()));

        int inserted = 0;
        for (QuizSubmission submission : submissions) {
            if (existingSubmissionIds.contains(submission.getId())) {
                continue;
            }

            examResultRepository.save(new ExamResult(
                    null,
                    submission.getQuizId(),
                    submission.getId(),
                    submission.getStudentId(),
                    submission.getScore() != null ? submission.getScore() : 0,
                    submission.getSubmittedAt() != null
                            ? submission.getSubmittedAt()
                            : LocalDateTime.now()));
            inserted++;
        }

        if (inserted > 0) {
            log.info("Đã đồng bộ {} bản ghi nộp bài sang exam_results", inserted);
        }
        return inserted;
    }
}
