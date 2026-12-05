package com.kodkar.ide;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * LSP completion items: keyword snippets from {@code kodkar-lang-config.json} plus user-defined
 * {@code kaam} functions scanned out of the current source. Ranked with user functions first so
 * they float to the top of Monaco's suggestion list when names collide.
 */
public final class KodkarCompletion {

    private KodkarCompletion() {}

    private static final Logger log = LoggerFactory.getLogger(KodkarCompletion.class);
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static volatile List<Item> cachedKeywordItems;

    public static final class Item {
        public final String label;
        public final String insertText;
        public final String detail;
        public final int kind;
        public final int insertTextFormat; // 1=plaintext, 2=snippet

        Item(String label, String insertText, String detail, int kind, int insertTextFormat) {
            this.label = label;
            this.insertText = insertText;
            this.detail = detail;
            this.kind = kind;
            this.insertTextFormat = insertTextFormat;
        }
    }

    private static List<Item> loadKeywordItems() {
        if (cachedKeywordItems != null) return cachedKeywordItems;
        List<Item> items = new ArrayList<>();
        try (InputStream is =
                KodkarCompletion.class
                        .getClassLoader()
                        .getResourceAsStream("kodkar-lang-config.json")) {
            if (is != null) {
                JsonNode config = MAPPER.readTree(is);
                JsonNode keywords = config.get("keywords");
                if (keywords != null) {
                    var fields = keywords.fields();
                    while (fields.hasNext()) {
                        var entry = fields.next();
                        JsonNode ac = entry.getValue().get("autocomplete");
                        if (ac == null) continue;
                        String label = ac.has("label") ? ac.get("label").asText() : entry.getKey();
                        String insertText =
                                ac.has("insertText") ? ac.get("insertText").asText() : label;
                        String detail = ac.has("detail") ? ac.get("detail").asText() : null;
                        String kindStr = ac.has("kind") ? ac.get("kind").asText() : "keyword";
                        int format = insertText.contains("$") ? 2 : 1;
                        items.add(new Item(label, insertText, detail, mapKind(kindStr), format));
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Failed to load kodkar-lang-config.json for completion: {}", e.getMessage());
        }
        cachedKeywordItems = items;
        return items;
    }

    private static int mapKind(String s) {
        return switch (s) {
            case "function" -> 3;
            case "variable" -> 6;
            case "snippet" -> 15;
            default -> 14; // keyword
        };
    }

    private static final Pattern KAAM_DEF =
            Pattern.compile("\\bkaam\\s+([a-zA-Z_]\\w*)\\s*\\(([^)]*)\\)");

    public static List<Item> compute(String source) {
        List<Item> all = new ArrayList<>();

        if (source != null) {
            Set<String> seen = new HashSet<>();
            Matcher m = KAAM_DEF.matcher(source);
            while (m.find()) {
                String name = m.group(1);
                if (!seen.add(name)) continue;
                List<String> params = splitParams(m.group(2));
                String snippet = buildSnippet(name, params);
                String detail =
                        params.isEmpty()
                                ? "User function ()"
                                : "User function (" + String.join(", ", params) + ")";
                all.add(new Item(name, snippet, detail, 3, 2));
            }
        }

        all.addAll(loadKeywordItems());
        return all;
    }

    private static String buildSnippet(String name, List<String> params) {
        StringBuilder b = new StringBuilder(name).append("(");
        for (int i = 0; i < params.size(); i++) {
            if (i > 0) b.append(", ");
            b.append("${").append(i + 1).append(":").append(params.get(i)).append("}");
        }
        return b.append(")").toString();
    }

    private static List<String> splitParams(String raw) {
        List<String> out = new ArrayList<>();
        if (raw == null) return out;
        for (String s : raw.split(",")) {
            String t = s.trim();
            if (!t.isEmpty()) out.add(t);
        }
        return out;
    }
}
