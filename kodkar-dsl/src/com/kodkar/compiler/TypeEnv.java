package com.kodkar.compiler;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Mutable type-inference state shared between {@link TypeInference} (which fills it) and {@link
 * JavaEmitter} (which reads it). One instance per {@code generate()} call.
 */
public final class TypeEnv {

    /** Inferred type of each (uniquely-named) top-level variable. */
    public final Map<String, KodkarType> varTypes = new HashMap<>();

    /** Variable names that are reassigned at least once. */
    public final Set<String> reassigned = new HashSet<>();

    /** Inferred return type of each user-defined function. */
    public final Map<String, KodkarType> functionReturnTypes = new HashMap<>();

    /** Inferred parameter types of each user-defined function, indexed by position. */
    public final Map<String, KodkarType[]> functionParamTypes = new HashMap<>();

    /** Parameter names of each user function, so references in the body can resolve to params. */
    public final Map<String, List<String>> functionParamNames = new HashMap<>();

    /** Name of the function currently being visited (for resolving its parameter types). */
    public String currentFunction = null;

    public void registerFunction(String name, List<String> paramNames) {
        functionParamNames.put(name, new ArrayList<>(paramNames));
        functionParamTypes.put(name, new KodkarType[paramNames.size()]);
        functionReturnTypes.put(name, null);
    }

    /**
     * Look up a variable's inferred type — checks current function's params first, then globals.
     */
    public KodkarType lookupVariable(String name) {
        if (currentFunction != null) {
            List<String> paramNames = functionParamNames.get(currentFunction);
            if (paramNames != null) {
                int idx = paramNames.indexOf(name);
                if (idx >= 0) {
                    KodkarType t = functionParamTypes.get(currentFunction)[idx];
                    return t == null ? KodkarType.UNKNOWN : t;
                }
            }
        }
        return varTypes.get(name);
    }
}
