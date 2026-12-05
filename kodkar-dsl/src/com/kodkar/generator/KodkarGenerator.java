package com.kodkar.generator;

import org.eclipse.emf.ecore.resource.Resource;
import org.eclipse.xtext.generator.AbstractGenerator;
import org.eclipse.xtext.generator.IFileSystemAccess2;
import org.eclipse.xtext.generator.IGeneratorContext;

/**
 * Xtext file-system generator stub. Required by AbstractKodkarRuntimeModule (IGenerator2 binding).
 * Actual code generation is handled by {@link com.kodkar.compiler.JavaTargetGenerator}.
 */
public class KodkarGenerator extends AbstractGenerator {

    @Override
    public void doGenerate(Resource resource, IFileSystemAccess2 fsa, IGeneratorContext context) {
        // Intentionally empty — generation happens in KodkarLanguageService at runtime,
        // not during Xtext's file-save workflow.
    }
}
