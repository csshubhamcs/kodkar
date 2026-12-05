package com.kodkar.service;

import com.google.inject.Injector;
import com.kodkar.compiler.JavaTargetGenerator;
import com.kodkar.compiler.JsTargetGenerator;
import com.kodkar.ide.KodkarIdeSetup;
import com.kodkar.kodkar.Program;
import jakarta.annotation.PostConstruct;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.eclipse.emf.common.util.URI;
import org.eclipse.emf.ecore.resource.Resource;
import org.eclipse.xtext.resource.XtextResourceSet;
import org.eclipse.xtext.util.CancelIndicator;
import org.eclipse.xtext.validation.CheckMode;
import org.eclipse.xtext.validation.IResourceValidator;
import org.eclipse.xtext.validation.Issue;
import org.springframework.stereotype.Service;

@Service
public class KodkarLanguageService {

    private final KodkarConfigLoader configLoader;
    private final InMemoryJavaCompiler javaCompiler;
    private final JavaRunner javaRunner;
    private final JavaTargetGenerator javaGenerator = new JavaTargetGenerator();
    private final JsTargetGenerator jsGenerator = new JsTargetGenerator();
    private Injector injector;

    public KodkarLanguageService(
            KodkarConfigLoader configLoader,
            InMemoryJavaCompiler javaCompiler,
            JavaRunner javaRunner) {
        this.configLoader = configLoader;
        this.javaCompiler = javaCompiler;
        this.javaRunner = javaRunner;
    }

    @PostConstruct
    public void init() {
        injector = new KodkarIdeSetup().createInjectorAndDoEMFRegistration();
    }

    public Map<String, Object> hover(String word) {
        return configLoader.getHover(word);
    }

    public List<Map<String, Object>> complete(String prefix) {
        return configLoader.getCompletions(prefix);
    }

    public List<Map<String, String>> validate(String source) {
        Resource resource = parseSource(source);
        IResourceValidator validator = injector.getInstance(IResourceValidator.class);
        List<Issue> issues = validator.validate(resource, CheckMode.ALL, CancelIndicator.NullImpl);

        List<Map<String, String>> diagnostics = new ArrayList<>();
        for (Issue issue : issues) {
            diagnostics.add(
                    Map.of(
                            "severity", issue.getSeverity().name(),
                            "message", issue.getMessage(),
                            "line", String.valueOf(issue.getLineNumber()),
                            "column", String.valueOf(issue.getColumn())));
        }
        return diagnostics;
    }

    public CompileResult compileToJava(String source) {
        return compileToJava(source, "");
    }

    public CompileResult compileToJava(String source, String stdin) {
        var compiled = compileSource(source);
        RunResult runResult = javaRunner.run("Main", compiled.bytes(), stdin);
        return new CompileResult(compiled.javaSource(), runResult.output(), runResult.error());
    }

    /**
     * Interactive compile+run. {@code bridge} receives streamed stdout and is asked for input each
     * time the program blocks on {@code pucho(...)}.
     */
    public CompileResult compileToJavaInteractive(String source, JavaRunner.IoBridge bridge) {
        var compiled = compileSource(source);
        RunResult runResult = javaRunner.runInteractive("Main", compiled.bytes(), bridge);
        return new CompileResult(compiled.javaSource(), runResult.output(), runResult.error());
    }

    /**
     * Generates JavaScript source from Kodkar. The browser runs the returned string in a sandboxed
     * iframe — no server-side execution.
     */
    public String generateJs(String source) {
        Resource resource = parseSource(source);
        if (!resource.getErrors().isEmpty()) {
            var errors = new StringBuilder("Parse galat:\n");
            for (Resource.Diagnostic d : resource.getErrors()) {
                errors.append("Line ")
                        .append(d.getLine())
                        .append(": ")
                        .append(d.getMessage())
                        .append("\n");
            }
            throw new RuntimeException(errors.toString());
        }
        Program program = (Program) resource.getContents().get(0);
        return jsGenerator.generate(program);
    }

    private record Compiled(String javaSource, byte[] bytes) {}

    private Compiled compileSource(String source) {
        Resource resource = parseSource(source);
        if (!resource.getErrors().isEmpty()) {
            var errors = new StringBuilder("Parse galat:\n");
            for (Resource.Diagnostic d : resource.getErrors()) {
                errors.append("Line ")
                        .append(d.getLine())
                        .append(": ")
                        .append(d.getMessage())
                        .append("\n");
            }
            throw new RuntimeException(errors.toString());
        }
        Program program = (Program) resource.getContents().get(0);
        String javaSource = javaGenerator.generate(program);
        String classBytes = javaCompiler.compile("Main", javaSource);
        return new Compiled(javaSource, java.util.Base64.getDecoder().decode(classBytes));
    }

    private Resource parseSource(String source) {
        XtextResourceSet resourceSet = injector.getInstance(XtextResourceSet.class);
        Resource resource = resourceSet.createResource(URI.createURI("inmemory.kod"));
        try {
            resource.load(new ByteArrayInputStream(source.getBytes(StandardCharsets.UTF_8)), null);
        } catch (Exception e) {
            throw new RuntimeException("Parse error: " + e.getMessage(), e);
        }
        return resource;
    }
}
