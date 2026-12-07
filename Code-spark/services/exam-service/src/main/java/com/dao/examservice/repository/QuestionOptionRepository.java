package com.dao.examservice.repository;

import com.dao.examservice.entity.QuestionOption;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface QuestionOptionRepository extends JpaRepository<QuestionOption, UUID> {
    List<QuestionOption> findByQuestionId(UUID questionId);

    /**
     * Xoá các lựa chọn của một tập câu hỏi — phải gọi trước khi xoá Question
     * để không vi phạm khoá ngoại question_options.question_id.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM QuestionOption qo WHERE qo.question.id IN :questionIds")
    void deleteAllByQuestionIdIn(@Param("questionIds") Collection<UUID> questionIds);
}
