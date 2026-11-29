package com.hireflow.ai.port;

/** The LLM call failed or returned something that isn't a {@code ResumeExtraction}. */
public class ExtractionException extends RuntimeException {

    public enum Reason {
        /** Unreachable, timed out, rate-limited, rejected the key... */
        PROVIDER_ERROR,
        /** Answered, but not with JSON that fits the schema. */
        INVALID_OUTPUT
    }

    private final Reason reason;

    public ExtractionException(Reason reason, String message, Throwable cause) {
        super(message, cause);
        this.reason = reason;
    }

    public Reason reason() {
        return reason;
    }
}
