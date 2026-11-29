package com.hireflow.recruitment.dto;

import java.util.List;
import java.util.UUID;

/** What a job asks for: the input of the match scoring rubric (docs/architecture.md §8.4). */
public record JobRequirements(
        UUID jobId,
        String title,
        List<String> requiredSkills,
        List<String> preferredSkills,
        Integer minExperience,
        Integer maxExperience) {
}
