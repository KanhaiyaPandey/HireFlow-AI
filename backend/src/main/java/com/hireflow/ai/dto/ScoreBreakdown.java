package com.hireflow.ai.dto;

/**
 * How a match score was made, stored with it so the UI can show every part (docs/architecture.md §8.4).
 * Points for each part are rounded to one decimal; {@code score} is their sum.
 */
public record ScoreBreakdown(
        String rubricVersion,
        SkillPart requiredSkills,
        SkillPart preferredSkills,
        ExperiencePart experience) {

    /** @param total 0 when the job lists none, which earns the full weight */
    public record SkillPart(int weight, int matched, int total, double points) {
    }

    /**
     * @param years   dated work experience from the resume's employment history
     * @param minimum the job's minimum, or null when it sets none (full weight)
     */
    public record ExperiencePart(int weight, double years, Integer minimum, double points) {
    }
}
