package com.hireflow.ai.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.hireflow.ai.entity.AiScreening;
import com.hireflow.ai.entity.ScreeningStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface AiScreeningRepository extends JpaRepository<AiScreening, UUID> {

    Optional<AiScreening> findByIdAndCompanyId(UUID id, UUID companyId);

    List<AiScreening> findByApplicationIdAndCompanyIdOrderByCreatedAtDesc(UUID applicationId, UUID companyId);

    Optional<AiScreening> findFirstByApplicationIdAndCompanyIdAndStatusOrderByCreatedAtDesc(
            UUID applicationId, UUID companyId, ScreeningStatus status);

    /** Screenings this company started since {@code since}: the daily quota. */
    long countByCompanyIdAndCreatedAtGreaterThanEqual(UUID companyId, Instant since);

    /** Closes PENDING screenings started before {@code before}: their worker is gone (e.g. a restart). */
    @Modifying
    @Query("""
            update AiScreening s
            set s.status = com.hireflow.ai.entity.ScreeningStatus.FAILED, s.errorMessage = :reason, s.completedAt = :now
            where s.status = com.hireflow.ai.entity.ScreeningStatus.PENDING and s.createdAt < :before
            """)
    int failPendingStartedBefore(Instant before, String reason, Instant now);
}
