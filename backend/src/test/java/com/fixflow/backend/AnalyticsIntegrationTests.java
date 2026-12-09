package com.fixflow.backend;

import com.fixflow.backend.analytics.*;
import com.fixflow.backend.identity.*;
import com.fixflow.backend.security.JwtTokens;
import java.sql.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.sql.DataSource;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.*;
import org.springframework.test.web.servlet.*;
import tools.jackson.databind.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc
class AnalyticsIntegrationTests {
    static final TestDatabase DB=database();
    static TestDatabase database(){try{return new TestDatabase();}catch(Exception e){throw new ExceptionInInitializerError(e);}}
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r){r.add("spring.datasource.url",()->DB.url);r.add("spring.datasource.username",()->DB.username);r.add("spring.datasource.password",()->DB.password);}
    @Autowired MockMvc mvc;@Autowired ObjectMapper json;@Autowired UserRepository users;@Autowired RoleRepository roles;@Autowired JwtTokens tokens;
    @Autowired JdbcTemplate jdbc;@Autowired DataSource source;@Autowired AnalyticsService service;
    @MockitoSpyBean AnalyticsRepository repository;@MockitoSpyBean NamedParameterJdbcTemplate named;
    @MockitoBean JavaMailSender sender;
    long owner,otherOwner,tech,otherTech,admin,building,otherBuilding,plumbing,electrical;
    String r,a,t,otherR,otherT;Map<String,Long> requests;
    final String range="?from=2026-11-01&to=2026-11-03";
    @BeforeEach void fixture(){
        jdbc.execute("TRUNCATE maintenance_requests CASCADE");
        owner=user("REPORTER");otherOwner=user("REPORTER");tech=user("TECHNICIAN");otherTech=user("TECHNICIAN");admin=user("ADMIN");
        r=jwt(owner);otherR=jwt(otherOwner);t=jwt(tech);otherT=jwt(otherTech);a=jwt(admin);
        building=jdbc.queryForObject("insert into buildings(code,name) values(?,?) returning id",Long.class,"AN-"+UUID.randomUUID(),"Science");
        otherBuilding=jdbc.queryForObject("insert into buildings(code,name) values(?,?) returning id",Long.class,"AN-"+UUID.randomUUID(),"Library");
        plumbing=jdbc.queryForObject("select id from categories where code='PLUMBING'",Long.class);electrical=jdbc.queryForObject("select id from categories where code='ELECTRICAL'",Long.class);
        requests=new LinkedHashMap<>();int n=0;
        for(var state:com.fixflow.backend.request.RequestStatus.values()){
            requests.put(state.name(),request(owner,n<6?building:otherBuilding,n%2==0?plumbing:electrical,state.name(),state.name().equals("OPEN")||state.name().equals("REJECTED")?"URGENT":"MEDIUM","2026-11-01T00:00:00Z"));n++;
        }
        assignment(requests.get("ASSIGNED"),tech,null,null,null,null);
        assignment(requests.get("IN_PROGRESS"),tech,"2026-11-01T02:00:00Z",null,null,null);
        assignment(requests.get("ON_HOLD"),tech,"2026-11-01T02:00:00Z",null,null,null);
        assignment(requests.get("REOPENED"),tech,"2026-11-01T02:00:00Z","2026-11-01T03:00:00Z","RESOLVED",null);
        assignment(requests.get("REOPENED"),tech,"2026-11-02T02:00:00Z","2026-11-02T04:00:00Z","RESOLVED",null);
        assignment(requests.get("CLOSED"),tech,null,null,"REASSIGNED","2026-11-01T02:00:00Z");
        assignment(requests.get("CLOSED"),otherTech,"2026-11-03T02:00:00Z","2026-11-03T06:00:00Z","RESOLVED",null);
        long foreign=request(otherOwner,building,plumbing,"ASSIGNED","URGENT","2026-11-02T10:00:00Z");assignment(foreign,otherTech,null,null,null,null);
    }
    long user(String role){var u=new User();u.setFullName("Analytics "+role);u.setEmail(UUID.randomUUID()+"@example.invalid");u.setStudentStaffId(UUID.randomUUID().toString());u.setDepartment("Test");u.setRole(roles.findByName(role).orElseThrow());u.setPasswordHash("test-only-unused");u.setEnabled(true);u.setEmailVerified(true);return users.saveAndFlush(u).getId();}
    String jwt(long id){return tokens.issue(users.findById(id).orElseThrow()).accessToken();}
    long request(long reporter,long b,long c,String status,String priority,String created){return jdbc.queryForObject("insert into maintenance_requests(reporter_id,building_id,category_id,title,description,suggested_priority,priority,status,created_at,updated_at) values(?,?,?,'Known analytics fixture','No private text should be exposed','URGENT',?,?,?,?) returning id",Long.class,reporter,b,c,priority,status,Timestamp.from(Instant.parse(created)),Timestamp.from(Instant.parse(created)));}
    void assignment(long request,long technician,String start,String resolved,String endReason,String ended){
        String assigned=start==null?"2026-11-01T01:00:00Z":Instant.parse(start).minusSeconds(3600).toString();
        jdbc.update("insert into assignments(request_id,technician_id,assigned_by,assigned_at,accepted_at,started_at,resolved_at,ended_at,end_reason,repair_notes,reassignment_reason) values(?,?,?,?,?,?,?,?,?,?,?)",request,technician,admin,time(assigned),start==null?null:time(assigned),time(start),time(resolved),time(resolved!=null?resolved:ended),endReason,"PRIVATE technician diagnostic text",endReason!=null&&endReason.equals("REASSIGNED")?"PRIVATE administrative reason":null);
    }
    Timestamp time(String text){return text==null?null:Timestamp.from(Instant.parse(text));}
    ResultActions read(String token,String query) throws Exception {return mvc.perform(get("/api/analytics/dashboard"+query).header("Authorization","Bearer "+token));}
    JsonNode body(String token,String query)throws Exception{return json.readTree(read(token,query).andDo(result -> {if(result.getResolvedException()!=null)throw new AssertionError("Analytics query failed",result.getResolvedException());}).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());}
    long sum(JsonNode array){long count=0;for(var v:array)count+=v.get("count").asLong();return count;}
    @Test void reporterScopeAndAllTenStatusesMatchExactly()throws Exception{
        var data=body(r,range+"&reporterId="+otherOwner);assertEquals("REPORTER",data.get("scope").asText());assertEquals(10,data.get("summary").get("totalRequests").asInt());assertEquals(10,data.get("statuses").size());for(var s:data.get("statuses"))assertEquals(1,s.get("count").asInt());assertEquals(6,data.get("summary").get("outstanding").asInt());assertEquals(1,data.get("summary").get("outstandingUrgent").asInt());assertEquals(10,sum(data.get("categories")));assertEquals(10,sum(data.get("buildings")));assertEquals(0,data.get("workload").size());
        assertEquals(1,body(otherR,range).get("summary").get("totalRequests").asInt());
    }
    @Test void administratorSeesGlobalDistinctRequestsWithoutEpisodeMultiplication()throws Exception{
        var data=body(a,range);assertEquals(11,data.get("summary").get("totalRequests").asInt());assertEquals(11,sum(data.get("statuses")));assertEquals(11,sum(data.get("categories")));assertEquals(11,sum(data.get("buildings")));assertEquals(7,data.get("summary").get("outstanding").asInt());assertEquals(2,data.get("summary").get("outstandingUrgent").asInt());assertEquals(2,data.get("workload").size());assertEquals(4,data.get("workload").valueStream().mapToLong(v->v.get("total").asLong()).sum());
    }
    @Test void technicianCurrentAndOwnHistoricalScopesRemainSeparate()throws Exception{
        var data=body(t,"?from=2026-11-03&to=2026-11-03");assertEquals(3,data.get("summary").get("totalRequests").asInt());assertEquals(1,data.get("summary").get("pendingAcceptance").asInt());assertEquals(0,data.get("resolutions").get("completedRepairs").asInt());assertEquals(0,data.get("workload").size());
        data=body(t,range);assertEquals(2,data.get("resolutions").get("completedRepairs").asInt());assertEquals(5400,data.get("resolutions").get("repairSeconds").asDouble());assertTrue(data.get("resolutions").get("firstResolutionSeconds").isNull());assertEquals(1,body(otherT,range).get("resolutions").get("completedRepairs").asInt());
        mvc.perform(get("/api/maintenance-requests/"+requests.get("CLOSED")).header("Authorization","Bearer "+t)).andExpect(status().isNotFound());
    }
    @Test void reopenedRepairsAndFirstResolutionMeansHaveExactDistinctDenominators()throws Exception{
        var data=body(r,range).get("resolutions");assertEquals(3,data.get("completedRepairs").asInt());assertEquals(3,data.get("repairSamples").asInt());assertEquals(8400,data.get("repairSeconds").asDouble());assertEquals(2,data.get("firstResolutionSamples").asInt());assertEquals(102600,data.get("firstResolutionSeconds").asDouble());
        data=body(r,"?from=2026-11-02&to=2026-11-02").get("resolutions");assertEquals(1,data.get("completedRepairs").asInt());assertEquals(7200,data.get("repairSeconds").asDouble());assertEquals(0,data.get("firstResolutionSamples").asInt());assertTrue(data.get("firstResolutionSeconds").isNull());
    }
    @Test void historicalDeactivationAndRenamingDoNotDropDistributions()throws Exception{
        jdbc.update("update buildings set active=false,name='Renamed inactive building' where id=?",building);String old=jdbc.queryForObject("select name from categories where id=?",String.class,plumbing);jdbc.update("update categories set active=false,name='Renamed inactive category' where id=?",plumbing);
        try {var data=body(r,range+"&buildingId="+building+"&categoryId="+plumbing);assertEquals(3,data.get("summary").get("totalRequests").asInt());assertEquals("Renamed inactive category",data.get("categories").get(0).get("name").asText());assertEquals("Renamed inactive building",data.get("buildings").get(0).get("name").asText());}
        finally {jdbc.update("update categories set active=true,name=? where id=?",old,plumbing);}
    }
    @Test void emptyPeriodsReturnNullMeansAndTrueZeroBuckets()throws Exception{
        var data=body(r,"?from=2026-10-01&to=2026-10-07");assertEquals(0,data.get("summary").get("totalRequests").asInt());assertTrue(data.get("resolutions").get("repairSeconds").isNull());assertTrue(data.get("resolutions").get("firstResolutionSeconds").isNull());assertEquals(7,data.get("trends").size());for(var day:data.get("trends")){assertEquals(0,day.get("created").asInt());assertEquals(0,day.get("completed").asInt());}
    }
    @Test void utcMidnightAndDstBoundariesAreHalfOpenAndZeroFilled()throws Exception{
        jdbc.execute("TRUNCATE maintenance_requests CASCADE");for(String date:List.of("2026-10-31T23:59:59.999999Z","2026-11-01T00:00:00Z","2026-11-03T23:59:59.999999Z","2026-11-04T00:00:00Z",OffsetDateTime.parse("2026-11-01T01:30:00-04:00").toInstant().toString(),OffsetDateTime.parse("2026-11-01T01:30:00-05:00").toInstant().toString()))request(owner,building,plumbing,"OPEN","MEDIUM",date);
        var data=body(r,range);assertEquals(4,data.get("summary").get("totalRequests").asInt());assertEquals(3,data.get("trends").get(0).get("created").asInt());assertEquals(0,data.get("trends").get(1).get("created").asInt());assertEquals(1,data.get("trends").get(2).get("created").asInt());
    }
    @Test void invalidAndMissingTimestampPairsCannotInventAverages()throws Exception{
        assertThrows(org.springframework.dao.DataIntegrityViolationException.class,()->assignment(requests.get("RESOLVED"),tech,null,"2026-11-02T02:00:00Z","RESOLVED",null));
        jdbc.update("update maintenance_requests set created_at=? where id=?",time("2026-11-03T12:00:00Z"),requests.get("CLOSED"));var data=body(r,range).get("resolutions");assertEquals(3,data.get("completedRepairs").asInt());assertEquals(1,data.get("firstResolutionSamples").asInt());assertEquals(10800,data.get("firstResolutionSeconds").asDouble());
    }
    @Test void validatesDatesEnumsIdentifiersAndConcealsUnknownReferences()throws Exception{
        for(String query:List.of("?from=2026-11-01","?from=2026-11-03&to=2026-11-01","?from=2026-01-01&to=2026-11-01","?from=not-a-date&to=2026-11-01","?from=2999-01-01&to=2999-01-02","?buildingId=-1","?categoryId=bad"))read(r,query).andExpect(status().isBadRequest());
        read(r,range+"&categoryId=9223372036854775807").andExpect(status().isNotFound());mvc.perform(get("/api/analytics/dashboard")).andExpect(status().isUnauthorized());
        var context=org.springframework.security.core.context.SecurityContextHolder.getContext();try {context.setAuthentication(new org.springframework.security.authentication.UsernamePasswordAuthenticationToken("1",null,List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_GUEST"))));assertThrows(org.springframework.security.access.AccessDeniedException.class,()->service.dashboard(new AnalyticsContracts.Query(null,null,null,null)));}finally {org.springframework.security.core.context.SecurityContextHolder.clearContext();}
    }
    @Test void repeatableReadPreventsMixedCountsDuringConcurrentWrite()throws Exception{
        var once=new AtomicBoolean();doAnswer(inv->{Object result=inv.callRealMethod();if(once.compareAndSet(false,true)){try(var connection=source.getConnection();var statement=connection.prepareStatement("insert into maintenance_requests(reporter_id,building_id,category_id,title,description,suggested_priority,priority,status,created_at,updated_at) values(?,?,?,'Concurrent request','Concurrent fixture','LOW','LOW','OPEN',?,?)")){connection.setAutoCommit(true);statement.setLong(1,owner);statement.setLong(2,building);statement.setLong(3,plumbing);statement.setTimestamp(4,time("2026-11-01T10:00:00Z"));statement.setTimestamp(5,time("2026-11-01T10:00:00Z"));statement.executeUpdate();}}return result;}).when(repository).statusCounts(any());
        var data=body(r,range);assertEquals(10,data.get("summary").get("totalRequests").asInt());assertEquals(10,sum(data.get("categories")));assertEquals(10,sum(data.get("buildings")));assertEquals(10,data.get("trends").valueStream().mapToLong(v->v.get("created").asLong()).sum());assertEquals(11,body(r,range).get("summary").get("totalRequests").asInt());
    }
    @Test void queryCountDoesNotGrowWithRequestVolumeAndDtoHasNoPrivateFields()throws Exception{
        clearInvocations(named);var data=body(a,range);long small=sqlCalls();for(int n=0;n<100;n++)request(owner,building,plumbing,"OPEN","MEDIUM","2026-11-01T10:00:00Z");clearInvocations(named);var larger=body(a,range);long large=sqlCalls();assertEquals(small,large);assertTrue(large<=30);assertEquals(111,larger.get("summary").get("totalRequests").asInt());String text=data.toString();for(String secret:List.of("PRIVATE","repairNotes","reassignmentReason","reporterId","email","password","attachment"))assertFalse(text.contains(secret));
    }
    @Test void largeDistributionsRetainExactTotalsAndBoundWorkload() throws Exception {
        for (int n=0;n<25;n++) {
            long b=jdbc.queryForObject("insert into buildings(code,name) values(?,?) returning id",Long.class,"EX-"+UUID.randomUUID(),"Extra building "+n);
            long id=request(owner,b,plumbing,"ASSIGNED","MEDIUM","2026-11-01T10:00:00Z");
            if(n<21)assignment(id,user("TECHNICIAN"),null,null,null,null);
        }
        var data=body(a,range);
        assertEquals(36,data.get("summary").get("totalRequests").asInt());
        assertEquals(21,data.get("buildings").size());
        assertEquals(36,sum(data.get("buildings")));
        assertEquals(1,data.get("buildings").valueStream().filter(v->v.get("id").isNull()).count());
        assertEquals(20,data.get("workload").size());
        for(var row:data.get("workload"))assertEquals(23,row.get("totalTechnicians").asInt());
    }
    long sqlCalls(){return mockingDetails(named).getInvocations().stream().filter(inv->Set.of("query","queryForObject").contains(inv.getMethod().getName())).count();}
}
