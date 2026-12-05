package com.kodkar.compiler;

import com.kodkar.kodkar.*;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Emits idiomatic Java source from a Kodkar AST, using types pre-computed by {@link TypeInference}.
 * Native primitives (long, double, String, boolean) are preferred; Object + runtime helpers are
 * used only when static typing isn't possible.
 */
public final class JavaEmitter {

    private static final Set<String> RESERVED =
            Set.of(
                    "abstract",
                    "assert",
                    "boolean",
                    "break",
                    "byte",
                    "case",
                    "catch",
                    "char",
                    "class",
                    "const",
                    "continue",
                    "default",
                    "do",
                    "double",
                    "else",
                    "enum",
                    "extends",
                    "final",
                    "finally",
                    "float",
                    "for",
                    "goto",
                    "if",
                    "implements",
                    "import",
                    "instanceof",
                    "int",
                    "interface",
                    "long",
                    "native",
                    "new",
                    "package",
                    "private",
                    "protected",
                    "public",
                    "return",
                    "short",
                    "static",
                    "strictfp",
                    "super",
                    "switch",
                    "synchronized",
                    "this",
                    "throw",
                    "throws",
                    "transient",
                    "try",
                    "void",
                    "volatile",
                    "while",
                    "true",
                    "false",
                    "null",
                    "var",
                    "yield",
                    "record",
                    "sealed",
                    "permits",
                    "non-sealed",
                    "_K",
                    "Main",
                    "args");

    private static final LinkedHashMap<String, String> HELPERS = new LinkedHashMap<>();

    static {
        HELPERS.put(
                "__sc",
                "    private static final java.util.Scanner __sc = new java.util.Scanner(System.in);");
        // The sentinel "\u0001KODKAR_ASK\u0001" signals the host (JavaRunner) that the program
        // is blocking on stdin. The host strips it from output, forwards a prompt request to
        // the UI/E2E, and writes the response to the process's stdin. The single flush is
        // required — without it the sentinel sits in PrintStream's buffer and the host never
        // sees "awaiting input", causing the process to hang.
        HELPERS.put(
                "input",
                "    private static String input(Object prompt) {\n"
                        + "        System.out.print(prompt);\n"
                        + "        System.out.print(\"\\u0001KODKAR_ASK\\u0001\");\n"
                        + "        System.out.flush();\n"
                        + "        return __sc.hasNextLine() ? __sc.nextLine() : \"\";\n"
                        + "    }");
        HELPERS.put(
                "fmt",
                "    private static String fmt(double d) {\n"
                        + "        if (d == Math.floor(d) && !Double.isInfinite(d)) return String.valueOf((long) d);\n"
                        + "        return String.valueOf(d);\n"
                        + "    }");
        HELPERS.put(
                "add",
                "    private static Object add(Object a, Object b) {\n"
                        + "        if (a instanceof String || b instanceof String) return String.valueOf(a) + String.valueOf(b);\n"
                        + "        double r = ((Number) a).doubleValue() + ((Number) b).doubleValue();\n"
                        + "        return r == Math.floor(r) && !Double.isInfinite(r) ? (Object)(long) r : (Object) r;\n"
                        + "    }");
        // Parse a value to a double. Non-numeric strings fall back to 0 so user programs
        // don't crash on bad input. Returning double (not Object) lets the generator emit
        // native arithmetic (a - b, a * b) instead of routing through Object helpers.
        HELPERS.put(
                "num",
                "    private static double num(Object v) {\n"
                        + "        if (v instanceof Number n) return n.doubleValue();\n"
                        + "        String s = String.valueOf(v).trim();\n"
                        + "        try { return Double.parseDouble(s); }\n"
                        + "        catch (NumberFormatException e) { return 0; }\n"
                        + "    }");
        HELPERS.put(
                "truthy",
                "    private static boolean truthy(Object v) {\n"
                        + "        if (v == null) return false;\n"
                        + "        if (v instanceof Boolean) return (Boolean) v;\n"
                        + "        if (v instanceof Number) return ((Number) v).doubleValue() != 0;\n"
                        + "        if (v instanceof String) return !((String) v).isEmpty();\n"
                        + "        return true;\n"
                        + "    }");
    }

    private static final Map<String, String[]> HELPER_DEPS = Map.of("input", new String[] {"__sc"});

