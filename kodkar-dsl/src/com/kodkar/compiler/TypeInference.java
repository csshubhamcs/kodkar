package com.kodkar.compiler;

import com.kodkar.kodkar.*;
import java.util.HashSet;
import java.util.Set;

/**
 * Fixpoint type inference over the Kodkar AST. Walks the program repeatedly, merging discovered
 * types for each variable, function parameter, and function return until nothing changes. Populates
 * a {@link TypeEnv} that {@link JavaEmitter} then reads.
 */
public final class TypeInference {

    private final TypeEnv env;

    public TypeInference(TypeEnv env) {
        this.env = env;
    }

    public void run(Program program) {
        collectDeclarations(program);
        iterateToFixpoint(program);
        settleUnknownSlots();
    }

    /** First walk: find reassignments and register every function signature. */
    private void collectDeclarations(Program program) {
        Set<String> seenVars = new HashSet<>();
        var it = program.eAllContents();
        while (it.hasNext()) {
            var node = it.next();
            if (node instanceof VariableDecl vd) {
                if (!seenVars.add(vd.getName())) env.reassigned.add(vd.getName());
            } else if (node instanceof FunctionDecl f) {
                env.registerFunction(f.getName(), f.getParams());
            }
        }
    }

    private void iterateToFixpoint(Program program) {
        for (int iter = 0; iter < 32; iter++) {
            boolean changed = false;
            for (Statement s : program.getStatements()) {
                if (s instanceof FunctionDecl f) {
                    env.currentFunction = f.getName();
                    for (Statement bs : f.getBody()) changed |= visit(bs);
                    env.currentFunction = null;
                } else {
                    changed |= visit(s);
                }
            }
            if (!changed) break;
        }
    }

    /**
     * Default any still-UNKNOWN slots to OBJ (e.g. variables / params that never got a concrete
     * type).
     */
    private void settleUnknownSlots() {
        for (var e : env.varTypes.entrySet())
            if (e.getValue() == KodkarType.UNKNOWN) e.setValue(KodkarType.OBJ);
        for (String name : env.reassigned) env.varTypes.putIfAbsent(name, KodkarType.OBJ);
        for (var e : env.functionReturnTypes.entrySet())
            if (e.getValue() == null || e.getValue() == KodkarType.UNKNOWN)
                e.setValue(KodkarType.OBJ);
        for (KodkarType[] arr : env.functionParamTypes.values())
            for (int i = 0; i < arr.length; i++)
                if (arr[i] == null || arr[i] == KodkarType.UNKNOWN) arr[i] = KodkarType.OBJ;
    }

    /** Visit a statement during inference. Returns true if any type widened. */
    private boolean visit(Statement s) {
        boolean changed = false;
        if (s instanceof VariableDecl v) {
            KodkarType rhs = typeOf(v.getValue());
            KodkarType old = env.varTypes.get(v.getName());
            KodkarType merged = KodkarType.merge(old, rhs);
            if (merged != old) {
                env.varTypes.put(v.getName(), merged);
                changed = true;
            }
        } else if (s instanceof ReturnStatement r && env.currentFunction != null) {
            KodkarType rhs = typeOf(r.getValue());
            KodkarType old = env.functionReturnTypes.get(env.currentFunction);
            KodkarType merged = KodkarType.merge(old, rhs);
            if (merged != old) {
                env.functionReturnTypes.put(env.currentFunction, merged);
                changed = true;
            }
        } else if (s instanceof IfStatement i) {
            for (Statement b : i.getThenBlock()) changed |= visit(b);
            for (var ei : i.getElseIfs()) for (Statement b : ei.getBody()) changed |= visit(b);
            if (i.getElseBlock() != null) for (Statement b : i.getElseBlock()) changed |= visit(b);
        } else if (s instanceof WhileLoop w) {
            for (Statement b : w.getBody()) changed |= visit(b);
        } else if (s instanceof ForLoop l) {
            KodkarType old = env.varTypes.get(l.getName());
            KodkarType fromT = typeOf(l.getFrom());
            KodkarType boundT = l.getTo() != null ? typeOf(l.getTo()) : KodkarType.LONG;
            KodkarType stepT = l.getStep() != null ? typeOf(l.getStep()) : KodkarType.LONG;
            KodkarType loopVarT =
                    (fromT == KodkarType.LONG
                                    && boundT == KodkarType.LONG
                                    && stepT == KodkarType.LONG)
                            ? KodkarType.LONG
                            : KodkarType.DOUBLE;
            KodkarType merged = KodkarType.merge(old, loopVarT);
            if (merged != old) {
                env.varTypes.put(l.getName(), merged);
                changed = true;
            }
            for (Statement b : l.getBody()) changed |= visit(b);
        } else if (s instanceof ExpressionStatement e) {
            changed |= propagateCallSites(e.getExpression());
        } else if (s instanceof PrintStatement p) {
            changed |= propagateCallSites(p.getValue());
        }
        // Also walk RHS expressions for call-site arg propagation.
        if (s instanceof VariableDecl v) changed |= propagateCallSites(v.getValue());
        if (s instanceof ReturnStatement r) changed |= propagateCallSites(r.getValue());
        if (s instanceof IfStatement i) {
            changed |= propagateCallSites(i.getCondition());
            for (var ei : i.getElseIfs()) changed |= propagateCallSites(ei.getCondition());
        }
        if (s instanceof WhileLoop w) changed |= propagateCallSites(w.getCondition());
        if (s instanceof ForLoop l) {
            changed |= propagateCallSites(l.getFrom());
            if (l.getTo() != null) changed |= propagateCallSites(l.getTo());
            if (l.getCondition() != null) changed |= propagateCallSites(l.getCondition());
            if (l.getStep() != null) changed |= propagateCallSites(l.getStep());
        }
        return changed;
    }

