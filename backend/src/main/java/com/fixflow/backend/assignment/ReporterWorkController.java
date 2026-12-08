package com.fixflow.backend.assignment;

import com.fixflow.backend.common.api.ResourceNotFoundException;
import com.fixflow.backend.security.RequestAccess;
import jakarta.validation.constraints.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

@RestController
@PreAuthorize("hasRole('REPORTER')")
public class ReporterWorkController {
    private final ReporterWorkService service;
    private final RequestAccess access;
    public ReporterWorkController(ReporterWorkService service, RequestAccess access) { this.service=service; this.access=access; }
    @GetMapping("/api/maintenance-requests/{id}/reporter-work")
    public ReporterWorkResponse read(@PathVariable @Positive long id,
            @RequestParam(defaultValue="0") @Min(0) @Max(100000) int page,
            @RequestParam(defaultValue="20") @Min(1) @Max(100) int size) {
        if (!access.canRead(SecurityContextHolder.getContext().getAuthentication(),id)) throw new ResourceNotFoundException();
        return service.read(id,page,size);
    }
}