    private final TypeEnv env;
    private final TypeInference types;
    private final Deque<Set<String>> scopes = new ArrayDeque<>();
    private final Set<String> usedHelpers = new LinkedHashSet<>();

    public JavaEmitter(TypeEnv env, TypeInference types) {
        this.env = env;
        this.types = types;
    }

    public String emit(Program program) {
        scopes.push(new HashSet<>());

        StringBuilder body = new StringBuilder();
        StringBuilder methods = new StringBuilder();

        for (Statement s : program.getStatements()) {
            if (s instanceof FunctionDecl f) {
                scopes.peek().add(sanitize(f.getName()));
                methods.append(emitFunction(f));
            } else {
                body.append(emitStatement(s, "        "));
            }
        }

        StringBuilder runtime = new StringBuilder();
        for (String name : HELPERS.keySet()) {
            if (usedHelpers.contains(name)) runtime.append(HELPERS.get(name)).append("\n");
        }
        if (runtime.length() > 0) runtime.append("\n");

        return "public class Main {\n"
                + runtime
                + "    public static void main(String[] args) {\n"
                + body
                + "    }\n"
                + methods
                + "}\n";
    }

    private String emitStatement(Statement s, String pad) {
        if (s instanceof VariableDecl v) return emitAssign(v, pad);
        if (s instanceof PrintStatement p)
            return pad + "System.out.println(" + emitPrintExpr(p.getValue()) + ");\n";
        if (s instanceof IfStatement i) return emitIf(i, pad);
        if (s instanceof WhileLoop w)
            return pad
                    + "while ("
                    + stripOuterParens(emitBoolean(w.getCondition()))
                    + ") {\n"
                    + emitBlock(w.getBody(), pad)
                    + pad
                    + "}\n";
        if (s instanceof ForLoop l) return emitFor(l, pad);
        if (s instanceof ReturnStatement r)
            return pad
                    + "return "
                    + emitCoerced(
                            r.getValue(),
                            env.functionReturnTypes.getOrDefault(
                                    env.currentFunction, KodkarType.OBJ))
                    + ";\n";
        if (s instanceof ExpressionStatement e) return pad + emitExpr(e.getExpression()) + ";\n";
        return "";
    }

    private String emitAssign(VariableDecl v, String pad) {
        String name = sanitize(v.getName());
        KodkarType varType = env.lookupVariable(v.getName());
        if (varType == null) varType = KodkarType.OBJ;
        String val = emitCoerced(v.getValue(), varType);
        if (isDeclared(name)) return pad + name + " = " + val + ";\n";
        scopes.peek().add(name);
        return pad + varType.javaTypeName() + " " + name + " = " + val + ";\n";
    }

    private String emitIf(IfStatement s, String pad) {
        StringBuilder b = new StringBuilder();
        b.append(pad)
                .append("if (")
                .append(stripOuterParens(emitBoolean(s.getCondition())))
                .append(") {\n")
                .append(emitBlock(s.getThenBlock(), pad))
                .append(pad)
                .append("}");
        for (var ei : s.getElseIfs()) {
            b.append(" else if (")
                    .append(stripOuterParens(emitBoolean(ei.getCondition())))
                    .append(") {\n")
                    .append(emitBlock(ei.getBody(), pad))
                    .append(pad)
                    .append("}");
        }
        if (s.getElseBlock() != null && !s.getElseBlock().isEmpty()) {
            b.append(" else {\n").append(emitBlock(s.getElseBlock(), pad)).append(pad).append("}");
        }
        return b.append("\n").toString();
    }

    private String emitFor(ForLoop l, String pad) {
        String n = sanitize(l.getName());

        scopes.push(new HashSet<>(Set.of(n)));
        String inner = emitBlock(l.getBody(), pad);
        scopes.pop();

        KodkarType loopT = env.varTypes.getOrDefault(l.getName(), KodkarType.LONG);
        String javaType = (loopT == KodkarType.LONG) ? "long" : "double";

        String from = emitCoerced(l.getFrom(), loopT);
        String step = l.getStep() != null ? emitCoerced(l.getStep(), loopT) : "1";
        String test =
                l.getCondition() != null
                        ? stripOuterParens(emitBoolean(l.getCondition()))
                        : n + " <= " + emitCoerced(l.getTo(), loopT);

        return pad + "for (" + javaType + " " + n + " = " + from + "; " + test + "; " + n + " += "
                + step + ") {\n" + inner + pad + "}\n";
    }

