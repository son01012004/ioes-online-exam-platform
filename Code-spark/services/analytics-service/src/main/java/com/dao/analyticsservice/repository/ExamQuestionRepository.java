package com.dao.analyticsservice.repository;

import com.dao.analyticsservice.entity.ExamQuestion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ExamQuestionRepository extends JpaRepository<ExamQuestion, UUID> {

    List<ExamQuestion> findByExamId(UUID examId);

    long countByExamId(UUID examId);
}
