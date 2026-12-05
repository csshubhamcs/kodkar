package com.kodkar.ide;

import com.kodkar.compiler.KodkarType;
import com.kodkar.compiler.TypeEnv;
import com.kodkar.compiler.TypeInference;
import com.kodkar.kodkar.Program;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Emits LSP inlay hints showing the inferred Kodkar type next to each {@code manlo <name> = ...}
 * declaration — e.g. {@code manlo x = 5} gets a ghost {@code : long} after {@code x}.
 */
public final class KodkarInlayHints {

    private KodkarInlayHints() {}

    /** Pattern for `manlo <name>` with whitespace. Captures the name in group 1. */
    private static final Pattern MANLO = Pattern.compile("\\bmanlo\\s+([a-zA-Z_]\\w*)");

    public static final class Hint {
        public final int line;
        public final int character;
        public final String label;

        Hint(int line, int character, String label) {
            this.line = line;
            this.character = character;
            this.label = label;
        }
    }

    public static List<Hint> compute(String source, Program program) {
        List<Hint> hints = new ArrayList<>();
        if (source == null || source.isEmpty() || program == null) return hints;

        // Run type inference to populate the env with every variable's inferred type.
        TypeEnv env = new TypeEnv();
        new TypeInference(env).run(program);

        // Scan source for manlo-declarations; multiple on the same line are fine.
        String[] lines = source.split("\n", -1);
        for (int lineIdx = 0; lineIdx < lines.length; lineIdx++) {
            String line = lines[lineIdx];
            Matcher m = MANLO.matcher(line);
            while (m.find()) {
                String name = m.group(1);
                KodkarType t = env.varTypes.get(name);
                if (t == null || t == KodkarType.UNKNOWN || t == KodkarType.OBJ) continue;
                int charAfterName = m.end(1);
                hints.add(new Hint(lineIdx, charAfterName, ": " + t.javaTypeName()));
            }
        }
        return hints;
    }
}
