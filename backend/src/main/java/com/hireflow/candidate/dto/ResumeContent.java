package com.hireflow.candidate.dto;

import java.util.UUID;

/**
 * A resume's text and its cached AI extraction, for the ai module.
 *
 * @param text       the PDF's extracted text; null when it had none (a scanned image)
 * @param parsedData the cached extraction as JSON, or null if never parsed. Its shape belongs to the ai module.
 */
public record ResumeContent(UUID id, String text, String parsedData) {

    public boolean hasText() {
        return text != null && !text.isBlank();
    }
}
