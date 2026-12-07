package com.dao.analyticsservice.repository;

import com.dao.analyticsservice.entity.Exam;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ExamRepository extends JpaRepository<Exam, UUID> {

    List<Exam> findByStatus(String status);

    List<Exam> findByCourseId(UUID courseId);

    List<Exam> findByIdIn(List<UUID> ids);
}
