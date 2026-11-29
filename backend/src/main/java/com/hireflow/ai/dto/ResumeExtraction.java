package com.hireflow.ai.dto;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Facts the LLM extracts from a resume (docs/architecture.md §8.3). It is checked with Bean
 * Validation before use, and each skill must quote evidence that really appears in the resume.
 * The LLM never scores: {@code MatchScoringService} does that in Java from these facts.
 */
public record ResumeExtraction(
        @Size(max = 255) String candidateName,
        @Size(max = 255) String email,
        @Size(max = 50) String phone,
        @DecimalMin("0") @DecimalMax("60") Double totalExperienceYears,
        @Size(max = 100) List<@Valid @NotNull Skill> skills,
        @Size(max = 20) List<@Valid @NotNull Education> education,
        @Size(max = 30) List<@Valid @NotNull Employment> employment,
        @Size(max = 30) List<@Valid @NotNull Project> projects,
        @Size(max = 50) List<@NotBlank @Size(max = 255) String> certifications,
        @Size(max = 2000) String summary) {

    /** @param evidence a short quote from the resume that shows the skill */
    public record Skill(@NotBlank @Size(max = 100) String name, @NotBlank @Size(max = 500) String evidence) {
    }

    public record Education(@Size(max = 255) String degree, @Size(max = 255) String institution,
                            @Min(1950) @Max(2100) Integer year) {
    }

    /** @param from "YYYY-MM"; @param to "YYYY-MM", or null while it is the current job */
    public record Employment(@Size(max = 255) String company, @Size(max = 255) String title,
                             @Pattern(regexp = "\\d{4}-(0[1-9]|1[0-2])") String from,
                             @Pattern(regexp = "\\d{4}-(0[1-9]|1[0-2])") String to) {
    }

    public record Project(@Size(max = 255) String name, @Size(max = 1000) String summary,
                          @Size(max = 30) List<@NotBlank @Size(max = 100) String> skills) {
    }

    /** The same facts with every missing list as an empty list, so later code never checks for null. */
    public ResumeExtraction withEmptyListsForNulls() {
        return new ResumeExtraction(candidateName, email, phone, totalExperienceYears, orEmpty(skills),
                orEmpty(education), orEmpty(employment), orEmpty(projects), orEmpty(certifications), summary);
    }

    public ResumeExtraction withSkills(List<Skill> keptSkills) {
        return new ResumeExtraction(candidateName, email, phone, totalExperienceYears, keptSkills, education,
                employment, projects, certifications, summary);
    }

    private static <T> List<T> orEmpty(List<T> list) {
        return list == null ? List.of() : list;
    }
}
