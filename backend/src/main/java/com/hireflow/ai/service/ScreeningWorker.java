package com.hireflow.ai.service;

import java.time.Clock;
import java.util.UUID;

import com.hireflow.ai.dto.MatchResult;
import com.hireflow.ai.dto.ParsedResume;
import com.hireflow.ai.dto.ResumeExtraction;
import com.hireflow.ai.entity.AiScreening;
import com.hireflow.ai.port.ExtractionException;
import com.hireflow.ai.port.ResumeExtractor;
import com.hireflow.ai.repository.AiScreeningRepository;
import com.hireflow.ai.service.ExtractionValidator.InvalidExtractionException;
import com.hireflow.application.dto.ApplicationRef;
import com.hireflow.application.service.ApplicationQueryService;
import com.hireflow.candidate.dto.ResumeContent;
import com.hireflow.candidate.service.ResumeContentService;
import com.hireflow.recruitment.dto.JobRequirements;
import com.hireflow.recruitment.service.JobQueryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Runs a screening in the background (docs/architecture.md §8.3):
 *
 * <ol>
 *   <li>Use the resume's cached extraction, or ask the LLM. A reply that fails validation gets one
 *       retry; after that the screening FAILS (CLAUDE.md rule 4).</li>
 *   <li>Score it in Java against the job ({@link MatchScoringService}).</li>
 *   <li>Save COMPLETED with the score, or FAILED with a reason the UI can show.</li>
 * </ol>
 *
 * It starts only after the request's transaction commits, so the PENDING row is always there. There is
 * no logged-in user on this thread: every lookup takes the company id explicitly.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ScreeningWorker {

    static final int EXTRACTION_ATTEMPTS = 2;

    private final AiScreeningRepository screeningRepository;
    private final ApplicationQueryService applicationQueryService;
    private final JobQueryService jobQueryService;
    private final ResumeContentService resumeContentService;
    private final ResumeExtractor extractor;
    private final ExtractionValidator validator;
    private final MatchScoringService scoring;
    private final ScreeningMapper mapper;
    private final Clock clock;

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onScreeningRequested(ScreeningRequestedEvent event) {
        run(event.screeningId(), event.companyId());
    }

    void run(UUID screeningId, UUID companyId) {
        AiScreening screening = screeningRepository.findByIdAndCompanyId(screeningId, companyId).orElse(null);
        if (screening == null || !screening.isPending()) {
            return;
        }
        ParsedResume parsed = null;
        try {
            ApplicationRef application = applicationQueryService.find(companyId, screening.getApplicationId())
                    .orElseThrow(() -> new ScreeningFailure("The application no longer exists."));
            JobRequirements job = jobQueryService.findRequirements(companyId, application.jobId())
                    .orElseThrow(() -> new ScreeningFailure("The job no longer exists."));
            ResumeContent resume = resumeContentService.find(application.resumeId())
                    .filter(ResumeContent::hasText)
                    .orElseThrow(() -> new ScreeningFailure("The resume has no readable text."));

            parsed = parsedResume(resume);
            MatchResult result = scoring.score(job, parsed.extraction());
            screening.complete(result.score(), mapper.write(result.breakdown()), mapper.write(result.matched()),
                    mapper.write(result.missing()), result.explanation(), parsed.model(), parsed.promptVersion(),
                    clock.instant());
        } catch (ScreeningFailure failure) {
            screening.fail(failure.getMessage(), modelOf(parsed), promptOf(parsed), clock.instant());
        } catch (RuntimeException ex) {
            log.error("Screening {} failed unexpectedly", screeningId, ex);
            screening.fail("Something went wrong while screening. Run it again.", modelOf(parsed), promptOf(parsed),
                    clock.instant());
        }
        screeningRepository.save(screening);
    }

    /** The cached extraction if a current prompt made it; otherwise a fresh, validated one (then cached). */
    private ParsedResume parsedResume(ResumeContent resume) {
        ParsedResume cached = readCache(resume);
        if (cached != null) {
            return cached;
        }
        String lastProblem = null;
        for (int attempt = 1; attempt <= EXTRACTION_ATTEMPTS; attempt++) {
            try {
                ResumeExtractor.Result result = extractor.extract(resume.text());
                ResumeExtraction valid = validator.validate(result.extraction(), resume.text());
                ParsedResume parsed = new ParsedResume(result.promptVersion(), result.model(), valid);
                resumeContentService.saveParsedData(resume.id(), mapper.write(parsed));
                return parsed;
            } catch (InvalidExtractionException | ExtractionException ex) {
                lastProblem = ex instanceof ExtractionException e && e.reason() == ExtractionException.Reason.PROVIDER_ERROR
                        ? "The AI service didn't respond. Try again in a few minutes."
                        : "The AI couldn't read this resume reliably.";
                log.warn("Resume {} extraction attempt {} of {} failed: {}", resume.id(), attempt,
                        EXTRACTION_ATTEMPTS, ex.getMessage());
            }
        }
        throw new ScreeningFailure(lastProblem);
    }

    private ParsedResume readCache(ResumeContent resume) {
        if (resume.parsedData() == null) {
            return null;
        }
        try {
            ParsedResume cached = mapper.read(resume.parsedData(), ParsedResume.class);
            boolean current = cached.extraction() != null
                    && extractor.promptVersion().equals(cached.promptVersion());
            return current ? new ParsedResume(cached.promptVersion(), cached.model(), cached.extraction().withEmptyListsForNulls()) : null;
        } catch (IllegalStateException ex) {
            return null; // unreadable cache: extract again
        }
    }

    private static String modelOf(ParsedResume parsed) {
        return parsed == null ? null : parsed.model();
    }

    private static String promptOf(ParsedResume parsed) {
        return parsed == null ? null : parsed.promptVersion();
    }

    /** An expected way for a screening to fail, with a message safe to show. */
    static class ScreeningFailure extends RuntimeException {
        ScreeningFailure(String message) {
            super(message);
        }
    }
}
