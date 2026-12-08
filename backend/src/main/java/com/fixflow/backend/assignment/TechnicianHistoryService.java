package com.fixflow.backend.assignment;

import com.fixflow.backend.common.api.PageResponse;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
@PreAuthorize("hasRole('TECHNICIAN')")
@Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
public class TechnicianHistoryService {
    public record Episode(Long assignmentId,Long requestId,String title,Instant assignedAt,Instant endedAt,Instant resolvedAt,
                          String endReason,String repairNotes,String reporterSummary,List<Long> evidenceAttachmentIds,boolean requestAccessible) {
        @Override public String toString(){return "TechnicianHistory[redacted]";}
    }
    private final JdbcTemplate jdbc;
    private final AssignmentEvidenceRepository evidence;
    public TechnicianHistoryService(JdbcTemplate jdbc,AssignmentEvidenceRepository evidence){this.jdbc=jdbc;this.evidence=evidence;}
    public PageResponse<Episode> list(int page,int size){
        long actor=Long.parseLong(SecurityContextHolder.getContext().getAuthentication().getName());
        long total=Objects.requireNonNull(jdbc.queryForObject("select count(*) from assignments where technician_id=? and ended_at is not null",Long.class,actor));
        var rows=jdbc.query("""
            select a.id,a.request_id,r.title,a.assigned_at,a.ended_at,a.resolved_at,a.end_reason,a.repair_notes,a.resolution_summary,
                   exists(select 1 from assignments c where c.request_id=a.request_id and c.technician_id=? and c.ended_at is null) as accessible
            from assignments a join maintenance_requests r on r.id=a.request_id
            where a.technician_id=? and a.ended_at is not null order by a.ended_at desc,a.id desc limit ? offset ?
            """,(rs,n)->new Episode(rs.getLong("id"),rs.getLong("request_id"),rs.getString("title"),rs.getTimestamp("assigned_at").toInstant(),rs.getTimestamp("ended_at").toInstant(),rs.getTimestamp("resolved_at")==null?null:rs.getTimestamp("resolved_at").toInstant(),rs.getString("end_reason"),rs.getString("repair_notes"),rs.getString("resolution_summary"),List.of(),rs.getBoolean("accessible")),actor,actor,size,(long)page*size);
        var links=evidence.findAll(rows.stream().map(Episode::assignmentId).toList());
        var content=rows.stream().map(a->new Episode(a.assignmentId(),a.requestId(),a.title(),a.assignedAt(),a.endedAt(),a.resolvedAt(),a.endReason(),a.repairNotes(),a.reporterSummary(),links.getOrDefault(a.assignmentId(),List.of()),a.requestAccessible())).toList();
        return new PageResponse<>(content,page,size,total,(int)((total+size-1)/size));
    }
}
