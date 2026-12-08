package com.fixflow.backend;

import com.fixflow.backend.identity.*;
import com.fixflow.backend.location.*;
import com.fixflow.backend.category.*;
import com.fixflow.backend.security.JwtTokens;
import java.net.*;
import java.net.http.*;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

/** Explicit opt-in smoke: -Dtest=MlLiveSmokeIT; excluded from Java-only CI. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties="fixflow.ml.enabled=true")
@ActiveProfiles("test")
class MlLiveSmokeIT {
    record Runtime(Process process,String url,String token){}
    static final Runtime ML=startMl();
    static final TestDatabase DB=database();
    static TestDatabase database(){try{return new TestDatabase();}catch(Exception e){ML.process().destroy();throw new ExceptionInInitializerError(e);}}
    static Runtime startMl(){
        try {
            int port;try(var socket=new java.net.ServerSocket(0)){port=socket.getLocalPort();}
            var root=Path.of("../ml-service").toAbsolutePath().normalize();
            var python=root.resolve(System.getProperty("os.name").startsWith("Windows")?".venv/Scripts/python.exe":".venv/bin/python");
            String token=UUID.randomUUID().toString()+UUID.randomUUID();
            var builder=new ProcessBuilder(python.toString(),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",String.valueOf(port),"--no-access-log").directory(root.toFile()).redirectOutput(ProcessBuilder.Redirect.DISCARD).redirectError(ProcessBuilder.Redirect.DISCARD);
            builder.environment().put("ML_SERVICE_TOKEN",token);
            var process=builder.start();var client=HttpClient.newHttpClient();String url="http://127.0.0.1:"+port;
            for(int attempt=0;attempt<100;attempt++){
                try {if(client.send(HttpRequest.newBuilder(URI.create(url+"/ready")).timeout(Duration.ofSeconds(1)).build(),HttpResponse.BodyHandlers.discarding()).statusCode()==200)return new Runtime(process,url,token);}catch(Exception ignored){}
                Thread.sleep(200);
            }
            process.destroy();throw new IllegalStateException("Disposable ML runtime failed readiness");
        }catch(Exception e){throw new ExceptionInInitializerError(e);}
    }
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r){r.add("spring.datasource.url",()->DB.url);r.add("spring.datasource.username",()->DB.username);r.add("spring.datasource.password",()->DB.password);r.add("fixflow.ml.url",ML::url);r.add("fixflow.ml.token",ML::token);r.add("fixflow.ml.timeout-ms",()->3000);}
    @AfterAll static void cleanup() throws Exception {ML.process().destroy();if(!ML.process().waitFor(5,java.util.concurrent.TimeUnit.SECONDS))ML.process().destroyForcibly();}
    @LocalServerPort int port;
    @Autowired UserRepository users;@Autowired RoleRepository roles;@Autowired BuildingRepository buildings;@Autowired CategoryRepository categories;@Autowired JwtTokens tokens;@Autowired ObjectMapper json;
    @MockitoBean JavaMailSender sender;
    @Test void realPythonSpringHttpPredictionAndOfflineManualSubmission() throws Exception {
        var user=new User();user.setFullName("Disposable ML reporter");user.setEmail(UUID.randomUUID()+"@example.invalid");user.setStudentStaffId(UUID.randomUUID().toString());user.setDepartment("Test");user.setPasswordHash("test-only-unused");user.setRole(roles.findByName("REPORTER").orElseThrow());user.setEnabled(true);user.setEmailVerified(true);String jwt=tokens.issue(users.saveAndFlush(user)).accessToken();
        var client=HttpClient.newHttpClient();String root="http://127.0.0.1:"+port;
        var body=Map.of("description","Water is leaking from the bathroom sink pipe beneath the basin.");
        var live=send(client,root+"/api/ml/category-suggestion",jwt,body);
        assertEquals(200,live.statusCode());var prediction=json.readTree(live.body());
        assertEquals("AVAILABLE",prediction.get("status").asText());assertEquals("PLUMBING",prediction.get("categoryCode").asText());assertEquals(categories.findByCode("PLUMBING").orElseThrow().getId().longValue(),prediction.get("categoryId").asLong());assertTrue(prediction.get("confidence").asDouble()>0);assertTrue(prediction.get("modelVersion").asText().startsWith("ff13-v1-"));
        ML.process().destroy();assertTrue(ML.process().waitFor(5,java.util.concurrent.TimeUnit.SECONDS));
        assertEquals("UNAVAILABLE",json.readTree(send(client,root+"/api/ml/category-suggestion",jwt,body).body()).get("status").asText());
        var building=new Building();building.setCode(UUID.randomUUID().toString());building.setName("Disposable smoke building");building=buildings.saveAndFlush(building);
        var manual=send(client,root+"/api/maintenance-requests",jwt,Map.of("title","Leaking sink","description",body.get("description"),"buildingId",building.getId(),"categoryId",categories.findByCode("PLUMBING").orElseThrow().getId(),"suggestedPriority","MEDIUM"));
        assertEquals(201,manual.statusCode());assertEquals("PLUMBING",json.readTree(manual.body()).get("category").get("code").asText());
    }
    HttpResponse<String> send(HttpClient client,String url,String token,Object body) throws Exception {return client.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10)).header("Authorization","Bearer "+token).header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build(),HttpResponse.BodyHandlers.ofString());}
}
