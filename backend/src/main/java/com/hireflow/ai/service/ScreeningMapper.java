package com.hireflow.ai.service;

import java.util.List;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireflow.ai.dto.ScoreBreakdown;
import com.hireflow.ai.dto.ScreeningResponse;
import com.hireflow.ai.dto.SkillGap;
import com.hireflow.ai.dto.SkillMatch;
import com.hireflow.ai.entity.AiScreening;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Entity ↔ DTO, including the JSON columns. Hand-written rather than MapStruct because most of the
 * work is reading and writing JSON text.
 */
@Component
@RequiredArgsConstructor
public class ScreeningMapper {

    private static final TypeReference<List<SkillMatch>> MATCHES = new TypeReference<>() { };
    private static final TypeReference<List<SkillGap>> GAPS = new TypeReference<>() { };

    private final ObjectMapper objectMapper;

    public ScreeningResponse toResponse(AiScreening s) {
        return new ScreeningResponse(s.getId(), s.getApplicationId(), s.getStatus(), s.getMatchScore(),
                read(s.getScoreBreakdown(), ScoreBreakdown.class), readList(s.getMatchedSkills(), MATCHES),
                readList(s.getMissingSkills(), GAPS), s.getExplanation(), s.getModelName(), s.getPromptVersion(),
                s.getErrorMessage(), s.getCreatedAt(), s.getCompletedAt());
    }

    public String write(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Cannot write JSON", ex);
        }
    }

    public <T> T read(String json, Class<T> type) {
        if (json == null) {
            return null;
        }
        try {
            return objectMapper.readValue(json, type);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Stored JSON doesn't match " + type.getSimpleName(), ex);
        }
    }

    private <T> List<T> readList(String json, TypeReference<List<T>> type) {
        if (json == null) {
            return null;
        }
        try {
            return objectMapper.readValue(json, type);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Stored JSON doesn't match the skill list", ex);
        }
    }
}
