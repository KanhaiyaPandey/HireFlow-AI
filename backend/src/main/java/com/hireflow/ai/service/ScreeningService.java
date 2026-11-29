package com.hireflow.ai.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import com.hireflow.ai.config.AiProperties;
import com.hireflow.ai.dto.BulkScreeningResponse;
import com.hireflow.ai.dto.JobMatch;
import com.hireflow.ai.dto.JobScreeningSummary;
import com.hireflow.ai.dto.ScreeningResponse;
import com.hireflow.ai.entity.AiScreening;
import com.hireflow.ai.entity.ScreeningStatus;
import com.hireflow.ai.repository.AiScreeningRepository;
import com.hireflow.ai.repository.JobMatchRepository;
import com.hireflow.application.dto.ApplicationRef;
import com.hireflow.application.service.ApplicationQueryService;
import com.hireflow.candidate.dto.ResumeContent;
import com.hireflow.candidate.service.ResumeContentService;
import com.hireflow.common.exception.BusinessRuleException;
import com.hireflow.common.exception.NotFoundException;
import com.hireflow.common.exception.QuotaExceededException;
import com.hireflow.common.response.PageResponse;
import com.hireflow.common.util.SearchPatterns;
import com.hireflow.common.util.SortWhitelist;
import com.hireflow.recruitment.service.JobQueryService;
import com.hireflow.security.CurrentUser;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Requests and reads AI screenings (docs/architecture.md §8.3), one application at a time or for a
 * whole job, and the job's matching dashboard. Starting one only writes a PENDING row and returns;
 * {@link ScreeningWorker} does the slow part after commit, and the client polls. Lost runs are closed
 * by {@link ScreeningSweeper}.
 * Screening never changes the application's status (CLAUDE.md rule 3).
 */
@Service
@RequiredArgsConstructor
public class ScreeningService {

    /** Most screenings one "Screen unscreened" click queues; the rest wait for the next click. */
    static final int BULK_LIMIT = 50;

    /** Best match first; applicants without a score always come last (see JobMatchRepository). */
    private static final SortWhitelist MATCH_SORT = SortWhitelist.properties(Map.of(
            "matchScore", "done.match_score",
            "candidateName", "lower(c.name)",
            "appliedAt", "a.applied_at"), "matchScore", Sort.Direction.DESC);

    private final AiScreeningRepository screeningRepository;
    private final JobMatchRepository matchRepository;
    private final JobQueryService jobQueryService;
    private final ApplicationQueryService applicationQueryService;
    private final ResumeContentService resumeContentService;
    private final ScreeningMapper mapper;
    private final ApplicationEventPublisher events;
    private final CurrentUser currentUser;
    private final AiProperties properties;
    private final Clock clock;

    /**
     * Starts a screening, or returns the one already running for this application (a double click
     * shouldn't cost two LLM calls).
     *
     * @throws BusinessRuleException  422 when the resume has no text to read
     * @throws QuotaExceededException 429 when the company used today's screenings
     */
    @Transactional
    public ScreeningResponse start(UUID applicationId) {
        UUID companyId = currentUser.requireCompanyId();
        ApplicationRef application = requireApplication(companyId, applicationId);

        Optional<AiScreening> running = screeningRepository
                .findFirstByApplicationIdAndCompanyIdAndStatusOrderByCreatedAtDesc(applicationId, companyId, ScreeningStatus.PENDING);
        if (running.isPresent()) {
            return mapper.toResponse(running.get());
        }
        if (!hasText(application)) {
            throw new BusinessRuleException(
                    "This resume has no readable text (it may be a scanned image), so it can't be screened.");
        }
        if (remainingToday(companyId) <= 0) {
            throw new QuotaExceededException("Your company has used today's %d AI screenings. The limit resets at midnight UTC."
                    .formatted(properties.dailyQuotaPerCompany()));
        }
        return mapper.toResponse(queue(companyId, applicationId));
    }

