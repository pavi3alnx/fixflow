package com.fixflow.backend.identity;

import com.fixflow.backend.common.api.*;
import com.fixflow.backend.technician.TechnicianContracts;
import java.time.LocalDateTime;
import java.util.Locale;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@PreAuthorize("hasRole('ADMIN')")
@Transactional(readOnly=true)
public class UserDirectoryService {
    public record Profile(Long id,String fullName,String email,String studentStaffId,String department,String role,
                          boolean enabled,boolean emailVerified,boolean administrativelyDisabled,LocalDateTime updatedAt) {
        static Profile from(User u) { return new Profile(u.getId(),u.getFullName(),u.getEmail(),u.getStudentStaffId(),u.getDepartment(),u.getRole().getName(),u.isEnabled(),u.isEmailVerified(),u.isAdministrativelyDisabled(),u.getUpdatedAt()); }
    }
    private final UserRepository users;
    public UserDirectoryService(UserRepository users) { this.users=users; }
    public Profile get(long id) { return Profile.from(users.findById(id).orElseThrow(ResourceNotFoundException::new)); }
    public PageResponse<Profile> list(TechnicianContracts.Query query,String role) {
        if(role!=null && !java.util.Set.of("REPORTER","TECHNICIAN","ADMIN").contains(role)) throw new BadRequestException("Unsupported role filter.");
        org.springframework.data.jpa.domain.Specification<User> spec=(root,q,b)->{
            var p=b.conjunction();
            if(role!=null) p=b.and(p,b.equal(root.get("role").get("name"),role));
            if(query.enabled()!=null) p=b.and(p,b.equal(root.get("enabled"),query.enabled()));
            if(!query.search().isEmpty()) {
                String pattern="%"+query.search().toLowerCase(Locale.ROOT).replace("\\","\\\\").replace("%","\\%").replace("_","\\_")+"%";
                p=b.and(p,b.or(b.like(b.lower(root.get("fullName")),pattern,'\\'),b.like(b.lower(root.get("email")),pattern,'\\')));
            }
            return p;
        };
        return PageResponse.from(users.findAll(spec,query.pageable()).map(Profile::from));
    }
    @Transactional public Profile update(long id,TechnicianContracts.Update input) {
        var u=users.lockById(id).orElseThrow(ResourceNotFoundException::new);
        if(!u.getRole().getName().equals("REPORTER")) throw new BadRequestException("Use technician management for technicians. Administrator accounts are read-only here.");
        if(!u.getUpdatedAt().equals(input.expectedUpdatedAt())) throw new ConflictException("The user profile changed. Reload and review before retrying.");
        if(input.enabled() && (!u.isEmailVerified() || input.administrativelyDisabled())) throw new ConflictException("Activation requires email verification and no administrative suspension.");
        if(u.isEnabled() && !input.enabled() || !u.isAdministrativelyDisabled() && input.administrativelyDisabled()) u.setTokenVersion(u.getTokenVersion()+1);
        u.setFullName(input.fullName().strip());u.setDepartment(input.department().strip());u.setEnabled(input.enabled());u.setAdministrativelyDisabled(input.administrativelyDisabled());
        users.flush();return Profile.from(u);
    }
}
