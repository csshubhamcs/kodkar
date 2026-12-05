package com.kodkar.compiler;

import com.kodkar.kodkar.Program;

/**
 * Kodkar AST → idiomatic Java source.
 *
 * <p>Three-pass pipeline: {@link TypeInference} populates a {@link TypeEnv} via fixpoint iteration,
 * then {@link JavaEmitter} reads that env to emit native Java primitives (long, double, String,
 * boolean) instead of Object + runtime helpers wherever possible.
 */
public class JavaTargetGenerator implements TargetGenerator {

    @Override
    public String targetId() {
        return "java";
    }

    @Override
    public String generate(Program program) {
        TypeEnv env = new TypeEnv();
        TypeInference inference = new TypeInference(env);
        inference.run(program);
        return new JavaEmitter(env, inference).emit(program);
    }
}
