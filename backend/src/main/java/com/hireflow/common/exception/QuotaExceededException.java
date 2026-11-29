package com.hireflow.common.exception;

/** A usage limit was reached, e.g. the company's daily AI screenings. Maps to 429. */
public class QuotaExceededException extends RuntimeException {

    public QuotaExceededException(String message) {
        super(message);
    }
}
