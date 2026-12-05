package com.kodkar.service;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;

@Component
public class JavaRunner {

    /** Sentinel printed by generated {@code input()} to request a line from the host. */
    public static final String INPUT_SENTINEL = "\u0001KODKAR_ASK\u0001";

    private static final long TIMEOUT_SECONDS = 30;

    /**
     * How long to wait for the output reader to reach EOF after the child has already exited.
     * Generous on purpose: this is scheduling latency, not program runtime.
     */
    private static final long DRAIN_TIMEOUT_MS = 10_000;

    private static final int MAX_OUTPUT_BYTES = 64 * 1024;

    /**
     * Host-side bridge for interactive stdin. {@link #onOutput} is invoked with every stdout chunk
     * as it arrives (sentinel stripped). {@link #awaitInput} is invoked when the program blocks on
     * {@code pucho(...)} — it must eventually return the line to feed, empty string on EOF.
     */
    public interface IoBridge {
        void onOutput(String chunk);

        String awaitInput();
    }

    /** Non-interactive run kept for back-compat (tests, tools). Feeds {@code stdin} up-front. */
    public RunResult run(String className, byte[] classBytes, String stdin) {
        StringBuilder total = new StringBuilder();
        String[] lines = (stdin == null || stdin.isEmpty()) ? new String[0] : stdin.split("\n", -1);
        int[] idx = {0};
        IoBridge bridge =
                new IoBridge() {
                    @Override
                    public void onOutput(String chunk) {
                        total.append(chunk);
                    }

                    @Override
                    public String awaitInput() {
                        return idx[0] < lines.length ? lines[idx[0]++] : "";
                    }
                };
        RunResult r = runInteractive(className, classBytes, bridge);
        // Prefer the accumulated output from onOutput; r.output() is already the same here.
        return new RunResult(total.toString(), r.error());
    }

    /**
     * Spawns the compiled class and streams stdout to {@code bridge}, blocking on {@link
     * IoBridge#awaitInput} whenever the generated program prints the input sentinel.
     */
    public RunResult runInteractive(String className, byte[] classBytes, IoBridge bridge) {
        Path tmpDir = null;
        try {
            tmpDir = Files.createTempDirectory("kodkar-run-");
            Path classFile = tmpDir.resolve(className + ".class");
            Files.write(classFile, classBytes);

            ProcessBuilder pb =
                    new ProcessBuilder(
                            "java",
                            "-Xmx128m",
                            "-XX:+UseSerialGC",
                            // User programs live for milliseconds. Stopping at C1 skips
                            // C2 profiling/compilation that never pays for itself here,
                            // and sharing the class archive cuts JVM startup further.
                            "-XX:TieredStopAtLevel=1",
                            "-Xshare:auto",
                            // Generated programs only ever touch java.base (System.in/out
                            // and java.util collections), so everything else is cut away:
                            // no java.net, no java.sql, no scripting, no management agent.
                            // This replaces "-Djava.security.manager=allow", which merely
                            // PERMITTED a SecurityManager that was never installed -- it
                            // sandboxed nothing, and since JEP 486 (Java 24) that flag
                            // aborts JVM startup outright.
                            "--limit-modules",
                            "java.base",
                            "-cp",
                            tmpDir.toString(),
                            className);
            pb.redirectErrorStream(true);
            Process process = pb.start();

            BufferedWriter stdinWriter =
                    new BufferedWriter(
                            new OutputStreamWriter(
                                    process.getOutputStream(), StandardCharsets.UTF_8));
            StringBuilder totalOutput = new StringBuilder();

            // Pure blocking stream read -- a virtual thread costs a few hundred bytes
            // here instead of a full OS thread per running program.
            Thread reader =
                    Thread.ofVirtual()
                            .unstarted(
                                    () -> {
                                        try (Reader r =
                                                new InputStreamReader(
                                                        process.getInputStream(),
                                                        StandardCharsets.UTF_8)) {
                                            StringBuilder pending = new StringBuilder();
                                            int ch;
                                            while ((ch = r.read()) != -1) {
                                                pending.append((char) ch);
                                                if (totalOutput.length() + pending.length()
                                                        > MAX_OUTPUT_BYTES) {
                                                    flush(pending, bridge, totalOutput);
                                                    break;
                                                }
                                                if (endsWith(pending, INPUT_SENTINEL)) {
                                                    pending.setLength(
                                                            pending.length()
                                                                    - INPUT_SENTINEL.length());
                                                    flush(pending, bridge, totalOutput);
                                                    String line = bridge.awaitInput();
                                                    try {
                                                        stdinWriter.write(line == null ? "" : line);
                                                        stdinWriter.newLine();
                                                        stdinWriter.flush();
                                                    } catch (IOException closed) {
                                                        break;
                                                    }
                                                } else if (ch == '\n') {
                                                    // Stream line-by-line so callers see output
                                                    // live.
                                                    flush(pending, bridge, totalOutput);
                                                }
                                            }
                                            flush(pending, bridge, totalOutput);
                                        } catch (IOException ignored) {
                                        }
                                    });
            reader.start();

            boolean finished = process.waitFor(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            // Closing stdin releases any still-blocked Scanner.hasNextLine() call.
            try {
                stdinWriter.close();
            } catch (IOException ignored) {
            }

            // Wait for the reader to drain the pipe to EOF.
            //
            // This used to be join(500), and under load that silently lost output. The
            // child has exited, so its stdout is sitting in the OS pipe buffer and EOF is
            // already on its way -- but the reader is a virtual thread, and when every
            // core is busy it can take longer than half a second just to be scheduled.
            // The join would time out, totalOutput would still be empty, exitValue() would
            // be 0, and we would hand back a successful-looking result with no output in
            // it. A load test at 1000 concurrent runs lost 71 users that way, with nothing
            // in the logs. Give the drain real time, and if it still has not finished, say
            // so instead of returning a convincing blank.
            reader.join(DRAIN_TIMEOUT_MS);
            boolean drained = !reader.isAlive();
            if (!drained) reader.interrupt();

            String output = totalOutput.toString();
            if (!finished) {
                process.destroyForcibly();
                return new RunResult(
                        output, "Program timed out after " + TIMEOUT_SECONDS + " seconds");
            }
            if (!drained) {
                return new RunResult(
                        output, "Server is busy -- output may be incomplete. Please run again.");
            }
            int exitCode = process.exitValue();
            return new RunResult(output, exitCode != 0 ? "Exit code: " + exitCode : null);
        } catch (Exception e) {
            return new RunResult("", e.getMessage());
        } finally {
            cleanupDir(tmpDir);
        }
    }

    private static void flush(StringBuilder pending, IoBridge bridge, StringBuilder total) {
        if (pending.length() == 0) return;
        String chunk = pending.toString();
        total.append(chunk);
        bridge.onOutput(chunk);
        pending.setLength(0);
    }

    private static boolean endsWith(StringBuilder sb, String suffix) {
        int n = sb.length();
        int m = suffix.length();
        if (n < m) return false;
        for (int i = 0; i < m; i++) if (sb.charAt(n - m + i) != suffix.charAt(i)) return false;
        return true;
    }

    private void cleanupDir(Path dir) {
        if (dir == null) return;
        try {
            Files.walk(dir)
                    .sorted(Comparator.reverseOrder())
                    .map(Path::toFile)
                    .forEach(File::delete);
        } catch (IOException ignored) {
        }
    }
}
