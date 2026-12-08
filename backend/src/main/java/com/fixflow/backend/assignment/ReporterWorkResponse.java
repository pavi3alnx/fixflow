package com.fixflow.backend.assignment;

import com.fixflow.backend.common.api.PageResponse;
import java.time.Instant;
import java.util.List;

/** Explicit reporter allowlist; never serializes an assignment or user entity. */
public record ReporterWorkResponse(CurrentAssignment currentAssignment, Long currentResolutionAssignmentId,
                                   PageResponse<ResolutionEpisode> resolutions) {
    public record Technician(Long id, String fullName) { }
    public record CurrentAssignment(Long assignmentId, Technician technician, Instant assignedAt) { }
    public record Evidence(Long id, String filename, String mediaType, long sizeBytes, Instant createdAt) { }
    public record ResolutionEpisode(Long assignmentId, Technician technician, Instant resolvedAt,
                                    String summary, List<Evidence> evidence) {
        @Override public String toString() { return "ReporterResolution[redacted]"; }
    }
}
