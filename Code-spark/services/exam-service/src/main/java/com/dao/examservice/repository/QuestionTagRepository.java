package com.dao.examservice.repository;

import com.dao.examservice.entity.QuestionTag;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Repository
public interface QuestionTagRepository extends JpaRepository<QuestionTag, UUID> {

    @Query("SELECT qt FROM QuestionTag qt WHERE qt.question.id = :questionId")
    List<QuestionTag> findByQuestionId(@Param("questionId") UUID questionId);

    @Query("SELECT DISTINCT qt.tag FROM QuestionTag qt WHERE qt.question.organizationId = :orgId ORDER BY qt.tag")
    List<String> findAllUniqueTagsByOrganizationId(@Param("orgId") UUID orgId);

    /**
     * Tìm id các câu hỏi đang mang tag cho trước.
     */
    @Query("SELECT DISTINCT qt.question.id FROM QuestionTag qt WHERE qt.tag = :tag")
    Set<UUID> findQuestionIdsByTag(@Param("tag") String tag);

    /**
     * Xoá toàn bộ tag của một tập câu hỏi — phải gọi trước khi xoá Question
     * để không vi phạm khoá ngoại question_tags.question_id.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM QuestionTag qt WHERE qt.question.id IN :questionIds")
    void deleteAllByQuestionIdIn(@Param("questionIds") Collection<UUID> questionIds);

    /**
     * Xoá toàn bộ tag của một câu hỏi. Dùng derived delete để persistence context
     * được đồng bộ — entity câu hỏi vẫn đang được dùng để tạo lại tag ngay sau đó.
     */
    void deleteByQuestionId(UUID questionId);
}