    /** Feed each call-site's argument types into the callee's parameter-type slots. */
    private boolean propagateCallSites(Expression e) {
        if (e == null) return false;
        boolean changed = false;
        if (e instanceof FunctionCall c) {
            KodkarType[] params = env.functionParamTypes.get(c.getName());
            if (params != null) {
                for (int i = 0; i < c.getArgs().size() && i < params.length; i++) {
                    KodkarType argT = typeOf(c.getArgs().get(i));
                    KodkarType merged = KodkarType.merge(params[i], argT);
                    if (merged != params[i]) {
                        params[i] = merged;
                        changed = true;
                    }
                }
            }
            for (Expression a : c.getArgs()) changed |= propagateCallSites(a);
        } else if (e instanceof BinaryExpression b) {
            changed |= propagateCallSites(b.getLeft());
            changed |= propagateCallSites(b.getRight());
        } else if (e instanceof UnaryExpression u) {
            changed |= propagateCallSites(u.getOperand());
        }
        return changed;
    }

    /**
     * Statically infer the result type of an expression using current env. Returns UNKNOWN when an
     * operand depends on a not-yet-inferred variable / function.
     */
    public KodkarType typeOf(Expression e) {
        if (e instanceof NumberLiteral) return KodkarType.LONG;
        if (e instanceof StringLiteral) return KodkarType.STRING;
        if (e instanceof BooleanLiteral) return KodkarType.BOOL;
        if (e instanceof NullLiteral) return KodkarType.OBJ;
        if (e instanceof InputExpression) return KodkarType.STRING;
        if (e instanceof NumberParse) return KodkarType.DOUBLE;
        if (e instanceof VariableRef v) {
            KodkarType t = env.lookupVariable(v.getName());
            return t == null ? KodkarType.UNKNOWN : t;
        }
        if (e instanceof FunctionCall c) {
            if (!env.functionReturnTypes.containsKey(c.getName())) return KodkarType.OBJ;
            KodkarType r = env.functionReturnTypes.get(c.getName());
            return r == null ? KodkarType.UNKNOWN : r;
        }
        if (e instanceof UnaryExpression u) {
            if ("!".equals(u.getOp())) return KodkarType.BOOL;
            if ("-".equals(u.getOp())) {
                KodkarType t = typeOf(u.getOperand());
                if (t == KodkarType.UNKNOWN) return KodkarType.UNKNOWN;
                return t == KodkarType.LONG ? KodkarType.LONG : KodkarType.DOUBLE;
            }
            return KodkarType.OBJ;
        }
        if (e instanceof BinaryExpression b) {
            String op = b.getOp();
            KodkarType lt = typeOf(b.getLeft());
            KodkarType rt = typeOf(b.getRight());
            if (lt == KodkarType.UNKNOWN || rt == KodkarType.UNKNOWN) return KodkarType.UNKNOWN;
            switch (op) {
                case "+":
                    if (lt == KodkarType.STRING || rt == KodkarType.STRING)
                        return KodkarType.STRING;
                    if (lt.isNumeric() && rt.isNumeric())
                        return (lt == KodkarType.LONG && rt == KodkarType.LONG)
                                ? KodkarType.LONG
                                : KodkarType.DOUBLE;
                    return KodkarType.OBJ;
                case "-":
                case "*":
                case "%":
                    if (lt.isNumeric() && rt.isNumeric())
                        return (lt == KodkarType.LONG && rt == KodkarType.LONG)
                                ? KodkarType.LONG
                                : KodkarType.DOUBLE;
                    return KodkarType.OBJ;
                case "/":
                    return KodkarType.DOUBLE;
                case "<":
                case ">":
                case "<=":
                case ">=":
                case "==":
                case "!=":
                case "&&":
                case "||":
                    return KodkarType.BOOL;
            }
        }
        return KodkarType.OBJ;
    }
}
