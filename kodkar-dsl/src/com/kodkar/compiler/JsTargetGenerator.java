package com.kodkar.compiler;

import com.kodkar.kodkar.Program;

/**
 * Kodkar AST → JavaScript source.
 *
 * <p>Unlike the Java target, no type-inference pass is needed — JS is dynamically typed. {@link
 * JsEmitter} just walks the AST with a StringBuilder.
 */
public class JsTargetGenerator implements TargetGenerator {

    @Override
    public String targetId() {
        return "js";
    }

    @Override
    public String generate(Program program) {
        return new JsEmitter().emit(program);
    }
}
