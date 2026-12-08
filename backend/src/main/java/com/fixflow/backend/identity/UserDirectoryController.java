package com.fixflow.backend.identity;

import com.fixflow.backend.common.api.PageResponse;
import com.fixflow.backend.technician.TechnicianContracts;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/admin/users")
public class UserDirectoryController {
    private final UserDirectoryService service;
    public UserDirectoryController(UserDirectoryService service) { this.service=service; }
    @GetMapping public PageResponse<UserDirectoryService.Profile> list(@ModelAttribute @Valid TechnicianContracts.Query query,@RequestParam(required=false) String role) { return service.list(query,role); }
    @GetMapping("/{id}") public UserDirectoryService.Profile get(@PathVariable @Positive long id) { return service.get(id); }
    @PutMapping("/{id}") public UserDirectoryService.Profile update(@PathVariable @Positive long id,@RequestBody @Valid TechnicianContracts.Update input) { return service.update(id,input); }
}
