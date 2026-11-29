package com.hireflow.ai.repository;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import com.hireflow.ai.dto.JobMatch;
import com.hireflow.ai.dto.JobScreeningSummary;
import com.hireflow.ai.entity.ScreeningStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * The matching dashboard's read model, in plain SQL: each applicant to a job with their newest
 * screening and newest score ({@code LEFT JOIN LATERAL ... LIMIT 1}, which JPQL can't express). It
 * joins other modules' tables read-only (docs/architecture.md §4) and every query is scoped by
 * {@code company_id} (CLAUDE.md rule 1).
 */
@Repository
@RequiredArgsConstructor
public class JobMatchRepository {

    private static final String FROM_MATCHES = """
            FROM applications a
            JOIN candidates c ON c.id = a.candidate_id
            LEFT JOIN LATERAL (
                SELECT s.id, s.status FROM ai_screenings s
                WHERE s.application_id = a.id AND s.company_id = a.company_id
                ORDER BY s.created_at DESC, s.id LIMIT 1) latest ON true
            LEFT JOIN LATERAL (
                SELECT s.id, s.match_score, s.score_breakdown, s.completed_at FROM ai_screenings s
                WHERE s.application_id = a.id AND s.company_id = a.company_id AND s.status = 'COMPLETED'
                ORDER BY s.created_at DESC, s.id LIMIT 1) done ON true
            WHERE a.company_id = :c AND a.job_id = :job
              AND (lower(c.name) LIKE :q ESCAPE '!' OR lower(c.email) LIKE :q ESCAPE '!')
            """;

    private final NamedParameterJdbcTemplate jdbc;

    /**
     * @param pageable already translated by a {@code SortWhitelist}: each order's property is a SQL
     *                 expression from that whitelist, never user text
     */
    public Page<JobMatch> page(UUID companyId, UUID jobId, String searchPattern, Pageable pageable) {
        MapSqlParameterSource params = new MapSqlParameterSource("c", companyId)
                .addValue("job", jobId)
                .addValue("q", searchPattern)
                .addValue("limit", pageable.getPageSize())
                .addValue("offset", pageable.getOffset());

        // Unscored applicants always sort after scored ones, whichever direction is asked for.
        String orderBy = pageable.getSort().stream()
                .map(order -> order.getProperty() + (order.isAscending() ? " ASC" : " DESC") + " NULLS LAST")
                .collect(Collectors.joining(", "));

        List<JobMatch> rows = jdbc.query("""
                SELECT a.id AS application_id, a.candidate_id, c.name AS candidate_name, c.email AS candidate_email,
                       a.status AS application_status, a.applied_at,
                       latest.id AS latest_id, latest.status AS latest_status,
                       done.id AS done_id, done.match_score, done.completed_at,
                       (done.score_breakdown -> 'requiredSkills' ->> 'matched')::int AS required_matched,
                       (done.score_breakdown -> 'requiredSkills' ->> 'total')::int   AS required_total,
                       (done.score_breakdown -> 'experience' ->> 'years')::float8    AS experience_years
                """ + FROM_MATCHES + "ORDER BY " + orderBy + ", a.id\nLIMIT :limit OFFSET :offset",
                params, (rs, i) -> match(rs));

        Long total = jdbc.queryForObject("SELECT count(*) " + FROM_MATCHES, params, Long.class);
        return new PageImpl<>(rows, pageable, total == null ? 0 : total);
    }

    public JobScreeningSummary summary(UUID companyId, UUID jobId) {
        return jdbc.queryForObject("""
                SELECT count(*)                                                        AS applicants,
                       count(*) FILTER (WHERE f.has_completed)                         AS screened,
                       count(*) FILTER (WHERE f.has_pending)                           AS running,
                       count(*) FILTER (WHERE NOT f.has_completed AND NOT f.has_pending) AS not_screened
                FROM applications a
                CROSS JOIN LATERAL (
                    SELECT bool_or(s.status = 'COMPLETED') IS TRUE AS has_completed,
                           bool_or(s.status = 'PENDING') IS TRUE   AS has_pending
                    FROM ai_screenings s
                    WHERE s.application_id = a.id AND s.company_id = a.company_id) f
                WHERE a.company_id = :c AND a.job_id = :job
                """, new MapSqlParameterSource("c", companyId).addValue("job", jobId),
                (rs, i) -> new JobScreeningSummary(jobId, rs.getLong("applicants"), rs.getLong("screened"),
                        rs.getLong("running"), rs.getLong("not_screened")));
    }

    /** Applicants with no completed and no running screening, oldest application first. */
    public List<UUID> notScreened(UUID companyId, UUID jobId, int limit) {
        return jdbc.queryForList("""
                SELECT a.id FROM applications a
                WHERE a.company_id = :c AND a.job_id = :job
                  AND NOT EXISTS (SELECT 1 FROM ai_screenings s
                                  WHERE s.application_id = a.id AND s.company_id = a.company_id
                                    AND s.status IN ('COMPLETED', 'PENDING'))
                ORDER BY a.applied_at, a.id
                LIMIT :limit
                """, new MapSqlParameterSource("c", companyId).addValue("job", jobId).addValue("limit", limit), UUID.class);
    }

    private static JobMatch match(ResultSet rs) throws SQLException {
        UUID latestId = rs.getObject("latest_id", UUID.class);
        UUID doneId = rs.getObject("done_id", UUID.class);
        BigDecimal score = rs.getBigDecimal("match_score");
        return new JobMatch(
                rs.getObject("application_id", UUID.class),
                rs.getObject("candidate_id", UUID.class),
                rs.getString("candidate_name"),
                rs.getString("candidate_email"),
                rs.getString("application_status"),
                instant(rs.getTimestamp("applied_at")),
                latestId == null ? null : new JobMatch.Latest(latestId, ScreeningStatus.valueOf(rs.getString("latest_status"))),
                doneId == null ? null : new JobMatch.Score(doneId, score, rs.getInt("required_matched"),
                        rs.getInt("required_total"), rs.getDouble("experience_years"), instant(rs.getTimestamp("completed_at"))));
    }

    private static Instant instant(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toInstant();
    }
}
