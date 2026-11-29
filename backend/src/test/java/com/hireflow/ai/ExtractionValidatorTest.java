package com.hireflow.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import com.hireflow.ai.dto.ResumeExtraction;
import com.hireflow.ai.dto.ResumeExtraction.Employment;
import com.hireflow.ai.dto.ResumeExtraction.Skill;
import com.hireflow.ai.service.ExtractionValidator;
import com.hireflow.ai.service.ExtractionValidator.InvalidExtractionException;
import com.hireflow.ai.service.SkillNormalizer;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;

class ExtractionValidatorTest {

    private static final String RESUME = """
            Priya Nair — Backend Developer
            Built REST APIs with Spring Boot 3
            and PostgreSQL at Acme (2023–2025).
            """;

    private final ExtractionValidator validator = new ExtractionValidator(
            Validation.buildDefaultValidatorFactory().getValidator(), new SkillNormalizer());

    private static ResumeExtraction withSkills(List<Skill> skills) {
        return new ResumeExtraction("Priya Nair", null, null, 2.0, skills, null, null, null, null, null);
    }

    @Test
    void keepsSkillsWhoseEvidenceIsInTheResumeIgnoringCaseSpacingAndPunctuation() {
        ResumeExtraction valid = validator.validate(withSkills(List.of(
                new Skill("Spring Boot", "built rest APIs with spring boot 3 and postgresql"), // line break in resume
                new Skill("Kafka", "Event streaming with Kafka"),                              // invented
                new Skill("Java", "java"),                                                     // not in the text as a word
                new Skill("PostgreSQL", "PostgreSQL at Acme"),
                new Skill("Postgres", "and PostgreSQL"))), RESUME);                            // same skill again

        assertThat(valid.skills()).extracting(Skill::name).containsExactly("Spring Boot", "PostgreSQL");
        assertThat(valid.education()).isEmpty();      // nulls became empty lists
        assertThat(valid.certifications()).isEmpty();
    }

    @Test
    void schemaViolationsAreRejectedSoTheCallerCanRetry() {
        ResumeExtraction tooMuchExperience = new ResumeExtraction("X", null, null, 99.0, List.of(), null, null, null, null, null);
        assertThatThrownBy(() -> validator.validate(tooMuchExperience, RESUME))
                .isInstanceOf(InvalidExtractionException.class)
                .hasMessageContaining("totalExperienceYears");

        ResumeExtraction badDate = new ResumeExtraction("X", null, null, null, List.of(), null,
                List.of(new Employment("Acme", "Dev", "June 2023", null)), null, null, null);
        assertThatThrownBy(() -> validator.validate(badDate, RESUME)).isInstanceOf(InvalidExtractionException.class);

        assertThatThrownBy(() -> validator.validate(withSkills(List.of(new Skill("", "x"))), RESUME))
                .isInstanceOf(InvalidExtractionException.class);
        assertThatThrownBy(() -> validator.validate(null, RESUME)).isInstanceOf(InvalidExtractionException.class);
    }
}
