package com.kodkar.ide;

import com.google.inject.Injector;
import com.kodkar.kodkar.Program;
import jakarta.annotation.PostConstruct;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import org.eclipse.emf.common.util.URI;
import org.eclipse.emf.ecore.resource.Resource;
import org.eclipse.xtext.resource.XtextResourceSet;
import org.springframework.stereotype.Component;

/**
 * Thin wrapper around the Xtext injector for parsing Kodkar source strings into AST nodes. Used by
 * the LSP extension services (inlay hints, signature help) that need a full parse without going
 * through {@link com.kodkar.service.KodkarLanguageService} (which also compiles and runs).
 */
@Component
public class KodkarParser {

    private Injector injector;

    @PostConstruct
    public void init() {
        injector = new KodkarIdeSetup().createInjectorAndDoEMFRegistration();
    }

    /**
     * Parse source into a {@link Program}, or return null on hard failure. Partial parses return.
     */
    public Program parse(String source) {
        if (source == null) return null;
        try {
            XtextResourceSet resourceSet = injector.getInstance(XtextResourceSet.class);
            Resource resource = resourceSet.createResource(URI.createURI("lsp.kod"));
            resource.load(new ByteArrayInputStream(source.getBytes(StandardCharsets.UTF_8)), null);
            if (resource.getContents().isEmpty()) return null;
            return (Program) resource.getContents().get(0);
        } catch (Exception e) {
            return null;
        }
    }
}
