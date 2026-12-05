package com.kodkar.ide;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Produces LSP semantic-token deltas for Kodkar source. Legend order must be kept in sync with the
 * frontend's {@code SEMANTIC_LEGEND} in {@code lsp-providers.ts}.
 *
 * <p>Classification rules:
 *
 * <ul>
 *   <li>Reserved words → {@code keyword}
 *   <li>Bare identifier followed by {@code (} → {@code function} (call site)
 *   <li>Bare identifier in any other context → {@code variable}
 *   <li>{@code boldo}/{@code pucho}/{@code num} → emitted as {@code function} even though they're
 *       technically keywords, because they read as builtin functions
 * </ul>
 */
public final class KodkarSemanticTokens {

    private KodkarSemanticTokens() {}

    public static final List<String> TOKEN_TYPES =
            List.of("keyword", "variable", "function", "string", "number", "comment", "operator");

    public static final List<String> TOKEN_MODIFIERS = List.of();

    private static final int T_KEYWORD = 0;
    private static final int T_VARIABLE = 1;
    private static final int T_FUNCTION = 2;
    private static final int T_STRING = 3;
    private static final int T_NUMBER = 4;
    private static final int T_COMMENT = 5;
    private static final int T_OPERATOR = 6;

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

    private static final Set<String> BUILTIN_FUNCTIONS = Set.of("boldo", "pucho", "num");

    private static final class Tok {
        final int line, col, length, type;

        Tok(int line, int col, int length, int type) {
            this.line = line;
            this.col = col;
            this.length = length;
            this.type = type;
        }
    }

    public static int[] compute(String source) {
        if (source == null || source.isEmpty()) return new int[0];

        List<Tok> tokens = new ArrayList<>();
        int[] lineStarts = computeLineStarts(source);

        Matcher m = TOKEN.matcher(source);
        String pendingId = null;
        int pendingLine = 0;
        int pendingCol = 0;
        int pendingLen = 0;

        while (m.find()) {
            int[] lc = offsetToLineCol(m.start(), lineStarts);
            int length = m.end() - m.start();

            // Whatever the current token is, decide what to do with any pending identifier FIRST.
            if (pendingId != null) {
                boolean isCall = m.group(6) != null && "(".equals(m.group());
                int t =
                        isCall
                                ? T_FUNCTION
                                : (BUILTIN_FUNCTIONS.contains(pendingId) ? T_FUNCTION : T_VARIABLE);
                tokens.add(new Tok(pendingLine, pendingCol, pendingLen, t));
                pendingId = null;
            }

            if (m.group(1) != null) {
                tokens.add(new Tok(lc[0], lc[1], length, T_COMMENT));
            } else if (m.group(2) != null) {
                tokens.add(new Tok(lc[0], lc[1], length, T_STRING));
            } else if (m.group(3) != null) {
                tokens.add(new Tok(lc[0], lc[1], length, T_NUMBER));
            } else if (m.group(4) != null) {
                String image = m.group();
                if (KEYWORDS.contains(image)) {
                    int t = BUILTIN_FUNCTIONS.contains(image) ? T_FUNCTION : T_KEYWORD;
                    tokens.add(new Tok(lc[0], lc[1], length, t));
                } else {
                    // Defer: we need to see the next token to decide variable vs function.
                    pendingId = image;
                    pendingLine = lc[0];
                    pendingCol = lc[1];
                    pendingLen = length;
                }
            } else if (m.group(5) != null || m.group(6) != null) {
                tokens.add(new Tok(lc[0], lc[1], length, T_OPERATOR));
            }
        }

        if (pendingId != null) {
            int t = BUILTIN_FUNCTIONS.contains(pendingId) ? T_FUNCTION : T_VARIABLE;
            tokens.add(new Tok(pendingLine, pendingCol, pendingLen, t));
        }

        // Delta-encode. Emission order matches source scan order, so no sort needed.
        int[] data = new int[tokens.size() * 5];
        int prevLine = 0;
        int prevCol = 0;
        for (int i = 0; i < tokens.size(); i++) {
            Tok t = tokens.get(i);
            int deltaLine = t.line - prevLine;
            int deltaStart = deltaLine == 0 ? t.col - prevCol : t.col;
            data[i * 5] = deltaLine;
            data[i * 5 + 1] = deltaStart;
            data[i * 5 + 2] = t.length;
            data[i * 5 + 3] = t.type;
            data[i * 5 + 4] = 0;
            prevLine = t.line;
            prevCol = t.col;
        }
        return data;
    }

    private static int[] computeLineStarts(String s) {
        List<Integer> starts = new ArrayList<>();
        starts.add(0);
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) == '\n') starts.add(i + 1);
        }
        int[] out = new int[starts.size()];
        for (int i = 0; i < out.length; i++) out[i] = starts.get(i);
        return out;
    }

    private static int[] offsetToLineCol(int offset, int[] lineStarts) {
        int lo = 0, hi = lineStarts.length - 1;
        while (lo < hi) {
            int mid = (lo + hi + 1) >>> 1;
            if (lineStarts[mid] <= offset) lo = mid;
            else hi = mid - 1;
        }
        return new int[] {lo, offset - lineStarts[lo]};
    }
}
