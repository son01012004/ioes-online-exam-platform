package com.dao.analyticsservice.controller;

import com.dao.analyticsservice.answeroverlap.AnswerOverlapRedisCache;
import com.dao.analyticsservice.dto.response.AnswerOverlapResponse;
import com.dao.analyticsservice.service.AnalyticsService;
import com.dao.common.dto.ApiResponse;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.util.ReflectionTestUtils.setField;

class AnalyticsControllerCacheTest {

    @Test
    void answerOverlapReturnsMissThenHitWithSameBody() {
        AnalyticsService service = mock(AnalyticsService.class);
        AnalyticsController controller = new AnalyticsController();
        setField(controller, "analyticsService", service);
        setField(controller, "answerOverlapCache", new AnswerOverlapRedisCache(new com.dao.analyticsservice.answeroverlap.AnswerOverlapCache(), null, false, 60, new com.fasterxml.jackson.databind.ObjectMapper()));

        UUID examId = UUID.randomUUID();
        AnswerOverlapResponse payload = AnswerOverlapResponse.builder()
                .examId(examId).totalSubmissions(2).pairs(List.of()).build();
        AtomicInteger calls = new AtomicInteger();
        when(service.getAnswerOverlap(any(UUID.class), anyInt(), anyInt())).thenAnswer(invocation -> {
            calls.incrementAndGet();
            return payload;
        });

        ResponseEntity<ApiResponse<AnswerOverlapResponse>> first =
                controller.getAnswerOverlap(examId, 3, 20);
        ResponseEntity<ApiResponse<AnswerOverlapResponse>> second =
                controller.getAnswerOverlap(examId, 3, 20);

        assertEquals(HttpStatus.OK, first.getStatusCode());
        assertEquals("MISS", first.getHeaders().getFirst("X-Cache"));
        assertEquals("HIT", second.getHeaders().getFirst("X-Cache"));
        assertEquals(1, calls.get());
        assertSame(payload, first.getBody().getData());
        assertEquals(first.getBody(), second.getBody());
        verify(service, times(1)).getAnswerOverlap(examId, 3, 20);
    }
}
