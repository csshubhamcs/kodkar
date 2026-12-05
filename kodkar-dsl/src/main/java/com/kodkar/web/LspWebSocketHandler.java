package com.kodkar.web;

import com.google.inject.Guice;
import com.google.inject.Injector;
import com.kodkar.ide.KodkarIdeSetup;
import com.kodkar.ide.KodkarLspExtensions;
import com.kodkar.ide.KodkarParser;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.eclipse.lsp4j.jsonrpc.Launcher;
import org.eclipse.lsp4j.services.LanguageClient;
import org.eclipse.xtext.ide.server.LanguageServerImpl;
import org.eclipse.xtext.ide.server.ServerModule;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * Bridges WebSocket to Xtext's LanguageServerImpl via LSP4J JSON-RPC. Each WebSocket connection
 * gets its own LanguageServer instance.
 */
@Component
public class LspWebSocketHandler extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(LspWebSocketHandler.class);
    private final ConcurrentHashMap<String, LspSession> sessions = new ConcurrentHashMap<>();
    private static volatile boolean languageRegistered = false;

    @Autowired private KodkarParser kodkarParser;

    private static class LspSession {
        final ClientToServerStream clientToServerIn;
        final LanguageServerImpl languageServer;
        final Future<Void> listenerFuture;
        final KodkarLspExtensions extensions;

        LspSession(
                ClientToServerStream in,
                LanguageServerImpl ls,
                Future<Void> future,
                KodkarLspExtensions extensions) {
            this.clientToServerIn = in;
            this.languageServer = ls;
            this.listenerFuture = future;
            this.extensions = extensions;
        }
    }

    /** Register Kodkar language once so IResourceServiceProvider can find it. */
    private static synchronized void ensureLanguageRegistered() {
        if (languageRegistered) return;
        new KodkarIdeSetup().createInjectorAndDoEMFRegistration();
        languageRegistered = true;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        log.info("LSP WebSocket connected: {}", session.getId());

        ensureLanguageRegistered();

        ClientToServerStream clientToServerIn = new ClientToServerStream();

        Injector serverInjector = Guice.createInjector(new ServerModule());
        LanguageServerImpl languageServer = serverInjector.getInstance(LanguageServerImpl.class);

        OutputStream serverToClientOut = new WebSocketOutputStream(session);

        Launcher<LanguageClient> launcher =
                Launcher.createLauncher(
                        languageServer, LanguageClient.class, clientToServerIn, serverToClientOut);

        languageServer.connect(launcher.getRemoteProxy());

        Future<Void> future = launcher.startListening();

        sessions.put(
                session.getId(),
                new LspSession(
                        clientToServerIn,
                        languageServer,
                        future,
                        new KodkarLspExtensions(kodkarParser)));

        log.info("LSP server initialized for session: {}", session.getId());
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message)
            throws Exception {
        LspSession lspSession = sessions.get(session.getId());
        if (lspSession == null) return;

        String payload = message.getPayload();

        // Kodkar-specific LSP extensions (formatting / semantic tokens / inlay hints /
        // signatureHelp) are handled here directly — see KodkarLspExtensions for why. For
        // didOpen/didChange/didClose the interceptor records state and returns null so the
        // notification still reaches Xtext.
        String intercepted = lspSession.extensions.intercept(payload);
        if (intercepted != null) {
            synchronized (session) {
                if (session.isOpen()) session.sendMessage(new TextMessage(intercepted));
            }
            return;
        }

        byte[] body = payload.getBytes(StandardCharsets.UTF_8);
        lspSession.clientToServerIn.offer(
                ("Content-Length: " + body.length + "\r\n\r\n")
                        .getBytes(StandardCharsets.US_ASCII));
        lspSession.clientToServerIn.offer(body);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        log.info("LSP WebSocket closed: {} ({})", session.getId(), status);
        LspSession lspSession = sessions.remove(session.getId());
        if (lspSession != null) {
            lspSession.clientToServerIn.close();
            lspSession.listenerFuture.cancel(true);
        }
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) {
        log.error("LSP WebSocket error: {}", session.getId(), exception);
    }

    /**
     * The client→server half of the LSP pipe.
     *
     * <p>This used to be a {@link PipedInputStream}/{@link PipedOutputStream} pair, and that was a
     * bug. {@code PipedInputStream} remembers the <em>thread</em> that last wrote to it and throws
     * {@code IOException: Write end dead} once that thread is gone. The writer here is whichever
     * servlet-container thread happened to deliver the WebSocket frame — a pooled thread the
     * container is free to retire at any moment. So the reader died shortly after {@code
     * initialize}, and every later request (hover, and the {@code didChange} that drives
     * diagnostics) went into a stream nobody was reading. No error reached the browser; the editor
     * just quietly fell back to its static keyword data.
     *
     * <p>A queue has no opinion about which thread fills it, which is the entire fix.
     */
    static final class ClientToServerStream extends InputStream {
        private static final byte[] EOF = new byte[0];

        private final BlockingQueue<byte[]> chunks = new LinkedBlockingQueue<>();
        private volatile boolean closed = false;
        private byte[] current;
        private int pos;

        /** Hand a chunk to the reader. Safe from any thread. */
        void offer(byte[] chunk) {
            if (!closed) chunks.offer(chunk);
        }

        @Override
        public int read() throws IOException {
            return advance() ? current[pos++] & 0xFF : -1;
        }

        @Override
        public int read(byte[] dest, int off, int len) throws IOException {
            if (len == 0) return 0;
            if (!advance()) return -1;
            int n = Math.min(len, current.length - pos);
            System.arraycopy(current, pos, dest, off, n);
            pos += n;
            return n;
        }

        @Override
        public int available() {
            int remaining = current == null ? 0 : current.length - pos;
            for (byte[] c : chunks) remaining += c.length;
            return remaining;
        }

        /** Block until at least one unread byte is buffered. False means end of stream. */
        private boolean advance() throws IOException {
            while (current == null || pos >= current.length) {
                if (closed && chunks.isEmpty()) return false;
                try {
                    byte[] next = chunks.take();
                    if (next == EOF) return false;
                    current = next;
                    pos = 0;
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new InterruptedIOException("interrupted awaiting LSP input");
                }
            }
            return true;
        }

        @Override
        public void close() {
            closed = true;
            chunks.offer(EOF); // unblock a reader parked in take()
        }
    }

    /**
     * OutputStream that converts LSP4J output into WebSocket text messages. Strips the
     * "Content-Length: N\r\n\r\n" header and sends only the JSON body.
     */
    private static class WebSocketOutputStream extends OutputStream {
        private final WebSocketSession session;
        private final ByteArrayOutputStream buffer = new ByteArrayOutputStream();

        WebSocketOutputStream(WebSocketSession session) {
            this.session = session;
        }

        @Override
        public void write(int b) {
            buffer.write(b);
        }

        @Override
        public void write(byte[] b, int off, int len) {
            buffer.write(b, off, len);
        }

        @Override
        public void flush() throws IOException {
            String data = buffer.toString();
            buffer.reset();

            if (data.isEmpty()) return;

            int headerEnd = data.indexOf("\r\n\r\n");
            if (headerEnd >= 0) {
                String json = data.substring(headerEnd + 4);
                if (!json.isEmpty() && session.isOpen()) {
                    synchronized (session) {
                        session.sendMessage(new TextMessage(json));
                    }
                }
            }
        }
    }
}
