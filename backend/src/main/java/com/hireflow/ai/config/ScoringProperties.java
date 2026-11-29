package com.hireflow.ai.config;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * {@code hireflow.scoring.*}: the match rubric's weights (docs/architecture.md §8.4). Change the
 * {@code rubricVersion} with the weights, so every stored score says which rubric produced it.
 */
@Validated
@ConfigurationProperties("hireflow.scoring")
public record ScoringProperties(
        @NotBlank String rubricVersion,
        @Min(0) int requiredSkillsWeight,
        @Min(0) int preferredSkillsWeight,
        @Min(0) int experienceWeight) {

    @AssertTrue(message = "the scoring weights must add up to 100")
    public boolean isTotalOneHundred() {
        return requiredSkillsWeight + preferredSkillsWeight + experienceWeight == 100;
    }
}
