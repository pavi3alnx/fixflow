package com.fixflow.backend.analytics;

import static com.fixflow.backend.analytics.AnalyticsContracts.*;
import com.fixflow.backend.common.api.*;
import com.fixflow.backend.request.RequestStatus;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
@PreAuthorize("hasAnyRole('REPORTER','TECHNICIAN','ADMIN')")
@Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
public class AnalyticsService {
    private final AnalyticsRepository repository;private final Clock clock;
    public AnalyticsService(AnalyticsRepository repository,Clock clock){this.repository=repository;this.clock=clock;}
    public Dashboard dashboard(Query query){
        var authentication=SecurityContextHolder.getContext().getAuthentication();
        String role=List.of("ADMIN","REPORTER","TECHNICIAN").stream().filter(r->authentication.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_"+r))).findFirst().orElseThrow(()->new AccessDeniedException("Access denied"));
        long actor;try{actor=Long.parseLong(authentication.getName());}catch(NumberFormatException e){throw new AccessDeniedException("Access denied");}
        LocalDate today=LocalDate.ofInstant(clock.instant(),ZoneOffset.UTC),from=query.from(),to=query.to();
        if((from==null)!=(to==null))throw new BadRequestException("Provide both reporting dates.");
        if(from==null){to=today;from=to.minusDays(29);}
        if(from.isAfter(to)||ChronoUnit.DAYS.between(from,to)>=90||to.isAfter(today))throw new BadRequestException("Choose an ordered reporting period of 1 to 90 UTC dates, ending no later than today.");
        if(query.buildingId()!=null && (query.buildingId()<=0||!repository.referenceExists("building",query.buildingId())))throw new ResourceNotFoundException();
        if(query.categoryId()!=null && (query.categoryId()<=0||!repository.referenceExists("category",query.categoryId())))throw new ResourceNotFoundException();
        var population=new AnalyticsRepository.Population(role,actor,from,to,query.buildingId(),query.categoryId());
        Map<String,Long> counts=new HashMap<>();repository.statusCounts(population).forEach(c->counts.put(c.key(),c.count()));
        var statuses=Arrays.stream(RequestStatus.values()).map(s->new Count(s.name(),counts.getOrDefault(s.name(),0L))).toList();
        long total=counts.values().stream().mapToLong(Long::longValue).sum();
        long outstanding=List.of("OPEN","VERIFIED","ASSIGNED","IN_PROGRESS","ON_HOLD","REOPENED").stream().mapToLong(s->counts.getOrDefault(s,0L)).sum();
        var attention=repository.attention(population);
        var summary=new Summary(total,outstanding,attention[0],attention[1],counts.getOrDefault("OPEN",0L),counts.getOrDefault("VERIFIED",0L),List.of("ASSIGNED","IN_PROGRESS","ON_HOLD").stream().mapToLong(s->counts.getOrDefault(s,0L)).sum(),counts.getOrDefault("RESOLVED",0L),counts.getOrDefault("CONFIRMED",0L),counts.getOrDefault("CLOSED",0L));
        return new Dashboard(role,clock.instant(),from,to,"UTC",query.buildingId(),query.categoryId(),summary,repository.resolutions(population),statuses,repository.distribution(population,"category"),repository.distribution(population,"building"),repository.trends(population),repository.workload(population));
    }
}
