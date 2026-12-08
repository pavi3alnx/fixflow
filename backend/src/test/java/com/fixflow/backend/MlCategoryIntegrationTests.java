package com.fixflow.backend;

import com.fixflow.backend.identity.*;
import com.fixflow.backend.category.*;
import com.fixflow.backend.ml.*;
import com.fixflow.backend.security.JwtTokens;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.*;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="fixflow.ml.enabled=true")
@ActiveProfiles("test")
@AutoConfigureMockMvc
class MlCategoryIntegrationTests {
    static final TestDatabase DB=database();
    static TestDatabase database(){try{return new TestDatabase();}catch(Exception e){throw new ExceptionInInitializerError(e);}}
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r){r.add("spring.datasource.url",()->DB.url);r.add("spring.datasource.username",()->DB.username);r.add("spring.datasource.password",()->DB.password);}
    @Autowired MockMvc mvc; @Autowired ObjectMapper json; @Autowired UserRepository users; @Autowired RoleRepository roles;
    @Autowired JwtTokens tokens; @Autowired CategoryRepository categories; @Autowired CategorySuggestionService suggestions;
    @Autowired com.fixflow.backend.location.BuildingRepository buildings;
    @MockitoBean MlTransport transport; @MockitoBean JavaMailSender sender;
    String reporter,admin,tech;
    @BeforeEach void fixture() throws Exception {reporter=token("REPORTER");admin=token("ADMIN");tech=token("TECHNICIAN");when(transport.predict(anyString())).thenReturn(response("PLUMBING","0.7"));}
    String token(String role){var u=new User();u.setFullName("ML test");u.setEmail(UUID.randomUUID()+"@example.invalid");u.setStudentStaffId(UUID.randomUUID().toString());u.setDepartment("Test");u.setPasswordHash("test-only");u.setRole(roles.findByName(role).orElseThrow());u.setEnabled(true);u.setEmailVerified(true);return tokens.issue(users.saveAndFlush(u)).accessToken();}
    String response(String code,String confidence){return "{\"categoryCode\":\""+code+"\",\"confidence\":"+confidence+",\"modelVersion\":\"ff13-test\"}";}
    ResultActions predict(String token,Object body) throws Exception {return mvc.perform(post("/api/ml/category-suggestion").header("Authorization","Bearer "+token).contentType("application/json").content(json.writeValueAsString(body)));}
    @Test void rolesAndAuthenticationAreEnforced() throws Exception {
        mvc.perform(post("/api/ml/category-suggestion").contentType("application/json").content("{}")).andExpect(status().isUnauthorized());
        for(String token:List.of(admin,tech))predict(token,Map.of("description","A leaking water pipe")).andExpect(status().isForbidden());
        verifyNoInteractions(transport);
    }
    @Test void descriptionValidationPrecedesInference() throws Exception {
        for(Object input:List.of(Map.of(),Map.of("description"," "),Map.of("description","short"),Map.of("description","x".repeat(10001)),Map.of("description",List.of("bad"))))predict(reporter,input).andExpect(status().isBadRequest());
        mvc.perform(post("/api/ml/category-suggestion").header("Authorization","Bearer "+reporter).contentType("application/json").content("{" )).andExpect(status().isBadRequest());
        verifyNoInteractions(transport);
    }
    @Test void mapsStableCodeToCurrentIdAndRenamedCategory() throws Exception {
        var category=categories.findByCode("PLUMBING").orElseThrow();String old=category.getName();category.setName("Water maintenance");categories.saveAndFlush(category);
        try {predict(reporter,Map.of("description","A leaking water pipe")).andExpect(status().isOk()).andExpect(jsonPath("status").value("AVAILABLE")).andExpect(jsonPath("categoryId").value(category.getId())).andExpect(jsonPath("categoryName").value("Water maintenance")).andExpect(jsonPath("confidence").value(0.7));}
        finally {category.setName(old);categories.saveAndFlush(category);}
    }
    @Test void rejectsUntrustedMalformedAndOutOfRangePredictions() throws Exception {
        for(String value:List.of("garbage","[]","{}",response("UNKNOWN","0.8"),response("OTHER","-0.1"),response("OTHER","1.01"),response("OTHER","\"0.8\""),response("OTHER","null"),"{\"categoryCode\":\"OTHER\",\"confidence\":0.8,\"modelVersion\":\"http://private.internal\"}")) {
            when(transport.predict(anyString())).thenReturn(value);
            predict(reporter,Map.of("description","Private maintenance text")).andExpect(status().isOk()).andExpect(jsonPath("status").value("UNAVAILABLE")).andExpect(jsonPath("categoryId").isEmpty()).andExpect(jsonPath("modelVersion").isEmpty());
        }
    }
    @Test void inactiveCategoriesAreNotSelectable() throws Exception {
        var c=categories.findByCode("PLUMBING").orElseThrow();c.setActive(false);categories.saveAndFlush(c);
        try {predict(reporter,Map.of("description","A leaking water pipe")).andExpect(jsonPath("status").value("NO_SUGGESTION")).andExpect(jsonPath("categoryId").isEmpty());}
        finally {c.setActive(true);categories.saveAndFlush(c);}
    }
    @Test void lowConfidenceHasNoApplyTargetAndGenuineOtherIsAllowed() throws Exception {
        when(transport.predict(anyString())).thenReturn(response("OTHER","0.2"));
        predict(reporter,Map.of("description","An unclear problem nearby")).andExpect(jsonPath("status").value("LOW_CONFIDENCE")).andExpect(jsonPath("categoryId").isEmpty());
        when(transport.predict(anyString())).thenReturn(response("OTHER","0.8"));
        predict(reporter,Map.of("description","The window latch is broken")).andExpect(jsonPath("categoryCode").value("OTHER")).andExpect(jsonPath("status").value("AVAILABLE"));
    }
    @Test void offlineAndTimeoutResponsesNeverExposeInternalDetails() throws Exception {
        for(Exception failure:List.of(new java.net.ConnectException("http://private.internal secret"),new java.util.concurrent.TimeoutException("Private maintenance text"))) {
            doThrow(failure).when(transport).predict(anyString());
            var result=predict(reporter,Map.of("description","Private maintenance text")).andExpect(status().isOk()).andExpect(jsonPath("status").value("UNAVAILABLE")).andReturn().getResponse().getContentAsString();
            assertFalse(result.contains("private.internal"));assertFalse(result.contains("Private maintenance text"));assertFalse(result.contains("secret"));
        }
    }
    @Test void manualRequestSubmissionDoesNotCallUnavailableMl() throws Exception {
        when(transport.predict(anyString())).thenThrow(new java.net.ConnectException());
        var building=new com.fixflow.backend.location.Building();building.setCode(UUID.randomUUID().toString());building.setName("ML independent building");building=buildings.saveAndFlush(building);
        long selected=categories.findByCode("FURNITURE").orElseThrow().getId();
        mvc.perform(post("/api/maintenance-requests").header("Authorization","Bearer "+reporter).contentType("application/json").content(json.writeValueAsString(Map.of("title","A damaged chair","description","The chair has a broken leg","buildingId",building.getId(),"categoryId",selected,"suggestedPriority","HIGH")))).andExpect(status().isCreated()).andExpect(jsonPath("category.id").value(selected)).andExpect(jsonPath("suggestedPriority").value("HIGH"));
        verifyNoInteractions(transport);
    }
    @Test void serviceRoleGuardAlsoBlocksDirectInvocation(){
        var context=org.springframework.security.core.context.SecurityContextHolder.getContext();
        try {context.setAuthentication(new org.springframework.security.authentication.UsernamePasswordAuthenticationToken("1",null,List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"))));assertThrows(org.springframework.security.access.AccessDeniedException.class,()->suggestions.suggest("A leaking water pipe"));}
        finally {org.springframework.security.core.context.SecurityContextHolder.clearContext();}
    }
}
