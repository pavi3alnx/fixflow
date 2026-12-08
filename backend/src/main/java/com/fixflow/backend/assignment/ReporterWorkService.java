package com.fixflow.backend.assignment;

import com.fixflow.backend.assignment.ReporterWorkResponse.*;
import com.fixflow.backend.common.api.*;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
@PreAuthorize("hasRole('REPORTER')")
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ReporterWorkService {
    private final JdbcTemplate jdbc;
    public ReporterWorkService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public ReporterWorkResponse read(long requestId, int page, int size) {
        long reporterId = Long.parseLong(SecurityContextHolder.getContext().getAuthentication().getName());
        var statuses = jdbc.queryForList("select status from maintenance_requests where id=? and reporter_id=?",
                String.class, requestId, reporterId);
        if (statuses.isEmpty()) throw new ResourceNotFoundException();

        var current = jdbc.query("""
                select a.id,a.technician_id,u.full_name,a.assigned_at
                from assignments a join users u on u.id=a.technician_id
                where a.request_id=? and a.ended_at is null
                """, (rs, n) -> new CurrentAssignment(rs.getLong("id"), technician(rs), instant(rs,"assigned_at")), requestId);
        var latest = jdbc.query("""
                select id,end_reason,resolved_at from assignments where request_id=? order by assigned_at desc,id desc limit 1
                """, (rs, n) -> "RESOLVED".equals(rs.getString("end_reason")) && rs.getTimestamp("resolved_at") != null
                        ? rs.getLong("id") : null, requestId);
        Long currentResolution = Set.of("RESOLVED","CONFIRMED","CLOSED").contains(statuses.getFirst()) && !latest.isEmpty()
                ? latest.getFirst() : null;

        String completed = " from assignments a where a.request_id=? and a.end_reason='RESOLVED' and a.resolved_at is not null and a.ended_at is not null";
        long total = Objects.requireNonNull(jdbc.queryForObject("select count(*)" + completed, Long.class, requestId));
        var episodes = jdbc.query("""
                select a.id,a.technician_id,u.full_name,a.resolved_at,a.resolution_summary
                from assignments a join users u on u.id=a.technician_id
                where a.request_id=? and a.end_reason='RESOLVED' and a.resolved_at is not null and a.ended_at is not null
                order by a.resolved_at,a.id limit ? offset ?
                """, (rs,n) -> new ResolutionEpisode(rs.getLong("id"),technician(rs),instant(rs,"resolved_at"),
                        rs.getString("resolution_summary"),List.of()), requestId,size,(long)page*size);
        var evidence = new HashMap<Long,List<Evidence>>();
        if (!episodes.isEmpty()) {
            var ids = episodes.stream().map(ResolutionEpisode::assignmentId).toList();
            String placeholders = String.join(",", Collections.nCopies(ids.size(), "?"));
            var args = new ArrayList<Object>(); args.add(requestId); args.addAll(ids);
            // Selected links only, with defense against cross-request/cross-episode legacy corruption.
            jdbc.query("""
                    select e.assignment_id,t.id,t.original_filename,t.media_type,t.size_bytes,t.created_at
                    from assignment_evidence e join attachments t on t.id=e.attachment_id
                    join assignments a on a.id=e.assignment_id
                    where t.request_id=? and t.request_id=a.request_id and t.purpose='REPAIR_EVIDENCE'
                      and t.uploaded_by=a.technician_id and t.created_at>=a.assigned_at
                      and (t.assignment_id is null or t.assignment_id=e.assignment_id)
                      and e.assignment_id in (
                    """ + placeholders + ") order by e.assignment_id,t.id",
                    (org.springframework.jdbc.core.RowCallbackHandler) rs -> evidence.computeIfAbsent(rs.getLong("assignment_id"),ignored->new ArrayList<>())
                            .add(new Evidence(rs.getLong("id"),rs.getString("original_filename"),rs.getString("media_type"),
                                    rs.getLong("size_bytes"),instant(rs,"created_at"))), args.toArray());
        }
        var result = episodes.stream().map(episode -> new ResolutionEpisode(episode.assignmentId(),episode.technician(),
                episode.resolvedAt(),episode.summary(),List.copyOf(evidence.getOrDefault(episode.assignmentId(),List.of())))).toList();
        return new ReporterWorkResponse(current.isEmpty()?null:current.getFirst(),currentResolution,
                new PageResponse<>(result,page,size,total,(int)((total+size-1)/size)));
    }
    private static Technician technician(ResultSet rs) throws SQLException {
        return new Technician(rs.getLong("technician_id"),rs.getString("full_name"));
    }
    private static Instant instant(ResultSet rs,String column) throws SQLException { return rs.getTimestamp(column).toInstant(); }
}
