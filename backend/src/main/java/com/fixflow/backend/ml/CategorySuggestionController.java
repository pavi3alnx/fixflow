package com.fixflow.backend.ml;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/ml/category-suggestion")
@PreAuthorize("hasRole('REPORTER')")
public class CategorySuggestionController {
    public record Input(@NotBlank @Size(min=10,max=10000) String description) {
        public Input { description=description==null?null:description.strip(); }
        @Override public String toString(){return "SuggestionInput[redacted]";}
    }
    private final CategorySuggestionService service;
    public CategorySuggestionController(CategorySuggestionService service){this.service=service;}
    @PostMapping public CategorySuggestionService.Suggestion suggest(@Valid @RequestBody Input input){return service.suggest(input.description());}
}
