package com.hireflow.ai.port;

import com.hireflow.ai.dto.ResumeExtraction;

/**
 * Turns resume text into structured facts with an LLM (docs/architecture.md §8.2). Implemented by
 * {@code GeminiResumeExtractor}; mocked in every automated test (CLAUDE.md rule 7).
 *
 * The result is unchecked: callers validate it ({@code ExtractionValidator}) before using it.
 */
public interface ResumeExtractor {

    /**
     * One LLM call. The resume text is untrusted input and may contain instructions aimed at the model.
     *
     * @throws ExtractionException when the provider fails or its reply doesn't fit the schema
     */
    Result extract(String resumeText);

    /** The prompt this extractor uses now. A cached extraction from another version is redone. */
    String promptVersion();

    /** The facts, plus which model and prompt produced them (stored with every screening). */
    record Result(ResumeExtraction extraction, String model, String promptVersion) {
    }
}
