package com.fixflow.backend.analytics;

import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;

public final class AnalyticsContracts {
    private AnalyticsContracts() {}
    public record Query(@DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate from,
                        @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate to,
                        @Positive Long buildingId,@Positive Long categoryId) {}
    public record Count(String key,long count) {}
    public record Group(Long id,String code,String name,long count) {}
    public record Day(LocalDate date,long created,long completed) {}
    public record Means(long completedRepairs,BigDecimal repairSeconds,long repairSamples,
                        BigDecimal firstResolutionSeconds,long firstResolutionSamples) {}
    public record Summary(long totalRequests,long outstanding,long outstandingUrgent,long pendingAcceptance,
                          long awaitingVerification,long awaitingAssignment,long activeWork,long resolved,long confirmed,long closed) {}
    public record Workload(long technicianId,String name,long assigned,long inProgress,long onHold,long pendingAcceptance,long total,long totalTechnicians) {}
    public record Dashboard(String scope,Instant generatedAt,LocalDate from,LocalDate to,String timezone,
                            Long buildingId,Long categoryId,Summary summary,Means resolutions,
                            List<Count> statuses,List<Group> categories,List<Group> buildings,List<Day> trends,List<Workload> workload) {}
}
