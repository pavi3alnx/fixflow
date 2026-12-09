package com.fixflow.backend.ml;

import java.net.URI;
import java.net.http.*;
import java.nio.ByteBuffer;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
public class MlTransport {
    private final HttpClient client;
    private final URI endpoint;
    private final String token;
    private final Duration timeout;
    private final ObjectMapper json;
    public MlTransport(ObjectMapper json,@Value("${fixflow.ml.url:http://127.0.0.1:8090}") String url,
            @Value("${fixflow.ml.token:}") String token,@Value("${fixflow.ml.connect-ms:500}") int connect,
            @Value("${fixflow.ml.timeout-ms:1500}") int timeout){
        this.json=json;this.token=token;
        endpoint=URI.create(url+"/predict");
        if(!List.of("http","https").contains(endpoint.getScheme()) || endpoint.getUserInfo()!=null || endpoint.getHost()==null)
            throw new IllegalArgumentException("Invalid internal ML configuration");
        this.timeout=Duration.ofMillis(Math.clamp(timeout,100,5000));
        client=HttpClient.newBuilder().connectTimeout(Duration.ofMillis(Math.clamp(connect,100,2000))).followRedirects(HttpClient.Redirect.NEVER).build();
    }
    public String predict(String description) throws Exception {
        if(token.length()<32) throw new IllegalStateException("ML authentication unavailable");
        var request=HttpRequest.newBuilder(endpoint).timeout(timeout).header("Content-Type","application/json")
            .header("X-ML-Token",token).POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(java.util.Map.of("description",description)))).build();
        var pending=client.sendAsync(request,ignored->new BoundedBody());
        HttpResponse<byte[]> response;
        try {response=pending.get(timeout.toMillis(),TimeUnit.MILLISECONDS);}
        finally {if(!pending.isDone()) pending.cancel(true);}
        if(response.statusCode()!=200) throw new IllegalStateException("Inference unavailable");
        return new String(response.body(),java.nio.charset.StandardCharsets.UTF_8);
    }
    private static final class BoundedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final CompletableFuture<byte[]> result=new CompletableFuture<>();
        private final java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
        private Flow.Subscription subscription;
        public CompletionStage<byte[]> getBody(){return result;}
        public void onSubscribe(Flow.Subscription value){subscription=value;value.request(1);}
        public void onNext(List<ByteBuffer> buffers){
            for(var buffer:buffers){
                if(bytes.size()+buffer.remaining()>8192){subscription.cancel();result.completeExceptionally(new IllegalStateException("Invalid inference response"));return;}
                byte[] chunk=new byte[buffer.remaining()];buffer.get(chunk);bytes.writeBytes(chunk);
            }
            subscription.request(1);
        }
        public void onError(Throwable error){result.completeExceptionally(error);}
        public void onComplete(){result.complete(bytes.toByteArray());}
    }
}
