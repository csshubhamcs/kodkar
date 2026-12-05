package com.kodkar.compiler;

import com.kodkar.kodkar.Program;

public interface TargetGenerator {
    String generate(Program program);

    String targetId();
}
