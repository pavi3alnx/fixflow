package com.fixflow.backend.assignment;
import com.fixflow.backend.common.api.PageResponse;
import jakarta.validation.constraints.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
@RestController
@PreAuthorize("hasRole('TECHNICIAN')")
public class TechnicianHistoryController {
    private final TechnicianHistoryService service;
    public TechnicianHistoryController(TechnicianHistoryService service){this.service=service;}
    @GetMapping("/api/technician/work-history") public PageResponse<TechnicianHistoryService.Episode> list(
            @RequestParam(defaultValue="0") @Min(0) @Max(100000) int page,@RequestParam(defaultValue="20") @Min(1) @Max(100) int size){return service.list(page,size);}
}
