package com.kodkar.tests;

import com.google.inject.Injector;
import com.kodkar.KodkarStandaloneSetup;
import com.kodkar.compiler.JavaTargetGenerator;
import com.kodkar.compiler.JsTargetGenerator;
import com.kodkar.kodkar.Program;
import com.kodkar.service.InMemoryJavaCompiler;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.eclipse.emf.common.util.URI;
import org.eclipse.emf.ecore.resource.Resource;
import org.eclipse.xtext.resource.XtextResourceSet;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

/**
 * Exercises every program in corpus/ through the full Xtext parse + both target generators. Java
 * path: generate + javac (catches invalid Java / missing AST cases in JavaEmitter). JS path:
 * generate (catches missing AST cases in JsEmitter; syntactic validity is caught at run time by the
 * E2E harness when node executes the emitted source).
 */
public class CorpusTest {

    @TestFactory
    Stream<DynamicTest> everyCorpusProgramCompiles() throws IOException {
        Path corpusDir = findCorpusDir();
        Injector injector = new KodkarStandaloneSetup().createInjectorAndDoEMFRegistration();
        JavaTargetGenerator javaGenerator = new JavaTargetGenerator();
        JsTargetGenerator jsGenerator = new JsTargetGenerator();
        InMemoryJavaCompiler compiler = new InMemoryJavaCompiler();

        List<Path> files;
        try (var stream = Files.list(corpusDir)) {
            files = stream.filter(p -> p.toString().endsWith(".kod")).sorted().toList();
        }
        if (files.isEmpty()) throw new IllegalStateException("No .kod files in " + corpusDir);

        List<DynamicTest> tests = new ArrayList<>();
        for (Path file : files) {
            tests.add(
                    DynamicTest.dynamicTest(
                            file.getFileName().toString(),
                            () -> {
                                String source = Files.readString(file);
                                XtextResourceSet rs = injector.getInstance(XtextResourceSet.class);
                                Resource resource =
                                        rs.createResource(
                                                URI.createURI(
                                                        "inmemory-" + file.getFileName() + ".kod"));
                                resource.load(
                                        new ByteArrayInputStream(
                                                source.getBytes(StandardCharsets.UTF_8)),
                                        null);

                                if (!resource.getErrors().isEmpty()) {
                                    throw new AssertionError(
                                            "Parse errors in "
                                                    + file.getFileName()
                                                    + ": "
                                                    + resource.getErrors());
                                }

                                Program program = (Program) resource.getContents().get(0);
                                String javaSource = javaGenerator.generate(program);
                                compiler.compile("Main", javaSource); // throws on compile failure

                                String jsSource = jsGenerator.generate(program);
                                if (jsSource.contains("/* unknown */")) {
                                    throw new AssertionError(
                                            "JsEmitter missing case for "
                                                    + file.getFileName()
                                                    + " — output contained /* unknown */");
                                }
                            }));
        }
        return tests.stream();
    }

    private Path findCorpusDir() {
        Path cwd = Paths.get("").toAbsolutePath();
        for (int i = 0; i < 4; i++) {
            Path candidate = cwd.resolve("corpus");
            if (Files.isDirectory(candidate)) return candidate;
            cwd = cwd.getParent();
            if (cwd == null) break;
        }
        throw new IllegalStateException(
                "corpus/ directory not found relative to " + Paths.get("").toAbsolutePath());
    }
}
