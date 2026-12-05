package com.kodkar.compiler;

import com.kodkar.kodkar.*;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Emits JavaScript source from a Kodkar AST with a plain StringBuilder.
 *
 * <p>JS is dynamically typed, so there's no type-inference pass — the generated code leans on
 * JavaScript's native coercions. Every function is {@code async} and every call is {@code await}-ed
 * so {@code pucho(...)} (which resolves a Promise via {@code __pucho__}) works anywhere.
 *
 * <p>Runtime helpers ({@code __pucho__}, {@code __num__}, the console shim) live in the iframe
 * preamble in {@code js-runner.ts} — not in the emitted code.
 */
public final class JsEmitter {

    private final Deque<Set<String>> scopes = new ArrayDeque<>();

    public String emit(Program program) {
        scopes.push(new HashSet<>());
        StringBuilder out = new StringBuilder();
        // Hoist function names so forward references resolve, matching JavaEmitter's behavior.
        for (Statement s : program.getStatements()) {
            if (s instanceof FunctionDecl f) scopes.peek().add(f.getName());
        }
        for (Statement s : program.getStatements()) {
            out.append(emitStatement(s, ""));
        }
        scopes.pop();
        return out.toString();
    }

    private String emitStatement(Statement s, String pad) {
        if (s instanceof VariableDecl v) return emitAssign(v, pad);
        if (s instanceof PrintStatement p)
            return pad + "console.log(" + awaitIf(p.getValue()) + emitExpr(p.getValue()) + ");\n";
        if (s instanceof IfStatement i) return emitIf(i, pad);
        if (s instanceof WhileLoop w) return emitWhile(w, pad);
        if (s instanceof ForLoop l) return emitFor(l, pad);
        if (s instanceof FunctionDecl f) return emitFunction(f, pad);
        if (s instanceof ReturnStatement r)
            return pad + "return " + awaitIf(r.getValue()) + emitExpr(r.getValue()) + ";\n";
        if (s instanceof ExpressionStatement e)
            return pad + awaitIf(e.getExpression()) + emitExpr(e.getExpression()) + ";\n";
        return "";
    }

    private String emitAssign(VariableDecl v, String pad) {
        String name = v.getName();
        String val = awaitIf(v.getValue()) + emitExpr(v.getValue());
        if (isDeclared(name)) return pad + name + " = " + val + ";\n";
        scopes.peek().add(name);
        return pad + "let " + name + " = " + val + ";\n";
    }

    private String emitIf(IfStatement s, String pad) {
        StringBuilder b = new StringBuilder();
        b.append(pad)
                .append("if (")
                .append(emitExpr(s.getCondition()))
                .append(") {\n")
                .append(emitBlock(s.getThenBlock(), pad))
                .append(pad)
                .append("}");
        for (var ei : s.getElseIfs()) {
            b.append(" else if (")
                    .append(emitExpr(ei.getCondition()))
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

    private String emitWhile(WhileLoop w, String pad) {
        return pad
                + "while ("
                + emitExpr(w.getCondition())
                + ") {\n"
                + emitBlock(w.getBody(), pad)
                + pad
                + "}\n";
    }

    private String emitFor(ForLoop l, String pad) {
        String name = l.getName();

        scopes.push(new HashSet<>(Set.of(name)));
        String body = emitBlock(l.getBody(), pad);
        scopes.pop();

        String from = emitExpr(l.getFrom());
        String step = l.getStep() != null ? emitExpr(l.getStep()) : "1";
        String test =
                l.getCondition() != null
                        ? emitExpr(l.getCondition())
                        : name + " <= " + emitExpr(l.getTo());

        return pad
                + "for (let "
                + name
                + " = "
                + from
                + "; "
                + test
                + "; "
                + name
                + " += "
                + step
                + ") {\n"
                + body
                + pad
                + "}\n";
    }

    private String emitFunction(FunctionDecl f, String pad) {
        scopes.peek().add(f.getName());

        Set<String> paramScope = new HashSet<>(f.getParams());
        scopes.push(paramScope);
        String body = emitBlock(f.getBody(), pad);
        scopes.pop();

        return pad
                + "async function "
                + f.getName()
                + "("
                + String.join(", ", f.getParams())
                + ") {\n"
                + body
                + pad
                + "}\n";
    }

    private String emitBlock(List<? extends Statement> stmts, String pad) {
        StringBuilder b = new StringBuilder();
        for (Statement s : stmts) b.append(emitStatement(s, pad + "  "));
        return b.toString();
    }

    private String emitExpr(Expression e) {
        return emitExpr(e, false);
    }

    private String emitExpr(Expression e, boolean nested) {
        if (e instanceof BinaryExpression b) {
            String inner =
                    emitExpr(b.getLeft(), true)
                            + " "
                            + b.getOp()
                            + " "
                            + emitExpr(b.getRight(), true);
            return nested ? "(" + inner + ")" : inner;
        }
        if (e instanceof UnaryExpression u) return u.getOp() + emitExpr(u.getOperand(), true);
        if (e instanceof NumberLiteral n) return String.valueOf(n.getValue());
        if (e instanceof StringLiteral s) return "\"" + escape(s.getValue()) + "\"";
        if (e instanceof BooleanLiteral b) return "sach".equals(b.getValue()) ? "true" : "false";
        if (e instanceof NullLiteral) return "null";
        if (e instanceof FunctionCall c) {
            StringBuilder args = new StringBuilder();
            for (int i = 0; i < c.getArgs().size(); i++) {
                if (i > 0) args.append(", ");
                args.append(emitExpr(c.getArgs().get(i)));
            }
            return "await " + c.getName() + "(" + args + ")";
        }
        if (e instanceof InputExpression i) return "__pucho__(" + emitExpr(i.getPrompt()) + ")";
        if (e instanceof NumberParse n)
            return "__num__(" + awaitIf(n.getValue()) + emitExpr(n.getValue()) + ")";
        if (e instanceof VariableRef v) return v.getName();
        return "/* unknown */";
    }

    private boolean hasInput(Expression e) {
        if (e instanceof InputExpression) return true;
        if (e instanceof NumberParse n) return hasInput(n.getValue());
        if (e instanceof BinaryExpression b) return hasInput(b.getLeft()) || hasInput(b.getRight());
        if (e instanceof UnaryExpression u) return hasInput(u.getOperand());
        if (e instanceof FunctionCall c) {
            for (Expression arg : c.getArgs()) if (hasInput(arg)) return true;
        }
        return false;
    }

    private String awaitIf(Expression e) {
        return hasInput(e) ? "await " : "";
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
}