    private String emitFunction(FunctionDecl f) {
        String name = sanitize(f.getName());
        KodkarType retT = env.functionReturnTypes.getOrDefault(f.getName(), KodkarType.OBJ);
        if (retT == null) retT = KodkarType.OBJ;
        KodkarType[] pTypes = env.functionParamTypes.get(f.getName());

        StringBuilder params = new StringBuilder();
        for (int i = 0; i < f.getParams().size(); i++) {
            if (i > 0) params.append(", ");
            KodkarType pt = (pTypes != null && pTypes[i] != null) ? pTypes[i] : KodkarType.OBJ;
            params.append(pt.javaTypeName()).append(" ").append(sanitize(f.getParams().get(i)));
        }

        Set<String> paramScope = new HashSet<>();
        for (String p : f.getParams()) paramScope.add(sanitize(p));
        scopes.push(paramScope);
        env.currentFunction = f.getName();

        String body = emitBlock(f.getBody(), "    ");
        boolean endsReturn =
                !f.getBody().isEmpty()
                        && f.getBody().get(f.getBody().size() - 1) instanceof ReturnStatement;

        env.currentFunction = null;
        scopes.pop();

        String defaultRet =
                switch (retT) {
                    case LONG -> "0L";
                    case DOUBLE -> "0.0";
                    case STRING -> "\"\"";
                    case BOOL -> "false";
                    default -> "null";
                };

        return "\n    private static "
                + retT.javaTypeName()
                + " "
                + name
                + "("
                + params
                + ") {\n"
                + body
                + (endsReturn ? "" : "        return " + defaultRet + ";\n")
                + "    }\n";
    }

    private String emitBlock(List<? extends Statement> stmts, String pad) {
        StringBuilder b = new StringBuilder();
        for (Statement s : stmts) b.append(emitStatement(s, pad + "    "));
        return b.toString();
    }

    private String emitExpr(Expression e) {
        if (e instanceof BinaryExpression b) return emitBinary(b);
        if (e instanceof UnaryExpression u) return emitUnary(u);
        if (e instanceof NumberLiteral n) return String.valueOf(n.getValue());
        if (e instanceof StringLiteral s) return "\"" + escape(s.getValue()) + "\"";
        if (e instanceof BooleanLiteral b) return "sach".equals(b.getValue()) ? "true" : "false";
        if (e instanceof NullLiteral) return "null";
        if (e instanceof FunctionCall c) return emitCall(c);
        if (e instanceof InputExpression i)
            return useHelper("input") + "(" + emitExpr(i.getPrompt()) + ")";
        if (e instanceof NumberParse n)
            return useHelper("num") + "(" + emitExpr(n.getValue()) + ")";
        if (e instanceof VariableRef v) return sanitize(v.getName());
        return "/* unknown */";
    }

    private String emitCoerced(Expression e, KodkarType target) {
        String raw = emitExpr(e);
        KodkarType src = types.typeOf(e);
        if (src == target) return raw;
        if (target == KodkarType.OBJ) return raw;
        if (target == KodkarType.DOUBLE && src == KodkarType.LONG) return "(double) " + raw;
        if (target == KodkarType.LONG && src == KodkarType.DOUBLE) return "(long) " + raw;
        return raw;
    }

    private String emitPrintExpr(Expression e) {
        KodkarType t = types.typeOf(e);
        if (t == KodkarType.DOUBLE) return useHelper("fmt") + "(" + emitExpr(e) + ")";
        return emitExpr(e);
    }

    private String emitBoolean(Expression e) {
        KodkarType t = types.typeOf(e);
        if (t == KodkarType.BOOL) return emitExpr(e);
        return useHelper("truthy") + "(" + emitExpr(e) + ")";
    }

    private String emitCall(FunctionCall c) {
        String name = sanitize(c.getName());
        KodkarType[] pTypes = env.functionParamTypes.get(c.getName());
        StringBuilder args = new StringBuilder();
        for (int i = 0; i < c.getArgs().size(); i++) {
            if (i > 0) args.append(", ");
            KodkarType target =
                    (pTypes != null && i < pTypes.length && pTypes[i] != null)
                            ? pTypes[i]
                            : KodkarType.OBJ;
            args.append(emitCoerced(c.getArgs().get(i), target));
        }
        return name + "(" + args + ")";
    }

