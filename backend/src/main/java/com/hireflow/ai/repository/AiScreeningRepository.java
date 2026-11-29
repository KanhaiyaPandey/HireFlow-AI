package com.hireflow.ai.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.hireflow.ai.entity.AiScreening;
import com.hireflow.ai.entity.ScreeningStatus;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiScreeningRepository extends JpaRepository<AiScreening, UUID> {

    Optional<AiScreening> findByIdAndCompanyId(UUID id, UUID companyId);

    List<AiScreening> findByApplicationIdAndCompanyIdOrderByCreatedAtDesc(UUID applicationId, UUID companyId);

    Optional<AiScreening> findFirstByApplicationIdAndCompanyIdAndStatusOrderByCreatedAtDesc(
            UUID applicationId, UUID companyId, ScreeningStatus status);

    /** Screenings this company started since {@code since}: the daily quota. */
    long countByCompanyIdAndCreatedAtGreaterThanEqual(UUID companyId, Instant since);
}
