package com.kodkar.ide;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Computes LSP signature help for the function call at the cursor. Walks the source token-stream up
 * to the cursor, maintaining a stack of open call sites; the innermost call wins.
 */
public final class KodkarSignatureHelp {

    private KodkarSignatureHelp() {}

    public static final class Signature {
        public final String label;
        public final List<String> parameters;
        public final int activeParameter;

        Signature(String label, List<String> parameters, int activeParameter) {
            this.label = label;
            this.parameters = parameters;
            this.activeParameter = activeParameter;
        }
    }

    private static final Pattern TOKEN =
            Pattern.compile(
                    "(//[^\\n]*)"
                            + "|(\"(?:[^\"\\\\]|\\\\.)*\")"
                            + "|(\\d+(?:\\.\\d+)?)"
                            + "|([a-zA-Z_]\\w*)"
                            + "|(==|!=|<=|>=|&&|\\|\\|)"
                            + "|([=+\\-*/%<>!(){},])");

    private static final Set<String> KEYWORDS =
            Set.of(
                    "manlo", "boldo", "pucho", "num", "yadi", "nahito", "anyatha", "jabtak",
                    "chalao", "se", "badha", "kaam", "wapas", "sach", "jhoot", "khali");

    /** Keywords whose {@code (...)} is actually a function call rather than a control clause. */
    private static final Set<String> CALL_LIKE_KEYWORDS = Set.of("boldo", "pucho", "num");

    /** Hardcoded parameter names for builtins. */
    private static final Map<String, List<String>> BUILTIN_PARAMS =
            Map.of(
                    "boldo", List.of("value"),
                    "pucho", List.of("prompt"),
                    "num", List.of("value"));

    private static final class CallFrame {
        final String name; // null for non-call parens (e.g., yadi condition)
        int commaCount = 0;

        CallFrame(String name) {
            this.name = name;
        }
    }

    public static Signature compute(String source, int line, int character) {
        if (source == null || source.isEmpty()) return null;

        int cursorOffset = offsetFromLineCol(source, line, character);
        if (cursorOffset < 0) return null;

        Deque<CallFrame> stack = new ArrayDeque<>();
        Matcher m = TOKEN.matcher(source);
        String prevId = null;

        while (m.find()) {
            if (m.start() >= cursorOffset) break;

            if (m.group(1) != null || m.group(2) != null) {
                prevId = null;
                continue;
            }
            if (m.group(3) != null) {
                prevId = null;
                continue;
            }
            if (m.group(4) != null) {
                prevId = m.group();
                continue;
            }

            String image = m.group();
            if ("(".equals(image)) {
                boolean isCall =
                        prevId != null
                                && (!KEYWORDS.contains(prevId)
                                        || CALL_LIKE_KEYWORDS.contains(prevId));
                stack.push(new CallFrame(isCall ? prevId : null));
                prevId = null;
            } else if (")".equals(image)) {
                if (!stack.isEmpty()) stack.pop();
                prevId = null;
            } else if (",".equals(image)) {
                if (!stack.isEmpty()) stack.peek().commaCount++;
                prevId = null;
            } else {
                prevId = null;
            }
        }

        // Find innermost frame that represents a real call.
        CallFrame active = null;
        for (CallFrame f : stack) {
            if (f.name != null) {
                active = f;
                break;
            }
        }
        if (active == null) return null;

        List<String> params = resolveParams(active.name, source);
        if (params == null) return null;

        String label = active.name + "(" + String.join(", ", params) + ")";
        return new Signature(
                label, params, Math.min(active.commaCount, Math.max(0, params.size() - 1)));
    }

    /**
     * Builtins + regex scan for {@code kaam NAME(PARAMS)} in the source — tolerates partial AST.
     */
    private static List<String> resolveParams(String name, String source) {
        if (BUILTIN_PARAMS.containsKey(name)) return BUILTIN_PARAMS.get(name);
        if (source == null) return null;
        Pattern p = Pattern.compile("\\bkaam\\s+" + Pattern.quote(name) + "\\s*\\(([^)]*)\\)");
        Matcher m = p.matcher(source);
        if (!m.find()) return null;
        List<String> out = new ArrayList<>();
        for (String s : m.group(1).split(",")) {
            String t = s.trim();
            if (!t.isEmpty()) out.add(t);
        }
        return out;
    }

    private static int offsetFromLineCol(String source, int line, int character) {
        int currentLine = 0;
        int offset = 0;
        while (currentLine < line && offset < source.length()) {
            if (source.charAt(offset) == '\n') currentLine++;
            offset++;
        }
        if (currentLine != line) return -1;
        return Math.min(offset + character, source.length());
    }
}
