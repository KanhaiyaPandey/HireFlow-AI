package com.hireflow.ai.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.hireflow.ai.config.AiProperties;
import com.hireflow.ai.dto.ScreeningResponse;
import com.hireflow.ai.entity.AiScreening;
import com.hireflow.ai.entity.ScreeningStatus;
import com.hireflow.ai.repository.AiScreeningRepository;
import com.hireflow.application.dto.ApplicationRef;
import com.hireflow.application.service.ApplicationQueryService;
import com.hireflow.candidate.dto.ResumeContent;
import com.hireflow.candidate.service.ResumeContentService;
import com.hireflow.common.exception.BusinessRuleException;
import com.hireflow.common.exception.NotFoundException;
import com.hireflow.common.exception.QuotaExceededException;
import com.hireflow.security.CurrentUser;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Requests and reads AI screenings (docs/architecture.md §8.3). Starting one only writes a PENDING
 * row and returns; {@link ScreeningWorker} does the slow part after commit, and the client polls.
 * Screening never changes the application's status (CLAUDE.md rule 3).
 */
@Service
@RequiredArgsConstructor
public class ScreeningService {

    private final AiScreeningRepository screeningRepository;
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
        Instant now = clock.instant();

        Optional<AiScreening> running = screeningRepository
                .findFirstByApplicationIdAndCompanyIdAndStatusOrderByCreatedAtDesc(applicationId, companyId, ScreeningStatus.PENDING);
        if (running.isPresent()) {
            AiScreening pending = running.get();
            if (pending.getCreatedAt().isAfter(now.minus(properties.screeningTimeout()))) {
                return mapper.toResponse(pending);
            }
            // Lost, e.g. the server restarted mid-run. Close it so it doesn't spin forever in the UI.
            pending.fail("The screening didn't finish in time. Run it again.", null, null, now);
        }

        ResumeContent resume = resumeContentService.find(application.resumeId())
                .orElseThrow(() -> new NotFoundException("Resume", application.resumeId()));
        if (!resume.hasText()) {
            throw new BusinessRuleException(
                    "This resume has no readable text (it may be a scanned image), so it can't be screened.");
        }

        Instant startOfDay = LocalDate.ofInstant(now, ZoneOffset.UTC).atStartOfDay(ZoneOffset.UTC).toInstant();
        if (screeningRepository.countByCompanyIdAndCreatedAtGreaterThanEqual(companyId, startOfDay)
                >= properties.dailyQuotaPerCompany()) {
            throw new QuotaExceededException("Your company has used today's %d AI screenings. The limit resets at midnight UTC."
                    .formatted(properties.dailyQuotaPerCompany()));
        }

        AiScreening screening = screeningRepository.saveAndFlush(AiScreening.pending(companyId, applicationId));
        events.publishEvent(new ScreeningRequestedEvent(screening.getId(), companyId));
        return mapper.toResponse(screening);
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

    private ApplicationRef requireApplication(UUID companyId, UUID applicationId) {
        return applicationQueryService.find(companyId, applicationId)
                .orElseThrow(() -> new NotFoundException("Application", applicationId));
    }
}
