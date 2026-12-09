package com.fixflow.backend.ml;

import com.fixflow.backend.category.CategoryRepository;
import java.util.Set;
import java.util.concurrent.Semaphore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Service
@PreAuthorize("hasRole('REPORTER')")
public class CategorySuggestionService {
    public record Suggestion(String status,Long categoryId,String categoryCode,String categoryName,Double confidence,String modelVersion) {
        static Suggestion unavailable(String status){return new Suggestion(status,null,null,null,null,null);}
    }
    private static final Set<String> LABELS=Set.of("ELECTRICAL","PLUMBING","HVAC","FURNITURE","NETWORK","CLEANING","OTHER");
    private final MlTransport transport;
    private final CategoryRepository categories;
    private final ObjectMapper json;
    private final boolean enabled;
    private final Semaphore slots=new Semaphore(4);
    public CategorySuggestionService(MlTransport transport,CategoryRepository categories,ObjectMapper json,@Value("${fixflow.ml.enabled:false}") boolean enabled){this.transport=transport;this.categories=categories;this.json=json;this.enabled=enabled;}
    public Suggestion suggest(String description){
        if(!enabled || !slots.tryAcquire()) return Suggestion.unavailable("UNAVAILABLE");
        try {
            var node=json.readTree(transport.predict(description));
            if(!node.isObject() || !node.path("categoryCode").isString() || !node.path("confidence").isNumber() || !node.path("modelVersion").isString()) return Suggestion.unavailable("UNAVAILABLE");
            String code=node.get("categoryCode").asText(),version=node.get("modelVersion").asText();double confidence=node.get("confidence").asDouble();
            if(!LABELS.contains(code)||!Double.isFinite(confidence)||confidence<0||confidence>1||!version.matches("[A-Za-z0-9._-]{1,64}")) return Suggestion.unavailable("UNAVAILABLE");
            var category=categories.findByCode(code).filter(c->c.isActive());
            if(category.isEmpty()) return Suggestion.unavailable("NO_SUGGESTION");
            // Display policy for an advisory seven-class model, not a calibrated correctness threshold.
            if(confidence<0.30) return new Suggestion("LOW_CONFIDENCE",null,null,null,confidence,version);
            var c=category.get();return new Suggestion("AVAILABLE",c.getId(),c.getCode(),c.getName(),confidence,version);
        } catch(InterruptedException e){Thread.currentThread().interrupt();return Suggestion.unavailable("UNAVAILABLE");}
        catch(Exception e){return Suggestion.unavailable("UNAVAILABLE");}
        finally {slots.release();}
    }
}
