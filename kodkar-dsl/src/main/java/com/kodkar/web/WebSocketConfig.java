package com.kodkar.web;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private static final Logger log = LoggerFactory.getLogger(WebSocketConfig.class);

    private final KodkarWebSocketHandler compileHandler;
    private final LspWebSocketHandler lspHandler;

    /**
     * Which page origins may open a socket here. Comma-separated, or {@code *} for any.
     *
     * <p>This endpoint compiles and runs arbitrary code on a forked JVM, so the origin check is the
     * only thing standing between "my playground" and "free compute for whoever embeds it". A
     * browser sends {@code Origin} on the WebSocket handshake and cannot forge it from page
     * JavaScript, so restricting this genuinely stops a third-party site from driving your server.
     * It stops nothing outside a browser -- curl sets whatever Origin it likes -- which is why
     * {@code KODKAR_MAX_CONCURRENT_RUNS} exists as the real bound.
     *
     * <p>Default is {@code *} so local development and the plain compose stack work with no
     * configuration. Set {@code KODKAR_ALLOWED_ORIGINS} to your real origin in production;
     * docker-compose.prod.yml does exactly that.
     */
    @Value("${kodkar.allowed-origins:*}")
    private String allowedOrigins;

    public WebSocketConfig(KodkarWebSocketHandler compileHandler, LspWebSocketHandler lspHandler) {
        this.compileHandler = compileHandler;
        this.lspHandler = lspHandler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        String[] origins =
                java.util.Arrays.stream(allowedOrigins.split(","))
                        .map(String::trim)
                        .filter(s -> !s.isEmpty())
                        .toArray(String[]::new);

        if (origins.length == 0) origins = new String[] {"*"};

        if (origins.length == 1 && "*".equals(origins[0])) {
            log.warn(
                    "WebSocket origin check is OPEN (*). Any website can drive this compiler."
                            + " Set KODKAR_ALLOWED_ORIGINS=https://your.domain before exposing it.");
        } else {
            log.info("WebSocket origins restricted to {}", String.join(", ", origins));
        }

        registry.addHandler(compileHandler, "/ws").setAllowedOrigins(origins);
        registry.addHandler(lspHandler, "/ws/lsp").setAllowedOrigins(origins);
    }
}
