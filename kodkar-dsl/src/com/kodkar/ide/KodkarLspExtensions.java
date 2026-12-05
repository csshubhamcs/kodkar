package com.kodkar.ide;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.kodkar.ide.KodkarCompletion.Item;
import com.kodkar.ide.KodkarInlayHints.Hint;
import com.kodkar.ide.KodkarSignatureHelp.Signature;
import com.kodkar.kodkar.Program;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Per-session LSP request interceptor. Handles {@code textDocument/semanticTokens/full}, {@code
 * textDocument/inlayHint}, {@code textDocument/signatureHelp}, and {@code textDocument/completion}
 * locally instead of routing through Xtext's LanguageServer. This started as a workaround -- Xtext
 * 2.34 shipped none of them -- and stayed after the 2.44 upgrade because these are the
 * Kodkar-specific versions: inlay hints come from Kodkar's own {@code TypeInference} pass, and the
 * token legend must match the one the frontend registers. Xtext 2.43+ does now provide generic
 * {@code semanticTokensFull} and {@code signatureHelp}; swapping to them is a deliberate refactor,
 * not a free upgrade.
 *
 * <p>Everything else is returned as null, signalling the WebSocket handler to forward the message
 * to Xtext as normal. Document open/change/close notifications are tracked locally (so our services
 * see the latest source) AND forwarded, so Xtext's diagnostics/hover keep working.
 */
public final class KodkarLspExtensions {

    private static final Logger log = LoggerFactory.getLogger(KodkarLspExtensions.class);
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final KodkarParser parser;
    private final Map<String, String> openDocs = new ConcurrentHashMap<>();

    public KodkarLspExtensions(KodkarParser parser) {
        this.parser = parser;
    }

    /**
     * @return a JSON-RPC response string to send back to the client, or null if the message should
     *     be forwarded to Xtext's LSP as usual.
     */
    public String intercept(String rawJson) {
        try {
            JsonNode msg = MAPPER.readTree(rawJson);
            String method = msg.path("method").asText(null);
            if (method == null) return null;

            switch (method) {
                case "textDocument/didOpen":
                    trackOpen(msg.path("params"));
                    return null;
                case "textDocument/didChange":
                    trackChange(msg.path("params"));
                    return null;
                case "textDocument/didClose":
                    trackClose(msg.path("params"));
                    return null;
                case "textDocument/semanticTokens/full":
                    return handleSemanticTokens(msg);
                case "textDocument/inlayHint":
                    return handleInlayHints(msg);
                case "textDocument/signatureHelp":
                    return handleSignatureHelp(msg);
                case "textDocument/completion":
                    return handleCompletion(msg);
                default:
                    return null;
            }
        } catch (Exception e) {
            log.warn("LSP extension intercept failed for message: {}", e.getMessage());
            return null;
        }
    }

    // ──────────────────────────────────────────────────────────────────────
    // Document tracking (notifications — we forward after recording)

    private void trackOpen(JsonNode params) {
        String uri = params.path("textDocument").path("uri").asText(null);
        String text = params.path("textDocument").path("text").asText("");
        if (uri != null) openDocs.put(uri, text);
    }

    private void trackChange(JsonNode params) {
        String uri = params.path("textDocument").path("uri").asText(null);
        JsonNode changes = params.path("contentChanges");
        if (uri == null || !changes.isArray() || changes.size() == 0) return;
        // Monaco sends full-text sync: last change's "text" is the complete document.
        String text = changes.get(changes.size() - 1).path("text").asText("");
        openDocs.put(uri, text);
    }

    private void trackClose(JsonNode params) {
        String uri = params.path("textDocument").path("uri").asText(null);
        if (uri != null) openDocs.remove(uri);
    }

    // ──────────────────────────────────────────────────────────────────────
    // Request handlers (return response JSON)

    private String handleSemanticTokens(JsonNode msg) throws Exception {
        String uri = msg.path("params").path("textDocument").path("uri").asText(null);
        String source = openDocs.getOrDefault(uri, "");
        int[] data = KodkarSemanticTokens.compute(source);
        ObjectNode result = MAPPER.createObjectNode();
        ArrayNode arr = result.putArray("data");
        for (int v : data) arr.add(v);
        return respond(msg.path("id"), result);
    }

    private String handleInlayHints(JsonNode msg) throws Exception {
        String uri = msg.path("params").path("textDocument").path("uri").asText(null);
        String source = openDocs.getOrDefault(uri, "");
        Program program = parser.parse(source);

        ArrayNode result = MAPPER.createArrayNode();
        for (Hint h : KodkarInlayHints.compute(source, program)) {
            ObjectNode node = result.addObject();
            ObjectNode pos = node.putObject("position");
            pos.put("line", h.line).put("character", h.character);
            node.put("label", h.label);
            node.put("kind", 1); // Type
            node.put("paddingLeft", false);
            node.put("paddingRight", true);
        }
        return respond(msg.path("id"), result);
    }

    private String handleSignatureHelp(JsonNode msg) throws Exception {
        String uri = msg.path("params").path("textDocument").path("uri").asText(null);
        String source = openDocs.getOrDefault(uri, "");
        int line = msg.path("params").path("position").path("line").asInt();
        int character = msg.path("params").path("position").path("character").asInt();

        Signature sig = KodkarSignatureHelp.compute(source, line, character);
        if (sig == null) return respond(msg.path("id"), MAPPER.nullNode());

        ObjectNode result = MAPPER.createObjectNode();
        ArrayNode signatures = result.putArray("signatures");
        ObjectNode s = signatures.addObject();
        s.put("label", sig.label);
        ArrayNode params = s.putArray("parameters");
        for (String p : sig.parameters) params.addObject().put("label", p);
        result.put("activeSignature", 0);
        result.put("activeParameter", sig.activeParameter);
        return respond(msg.path("id"), result);
    }

    private String handleCompletion(JsonNode msg) throws Exception {
        String uri = msg.path("params").path("textDocument").path("uri").asText(null);
        String source = openDocs.getOrDefault(uri, "");

        ArrayNode items = MAPPER.createArrayNode();
        for (Item it : KodkarCompletion.compute(source)) {
            ObjectNode node = items.addObject();
            node.put("label", it.label);
            node.put("kind", it.kind);
            node.put("insertText", it.insertText);
            node.put("insertTextFormat", it.insertTextFormat);
            if (it.detail != null) node.put("detail", it.detail);
        }
        ObjectNode result = MAPPER.createObjectNode();
        result.put("isIncomplete", false);
        result.set("items", items);
        return respond(msg.path("id"), result);
    }

    // ──────────────────────────────────────────────────────────────────────

    private String respond(JsonNode id, JsonNode result) throws Exception {
        ObjectNode response = MAPPER.createObjectNode();
        response.put("jsonrpc", "2.0");
        response.set("id", id);
        response.set("result", result);
        return MAPPER.writeValueAsString(response);
    }
}