    private String emitBinary(BinaryExpression b) {
        String op = b.getOp();
        KodkarType lt = types.typeOf(b.getLeft());
        KodkarType rt = types.typeOf(b.getRight());
        String l = emitExpr(b.getLeft());
        String r = emitExpr(b.getRight());

        if ("+".equals(op) && (lt == KodkarType.STRING || rt == KodkarType.STRING)) {
            String ls = (lt == KodkarType.DOUBLE) ? useHelper("fmt") + "(" + l + ")" : l;
            String rs = (rt == KodkarType.DOUBLE) ? useHelper("fmt") + "(" + r + ")" : r;
            return "(" + ls + " + " + rs + ")";
        }

        if ("+-*%".contains(op) && lt.isNumeric() && rt.isNumeric()) {
            return "(" + l + " " + op + " " + r + ")";
        }
        if ("/".equals(op) && lt.isNumeric() && rt.isNumeric()) {
            String ld = (lt == KodkarType.LONG) ? "(double) " + l : l;
            return "(" + ld + " / " + r + ")";
        }

        if (Set.of("<", ">", "<=", ">=").contains(op)
                && (lt.isNumeric() || lt == KodkarType.STRING || lt == KodkarType.OBJ)
                && (rt.isNumeric() || rt == KodkarType.STRING || rt == KodkarType.OBJ)) {
            String ls = (lt.isNumeric()) ? l : useHelper("num") + "(" + l + ")";
            String rs = (rt.isNumeric()) ? r : useHelper("num") + "(" + r + ")";
            return "(" + ls + " " + op + " " + rs + ")";
        }

        if ("==".equals(op) || "!=".equals(op)) {
            boolean bothPrim =
                    (lt == KodkarType.BOOL && rt == KodkarType.BOOL)
                            || (lt.isNumeric() && rt.isNumeric());
            if (bothPrim) return "(" + l + " " + op + " " + r + ")";
            String call = "java.util.Objects.equals(" + l + ", " + r + ")";
            return "==".equals(op) ? call : "(!" + call + ")";
        }

        if ("&&".equals(op) || "||".equals(op)) {
            String ls = (lt == KodkarType.BOOL) ? l : useHelper("truthy") + "(" + l + ")";
            String rs = (rt == KodkarType.BOOL) ? r : useHelper("truthy") + "(" + r + ")";
            return "(" + ls + " " + op + " " + rs + ")";
        }

        if ("+".equals(op)) return useHelper("add") + "(" + l + ", " + r + ")";
        return "(" + l + " " + op + " " + r + ")";
    }

    private String emitUnary(UnaryExpression u) {
        String v = emitExpr(u.getOperand());
        KodkarType t = types.typeOf(u.getOperand());
        return switch (u.getOp()) {
            case "!" ->
                    t == KodkarType.BOOL
                            ? "(!" + v + ")"
                            : "(!" + useHelper("truthy") + "(" + v + "))";
            case "-" -> "(-" + v + ")";
            default -> u.getOp() + v;
        };
    }

    private String useHelper(String name) {
        if (usedHelpers.add(name)) {
            String[] deps = HELPER_DEPS.get(name);
            if (deps != null) for (String d : deps) useHelper(d);
        }
        return name;
    }

    private String sanitize(String name) {
        return RESERVED.contains(name) ? "_" + name : name;
    }

    private boolean isDeclared(String name) {
        for (Set<String> s : scopes) if (s.contains(name)) return true;
        return false;
    }

    private static String escape(String s) {
        return s.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "\\r");
    }

    /** Drops the outermost parenthesis pair when it wraps the entire expression. */
    private static String stripOuterParens(String s) {
        if (s.length() < 2 || s.charAt(0) != '(' || s.charAt(s.length() - 1) != ')') return s;
        int depth = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '(') depth++;
            else if (c == ')') {
                depth--;
                if (depth == 0 && i != s.length() - 1) return s;
            }
        }
        return s.substring(1, s.length() - 1);
    }
}