    /**
     * Screens a job's applicants that have no completed or running screening, up to
     * {@link #BULK_LIMIT} per request and the company's remaining quota. Resumes without text are skipped.
     */
    @Transactional
    public BulkScreeningResponse startForJob(UUID jobId) {
        UUID companyId = currentUser.requireCompanyId();
        requireJob(companyId, jobId);
        long remaining = remainingToday(companyId);

        List<UUID> waiting = matchRepository.notScreened(companyId, jobId, BULK_LIMIT + 1);
        boolean more = waiting.size() > BULK_LIMIT;
        int started = 0;
        int noText = 0;
        int overQuota = 0;
        for (UUID applicationId : waiting.subList(0, Math.min(waiting.size(), BULK_LIMIT))) {
            ApplicationRef application = requireApplication(companyId, applicationId);
            if (!hasText(application)) {
                noText++;
            } else if (started >= remaining) {
                overQuota++;
            } else {
                queue(companyId, applicationId);
                started++;
            }
        }
        return new BulkScreeningResponse(started, noText, overQuota, more);
    }

    /** A job's applicants with their newest score, best match first by default. 404 for another company's job. */
    @Transactional(readOnly = true)
    public PageResponse<JobMatch> matches(UUID jobId, String query, Pageable pageable) {
        UUID companyId = currentUser.requireCompanyId();
        requireJob(companyId, jobId);
        return PageResponse.from(matchRepository.page(companyId, jobId, SearchPatterns.contains(query),
                MATCH_SORT.apply(pageable)));
    }

    @Transactional(readOnly = true)
    public JobScreeningSummary summary(UUID jobId) {
        UUID companyId = currentUser.requireCompanyId();
        requireJob(companyId, jobId);
        return matchRepository.summary(companyId, jobId);
    }

    /** Newest first. 404 if the application isn't this company's. */
    @Transactional(readOnly = true)
    public List<ScreeningResponse> forApplication(UUID applicationId) {
        UUID companyId = currentUser.requireCompanyId();
        requireApplication(companyId, applicationId);
        return screeningRepository.findByApplicationIdAndCompanyIdOrderByCreatedAtDesc(applicationId, companyId)
                .stream().map(mapper::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ScreeningResponse get(UUID screeningId) {
        UUID companyId = currentUser.requireCompanyId();
        return screeningRepository.findByIdAndCompanyId(screeningId, companyId)
                .map(mapper::toResponse)
                .orElseThrow(() -> new NotFoundException("Screening", screeningId));
    }

    /** Writes the PENDING row; {@link ScreeningWorker} starts once this transaction commits. */
    private AiScreening queue(UUID companyId, UUID applicationId) {
        AiScreening screening = screeningRepository.saveAndFlush(AiScreening.pending(companyId, applicationId));
        events.publishEvent(new ScreeningRequestedEvent(screening.getId(), companyId));
        return screening;
    }

    private boolean hasText(ApplicationRef application) {
        return resumeContentService.find(application.resumeId()).map(ResumeContent::hasText).orElse(false);
    }

    /** Screenings the company may still start today (UTC day). */
    private long remainingToday(UUID companyId) {
        Instant startOfDay = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC).atStartOfDay(ZoneOffset.UTC).toInstant();
        return properties.dailyQuotaPerCompany()
                - screeningRepository.countByCompanyIdAndCreatedAtGreaterThanEqual(companyId, startOfDay);
    }

    private void requireJob(UUID companyId, UUID jobId) {
        if (jobQueryService.findRequirements(companyId, jobId).isEmpty()) {
            throw new NotFoundException("Job", jobId);
        }
    }

    private ApplicationRef requireApplication(UUID companyId, UUID applicationId) {
        return applicationQueryService.find(companyId, applicationId)
                .orElseThrow(() -> new NotFoundException("Application", applicationId));
    }
}
