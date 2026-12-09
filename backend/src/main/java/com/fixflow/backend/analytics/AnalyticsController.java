package com.fixflow.backend.analytics;

import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/analytics")
@PreAuthorize("hasAnyRole('REPORTER','TECHNICIAN','ADMIN')")
public class AnalyticsController {
    private final AnalyticsService service;
    public AnalyticsController(AnalyticsService service){this.service=service;}
    @GetMapping("/dashboard") public AnalyticsContracts.Dashboard dashboard(@ModelAttribute @Valid AnalyticsContracts.Query query){return service.dashboard(query);}
}
