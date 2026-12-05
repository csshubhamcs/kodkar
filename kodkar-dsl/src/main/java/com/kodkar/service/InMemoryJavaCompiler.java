package com.kodkar.service;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.net.URI;
import java.util.Base64;
import java.util.List;
import javax.tools.*;
import org.springframework.stereotype.Component;

@Component
public class InMemoryJavaCompiler {

    public String compile(String className, String javaSource) {
        JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
        if (compiler == null) {
            throw new RuntimeException("Java compiler not available — JDK required");
        }

        DiagnosticCollector<JavaFileObject> diagnostics = new DiagnosticCollector<>();

        JavaFileObject sourceFile =
                new SimpleJavaFileObject(
                        URI.create("string:///" + className + ".java"),
                        JavaFileObject.Kind.SOURCE) {
                    @Override
                    public CharSequence getCharContent(boolean ignoreEncodingErrors) {
                        return javaSource;
                    }
                };

        ByteArrayOutputStream classBytes = new ByteArrayOutputStream();

        JavaFileManager fileManager =
                new ForwardingJavaFileManager<>(
                        compiler.getStandardFileManager(diagnostics, null, null)) {
                    @Override
                    public JavaFileObject getJavaFileForOutput(
                            Location location,
                            String className,
                            JavaFileObject.Kind kind,
                            FileObject sibling) {
                        return new SimpleJavaFileObject(
                                URI.create("bytes:///" + className + ".class"),
                                JavaFileObject.Kind.CLASS) {
                            @Override
                            public OutputStream openOutputStream() {
                                return classBytes;
                            }
                        };
                    }
                };

        JavaCompiler.CompilationTask task =
                compiler.getTask(null, fileManager, diagnostics, null, null, List.of(sourceFile));

        boolean success = task.call();
        if (!success) {
            var errors = new StringBuilder("Compilation galat:\n");
            for (Diagnostic<? extends JavaFileObject> d : diagnostics.getDiagnostics()) {
                errors.append(d.getMessage(null)).append("\n");
            }
            throw new RuntimeException(errors.toString());
        }

        return Base64.getEncoder().encodeToString(classBytes.toByteArray());
    }
}
