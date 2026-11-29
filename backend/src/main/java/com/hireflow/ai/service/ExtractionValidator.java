package com.hireflow.ai.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import com.hireflow.ai.dto.ResumeExtraction;
import com.hireflow.ai.dto.ResumeExtraction.Skill;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Checks an LLM extraction before anything uses it (CLAUDE.md rule 4, docs/architecture.md §8.3):
 *
 * <ol>
 *   <li>Bean Validation on the record. A violation means the reply is unusable: the caller retries once.</li>
 *   <li>Evidence check: a skill is kept only if its quoted evidence really appears in the resume
 *       (ignoring case, spacing and punctuation). This drops invented skills instead of failing.</li>
 * </ol>
 */
@Component
@RequiredArgsConstructor
public class ExtractionValidator {

    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}+#]+");
    private static final int MIN_EVIDENCE_CHARS = 3;

    private final Validator validator;
    private final SkillNormalizer skillNormalizer;

    /**
     * @return the extraction with empty lists instead of nulls and only evidenced, de-duplicated skills
     * @throws InvalidExtractionException when Bean Validation fails
     */
    public ResumeExtraction validate(ResumeExtraction extraction, String resumeText) {
        if (extraction == null) {
            throw new InvalidExtractionException("The AI reply was empty");
        }
        Set<ConstraintViolation<ResumeExtraction>> violations = validator.validate(extraction);
        if (!violations.isEmpty()) {
            throw new InvalidExtractionException("The AI reply broke the schema: " + violations.stream()
                    .map(v -> v.getPropertyPath() + " " + v.getMessage())
                    .sorted()
                    .collect(Collectors.joining("; ")));
        }

        ResumeExtraction complete = extraction.withEmptyListsForNulls();
        String haystack = comparable(resumeText);
        Set<String> seen = new HashSet<>();
        List<Skill> evidenced = new ArrayList<>();
        for (Skill skill : complete.skills()) {
            String evidence = comparable(skill.evidence());
            if (evidence.trim().length() >= MIN_EVIDENCE_CHARS && haystack.contains(evidence)
                    && seen.add(skillNormalizer.normalize(skill.name()))) {
                evidenced.add(skill);
            }
        }
        return complete.withSkills(List.copyOf(evidenced));
    }

    /** Lowercase words separated by single spaces, padded so "java" doesn't match inside "javascript". */
    static String comparable(String text) {
        return " " + NON_WORD.matcher(text.toLowerCase(Locale.ROOT)).replaceAll(" ").trim() + " ";
    }

    /** The reply can't be used; the screening retries once, then fails. */
    public static class InvalidExtractionException extends RuntimeException {
        public InvalidExtractionException(String message) {
            super(message);
        }
    }
}
