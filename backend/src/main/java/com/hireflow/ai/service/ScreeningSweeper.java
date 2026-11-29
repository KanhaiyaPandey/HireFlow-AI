package com.hireflow.ai.service;

import java.time.Clock;
import java.time.Instant;

import com.hireflow.ai.config.AiProperties;
import com.hireflow.ai.repository.AiScreeningRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Background work dies with the server, so a screening can stay PENDING forever after a restart.
 * Once a minute, screenings older than {@code hireflow.ai.screening-timeout} are marked FAILED, which
 * frees the application to be screened again and keeps the dashboard's "running" count honest.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ScreeningSweeper {

    static final String REASON = "The screening didn't finish in time. Run it again.";

    private final AiScreeningRepository screeningRepository;
    private final AiProperties properties;
    private final Clock clock;

    @Scheduled(fixedDelayString = "PT1M", initialDelayString = "PT1M")
    @Transactional
    public int failLostScreenings() {
        Instant now = clock.instant();
        int closed = screeningRepository.failPendingStartedBefore(now.minus(properties.screeningTimeout()), REASON, now);
        if (closed > 0) {
            log.warn("Marked {} lost screening(s) as FAILED", closed);
        }
        return closed;
    }
}
