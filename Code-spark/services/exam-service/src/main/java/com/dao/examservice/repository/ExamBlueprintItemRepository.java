package com.dao.examservice.repository;

import com.dao.examservice.entity.ExamBlueprintItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ExamBlueprintItemRepository extends JpaRepository<ExamBlueprintItem, UUID> {

    List<ExamBlueprintItem> findByBlueprintIdOrderByDisplayOrder(UUID blueprintId);
}
