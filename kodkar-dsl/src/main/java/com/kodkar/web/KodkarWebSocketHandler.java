package com.kodkar.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.kodkar.service.JavaRunner;
import com.kodkar.service.KodkarLanguageService;
import jakarta.annotation.PreDestroy;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * Single WebSocket endpoint at {@code /ws}:
 *
 * <ul>
 *   <li>{@code lsp} — hover/completion/didChange, synchronous.
 *   <li>{@code compile} — compile Kodkar to a target language. {@code target:"java"} (default)
 *       compiles and runs server-side; runs async so the program can block on {@code pucho()}
 *       without tying up the socket thread. While blocked, the server sends {@code prompt} messages
 *       to the client; the client replies with {@code input}. Streamed stdout flows via {@code
 *       output} messages. A final {@code compiled} message carries the full java_source and
 *       aggregated output. {@code target:"js"} only generates JavaScript source — no server-side
 *       execution — and the browser runs it in a sandboxed iframe. Responds with a single {@code
 *       compiled} message carrying {@code js_source}.
 *   <li>{@code input} — client's reply to a previous {@code prompt}, keyed by the compile id.
 * </ul>
 */
@Component
public class KodkarWebSocketHandler extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(KodkarWebSocketHandler.class);
    private static final long INPUT_TIMEOUT_SEC = 60;

    /**
     * How many user programs may be compiling/running at once, and how long a request will queue
     * for a slot before being turned away.
     *
     * <p>The scarce resource is not the thread -- virtual threads are nearly free -- it is the
     * forked JVM each run needs: ~128 MB and a core, for a few hundred milliseconds. Nothing used
     * to bound them. A load test with 1000 users pressing Run simultaneously drove this process to
     * 4 GB (the Kubernetes limit is 2 Gi, so in production the pod would have been OOMKilled,
     * dropping every connected session, not just the excess).
     *
     * <p>So runs are gated. Over the limit a user waits, and past {@link #QUEUE_TIMEOUT_SEC} they
     * get a plain "server is busy" they can act on. Shedding load deliberately beats collapsing
     * under it: the alternative is not "everyone gets served", it is "nobody does".
     */
    private static final int MAX_CONCURRENT_RUNS = resolveMaxConcurrentRuns();

    /**
     * Slot count, in order of precedence: the {@code kodkar.maxConcurrentRuns} system property, the
     * {@code KODKAR_MAX_CONCURRENT_RUNS} environment variable, then four per available core. In a
     * container {@code availableProcessors()} already honours the cgroup CPU limit, so the default
     * tracks whatever the orchestrator granted.
     *
     * <p>The env var exists so Kubernetes can set this without {@code JAVA_TOOL_OPTIONS}, which the
     * JVM propagates into every forked child -- each user program would then print "Picked up
     * JAVA_TOOL_OPTIONS: ..." on its own stdout, and that text lands in the output panel as if the
     * program had printed it.
     */
    private static int resolveMaxConcurrentRuns() {
        Integer prop = Integer.getInteger("kodkar.maxConcurrentRuns");
        if (prop != null && prop > 0) return prop;
        String env = System.getenv("KODKAR_MAX_CONCURRENT_RUNS");
        if (env != null) {
            try {
                int v = Integer.parseInt(env.trim());
                if (v > 0) return v;
            } catch (NumberFormatException ignored) {
                log.warn("Ignoring unparseable KODKAR_MAX_CONCURRENT_RUNS={}", env);
            }
        }
        return Runtime.getRuntime().availableProcessors() * 4;
    }

    private static final long QUEUE_TIMEOUT_SEC = 20;

    private final Semaphore runSlots = new Semaphore(MAX_CONCURRENT_RUNS, true);

    private final ObjectMapper mapper = new ObjectMapper();
    private final KodkarLanguageService languageService;
    // One virtual thread per compile. Each task blocks on javac and then on the
    // forked JVM, so a cached POOL of platform threads was paying for OS threads
    // that spent nearly all their life parked.
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();
    private final ConcurrentHashMap<String, BlockingQueue<String>> inputQueues =
            new ConcurrentHashMap<>();

    public KodkarWebSocketHandler(KodkarLanguageService languageService) {
        this.languageService = languageService;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        log.info("WebSocket connected: {}", session.getId());
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message)
            throws Exception {
        JsonNode msg = mapper.readTree(message.getPayload());
        String type = msg.has("type") ? msg.get("type").asText() : "";

        switch (type) {
            case "lsp" -> handleLsp(session, msg);
            case "compile" -> handleCompile(session, msg);
            case "input" -> handleInput(msg);
            default -> log.warn("Unknown message type: {}", type);
        }
    }

    private void handleLsp(WebSocketSession session, JsonNode msg) throws Exception {
        String method = msg.has("method") ? msg.get("method").asText() : "";
        ObjectNode response = mapper.createObjectNode();
        response.put("type", "lsp");
        response.put("id", msg.has("id") ? msg.get("id").asText() : "");

        switch (method) {
            case "textDocument/hover" -> {
                String word = msg.has("word") ? msg.get("word").asText() : "";
                response.set("result", mapper.valueToTree(languageService.hover(word)));
            }
            case "textDocument/completion" -> {
                String prefix = msg.has("prefix") ? msg.get("prefix").asText() : "";
                response.set("result", mapper.valueToTree(languageService.complete(prefix)));
            }
            case "textDocument/didChange" -> {
                String source = msg.has("text") ? msg.get("text").asText() : "";
                response.put("method", "textDocument/publishDiagnostics");
                response.set("result", mapper.valueToTree(languageService.validate(source)));
            }
        }

        sendJson(session, response);
    }

    private void handleCompile(WebSocketSession session, JsonNode msg) {
        String id = msg.has("id") ? msg.get("id").asText() : "";
        String source = msg.has("source") ? msg.get("source").asText() : "";
        String target = msg.has("target") ? msg.get("target").asText() : "java";

        if ("js".equals(target)) {
            handleJsCompile(session, id, source);
            return;
        }

        boolean hasPreloadedStdin = msg.has("stdin");
        String stdin = hasPreloadedStdin ? msg.get("stdin").asText() : "";

        BlockingQueue<String> queue = new LinkedBlockingQueue<>();
        inputQueues.put(id, queue);
        if (hasPreloadedStdin && !stdin.isEmpty()) {
            for (String line : stdin.split("\n", -1)) queue.offer(line);
        }

        executor.submit(
                () -> {
                    boolean acquired = false;
                    try {
                        acquired = runSlots.tryAcquire(QUEUE_TIMEOUT_SEC, TimeUnit.SECONDS);
                        if (!acquired) {
                            log.warn(
                                    "Run rejected -- {} slots all busy for {}s",
                                    MAX_CONCURRENT_RUNS,
                                    QUEUE_TIMEOUT_SEC);
                            ObjectNode busy = mapper.createObjectNode();
                            busy.put("type", "compiled");
                            busy.put("id", id);
                            busy.put("success", false);
                            busy.put(
                                    "error",
                                    "Server abhi bahut busy hai -- thodi der baad try karein."
                                            + " (Server is busy right now, please try again shortly.)");
                            sendJson(session, busy);
                            return;
                        }

                        JavaRunner.IoBridge bridge =
                                new JavaRunner.IoBridge() {
                                    @Override
                                    public void onOutput(String chunk) {
                                        ObjectNode n = mapper.createObjectNode();
                                        n.put("type", "output");
                                        n.put("id", id);
                                        n.put("chunk", chunk);
                                        sendJson(session, n);
                                    }

                                    @Override
                                    public String awaitInput() {
                                        if (hasPreloadedStdin) {
                                            String v = queue.poll();
                                            return v == null ? "" : v;
                                        }
                                        ObjectNode n = mapper.createObjectNode();
                                        n.put("type", "prompt");
                                        n.put("id", id);
                                        sendJson(session, n);
                                        try {
                                            String v =
                                                    queue.poll(INPUT_TIMEOUT_SEC, TimeUnit.SECONDS);
                                            return v == null ? "" : v;
                                        } catch (InterruptedException e) {
                                            Thread.currentThread().interrupt();
                                            return "";
                                        }
                                    }
                                };

                        var result = languageService.compileToJavaInteractive(source, bridge);
                        ObjectNode done = mapper.createObjectNode();
                        done.put("type", "compiled");
                        done.put("id", id);
                        done.put("java_source", result.javaSource());
                        done.put("output", result.output());
                        done.put("success", result.error() == null);
                        if (result.error() != null) done.put("error", result.error());
                        sendJson(session, done);
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    } catch (Exception e) {
                        ObjectNode err = mapper.createObjectNode();
                        err.put("type", "compiled");
                        err.put("id", id);
                        err.put("success", false);
                        err.put("error", e.getMessage() == null ? e.toString() : e.getMessage());
                        sendJson(session, err);
                    } finally {
                        if (acquired) runSlots.release();
                        inputQueues.remove(id);
                    }
                });
    }

    private void handleJsCompile(WebSocketSession session, String id, String source) {
        ObjectNode done = mapper.createObjectNode();
        done.put("type", "compiled");
        done.put("id", id);
        try {
            String js = languageService.generateJs(source);
            done.put("js_source", js);
            done.put("success", true);
        } catch (Exception e) {
            done.put("success", false);
            done.put("error", e.getMessage() == null ? e.toString() : e.getMessage());
        }
        sendJson(session, done);
    }

    private void handleInput(JsonNode msg) {
        String id = msg.has("id") ? msg.get("id").asText() : "";
        String value = msg.has("value") ? msg.get("value").asText() : "";
        BlockingQueue<String> q = inputQueues.get(id);
        if (q != null) q.offer(value);
    }

    private void sendJson(WebSocketSession session, Object payload) {
        try {
            String json = mapper.writeValueAsString(payload);
            synchronized (session) {
                if (session.isOpen()) session.sendMessage(new TextMessage(json));
            }
        } catch (Exception e) {
            log.warn("Failed to send message on {}: {}", session.getId(), e.getMessage());
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        log.info("WebSocket closed: {} ({})", session.getId(), status);
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) {
        log.error("WebSocket error: {}", session.getId(), exception);
    }

    @PreDestroy
    public void shutdown() {
        executor.shutdownNow();
    }
}
