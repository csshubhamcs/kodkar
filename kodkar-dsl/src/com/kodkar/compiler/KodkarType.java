package com.kodkar.compiler;

/**
 * Inferred Kodkar value types, used by {@link TypeInference} and {@link JavaEmitter} to decide
 * whether an expression can compile to a native Java primitive or needs to be boxed as {@code
 * Object} + runtime helper.
 */
public enum KodkarType {
    /**
     * Sentinel: we don't know yet (dependency is still being inferred). Distinct from OBJ — merge
     * with UNKNOWN acts as identity, so a transient dependency doesn't pollute types while the
     * fixpoint is still settling.
     */
    UNKNOWN,
    LONG,
    DOUBLE,
    STRING,
    BOOL,
    OBJ;

    public boolean isNumeric() {
        return this == LONG || this == DOUBLE;
    }

    public String javaTypeName() {
        return switch (this) {
            case LONG -> "long";
            case DOUBLE -> "double";
            case STRING -> "String";
            case BOOL -> "boolean";
            case OBJ, UNKNOWN -> "Object";
        };
    }

    /**
     * Narrowest type compatible with both, widening to OBJ on mismatch. UNKNOWN acts as the
     * identity element so transient dependencies don't pollute the result.
     */
    public static KodkarType merge(KodkarType a, KodkarType b) {
        if (a == null || a == UNKNOWN) return b;
        if (b == null || b == UNKNOWN) return a;
        if (a == b) return a;
        if (a.isNumeric() && b.isNumeric()) return DOUBLE;
        return OBJ;
    }
}
