package com.dao.examservice.repository;

import com.dao.examservice.entity.ExamBlueprint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExamBlueprintRepository extends JpaRepository<ExamBlueprint, UUID> {

    @Query("SELECT b FROM ExamBlueprint b LEFT JOIN FETCH b.items WHERE b.exam.id = :examId AND b.isActive = true")
    Optional<ExamBlueprint> findActiveByExamId(@Param("examId") UUID examId);

    List<ExamBlueprint> findByExamId(UUID examId);
}
