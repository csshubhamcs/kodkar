package com.kodkar.ide;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.InputStream;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.eclipse.lsp4j.*;
import org.eclipse.xtext.ide.server.Document;
import org.eclipse.xtext.ide.server.hover.HoverService;
import org.eclipse.xtext.ide.server.hover.IHoverService;
import org.eclipse.xtext.resource.XtextResource;
import org.eclipse.xtext.util.CancelIndicator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Custom hover that provides keyword documentation from kodkar-lang-config.json. Falls back to
 * Xtext's default hover for non-keyword elements.
 */
public class KodkarHoverService extends HoverService {

    private static final Logger log = LoggerFactory.getLogger(KodkarHoverService.class);
    private static final Map<String, JsonNode> keywordHovers = new ConcurrentHashMap<>();
    private static boolean loaded = false;

    private static synchronized void ensureLoaded() {
        if (loaded) return;
        try (InputStream is =
                KodkarHoverService.class
                        .getClassLoader()
                        .getResourceAsStream("kodkar-lang-config.json")) {
            if (is != null) {
                JsonNode config = new ObjectMapper().readTree(is);
                JsonNode keywords = config.get("keywords");
                if (keywords != null) {
                    var fields = keywords.fields();
                    while (fields.hasNext()) {
                        var entry = fields.next();
                        JsonNode hover = entry.getValue().get("hover");
                        if (hover != null) {
                            keywordHovers.put(entry.getKey(), hover);
                        }
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Failed to load kodkar-lang-config.json for hover: {}", e.getMessage());
        }
        loaded = true;
    }

    @Override
    public Hover hover(
            Document document,
            XtextResource resource,
            HoverParams params,
            CancelIndicator cancelIndicator) {
        ensureLoaded();

        int line = params.getPosition().getLine();
        int character = params.getPosition().getCharacter();
        String text = document.getContents();
        String[] lines = text.split("\n", -1);

        if (line < lines.length) {
            String lineText = lines[line];
            int[] wordBounds = findWordBounds(lineText, character);

            if (wordBounds != null) {
                String word = lineText.substring(wordBounds[0], wordBounds[1]);
                if (keywordHovers.containsKey(word)) {
                    String md = formatHoverMarkdown(keywordHovers.get(word));
                    return new Hover(
                            new MarkupContent(MarkupKind.MARKDOWN, md),
                            new Range(
                                    new Position(line, wordBounds[0]),
                                    new Position(line, wordBounds[1])));
                }
            }
        }

        // Fall back to Xtext's default hover (cross-references, etc.)
        try {
            return super.hover(document, resource, params, cancelIndicator);
        } catch (Exception e) {
            // Position may be out of bounds if document is empty/stale
            return IHoverService.EMPTY_HOVER;
        }
    }

    /** Returns [start, end] indices of the word at the given character position, or null. */
    private int[] findWordBounds(String line, int character) {
        if (character > line.length()) character = line.length();
        int start = character;
        while (start > 0 && Character.isLetterOrDigit(line.charAt(start - 1))) start--;
        int end = character;
        while (end < line.length() && Character.isLetterOrDigit(line.charAt(end))) end++;
        if (start == end) return null;
        return new int[] {start, end};
    }

    private String formatHoverMarkdown(JsonNode hover) {
        StringBuilder sb = new StringBuilder();
        if (hover.has("syntax")) {
            sb.append("**Syntax:** `").append(hover.get("syntax").asText()).append("`\n\n");
        }
        if (hover.has("title")) {
            String title = hover.get("title").asText();
            int dashIdx = title.indexOf("--");
            if (dashIdx >= 0) title = title.substring(dashIdx + 2).trim();
            sb.append("**").append(title).append("**\n\n");
        }
        if (hover.has("description")) {
            sb.append(hover.get("description").asText());
        }
        return sb.toString();
    }
}
