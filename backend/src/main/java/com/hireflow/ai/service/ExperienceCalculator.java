package com.hireflow.ai.service;

import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import com.hireflow.ai.dto.ResumeExtraction.Employment;

/**
 * Years of work experience, computed in Java from the employment dates the LLM read off the resume
 * (the LLM reads, Java decides the numbers). Overlapping jobs count once; a job without an end date
 * runs until now; unreadable or backwards dates are ignored. A resume sentence like "20 years of
 * experience" therefore cannot raise the score: only dated jobs count.
 */
public final class ExperienceCalculator {

    private ExperienceCalculator() {
    }

    /** Rounded to one decimal; 0 when no job has a readable start date. */
    public static double years(List<Employment> employment, YearMonth now) {
        List<long[]> ranges = new ArrayList<>();
        for (Employment job : employment) {
            YearMonth from = parse(job.from());
            YearMonth to = job.to() == null ? now : parse(job.to());
            if (from == null || to == null) {
                continue;
            }
            if (to.isAfter(now)) {
                to = now;
            }
            if (from.isAfter(to)) {
                continue;
            }
            // Months as indexes, both ends included: 2024-01..2024-12 is 12 months.
            ranges.add(new long[] {index(from), index(to)});
        }
        ranges.sort(Comparator.comparingLong(range -> range[0]));

        long months = 0;
        long start = -1;
        long end = -1;
        for (long[] range : ranges) {
            if (start < 0 || range[0] > end + 1) {
                months += start < 0 ? 0 : end - start + 1;
                start = range[0];
                end = range[1];
            } else {
                end = Math.max(end, range[1]);
            }
        }
        months += start < 0 ? 0 : end - start + 1;
        return Math.round(months / 12.0 * 10) / 10.0;
    }

    private static long index(YearMonth month) {
        return month.getYear() * 12L + month.getMonthValue() - 1;
    }

    private static YearMonth parse(String value) {
        if (value == null) {
            return null;
        }
        try {
            return YearMonth.parse(value);
        } catch (DateTimeParseException ex) {
            return null;
        }
    }
}
