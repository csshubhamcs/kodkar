package com.kodkar.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

@Component
public class KodkarConfigLoader {

    private JsonNode config;
    private final ObjectMapper mapper = new ObjectMapper();

    @PostConstruct
    public void load() throws IOException {
        var resource = new ClassPathResource("kodkar-lang-config.json");
        config = mapper.readTree(resource.getInputStream());
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> getHover(String keyword) {
        JsonNode keywords = config.get("keywords");
        if (keywords != null && keywords.has(keyword)) {
            JsonNode kw = keywords.get(keyword);
            if (kw.has("hover")) {
                return mapper.convertValue(kw.get("hover"), Map.class);
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> getCompletions(String prefix) {
        List<Map<String, Object>> results = new ArrayList<>();
        JsonNode keywords = config.get("keywords");
        if (keywords != null) {
            var fields = keywords.fields();
            while (fields.hasNext()) {
                var entry = fields.next();
                if (entry.getKey().startsWith(prefix)) {
                    JsonNode kw = entry.getValue();
                    if (kw.has("autocomplete")) {
                        results.add(mapper.convertValue(kw.get("autocomplete"), Map.class));
                    }
                }
            }
        }
        return results;
    }
}
