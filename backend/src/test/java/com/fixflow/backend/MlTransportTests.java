package com.fixflow.backend;
import com.fixflow.backend.ml.MlTransport;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;
class MlTransportTests {
    HttpServer server;String url;AtomicReference<String> response=new AtomicReference<>("{\"categoryCode\":\"PLUMBING\",\"confidence\":0.7,\"modelVersion\":\"v1\"}");
    @BeforeEach void start() throws Exception {server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);server.createContext("/predict",exchange->{try {if(response.get().equals("slow"))Thread.sleep(700);byte[] body=response.get().getBytes(StandardCharsets.UTF_8);exchange.sendResponseHeaders(200,body.length);exchange.getResponseBody().write(body);}catch(Exception ignored){}finally{exchange.close();}});server.start();url="http://127.0.0.1:"+server.getAddress().getPort();}
    @AfterEach void stop(){server.stop(0);}
    MlTransport client(int timeout){return new MlTransport(new ObjectMapper(),url,"test-only-token-12345678901234567890",100,timeout);}
    @Test void receivesActualHttpResponse() throws Exception {assertEquals(response.get(),client(1000).predict("A leaking water pipe"));}
    @Test void responseSizeIsBounded(){response.set("x".repeat(9000));assertThrows(Exception.class,()->client(1000).predict("A leaking water pipe"));}
    @Test void slowInferenceIsBounded(){response.set("slow");long start=System.nanoTime();assertThrows(Exception.class,()->client(100).predict("A leaking water pipe"));assertTrue((System.nanoTime()-start)/1000000<650);}
    @Test void missingCredentialsFailClosed(){assertThrows(IllegalStateException.class,()->new MlTransport(new ObjectMapper(),url,"",100,100).predict("A leaking water pipe"));}
}
