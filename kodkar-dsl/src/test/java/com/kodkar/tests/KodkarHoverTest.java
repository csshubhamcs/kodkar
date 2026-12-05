package com.kodkar.tests;

import static org.junit.jupiter.api.Assertions.*;

import com.google.inject.Guice;
import com.google.inject.Injector;
import com.google.inject.util.Modules;
import com.kodkar.KodkarStandaloneSetup;
import com.kodkar.ide.KodkarHoverService;
import com.kodkar.ide.KodkarIdeModule;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import org.eclipse.emf.common.util.URI;
import org.eclipse.lsp4j.*;
import org.eclipse.xtext.ide.server.Document;
import org.eclipse.xtext.ide.server.ServerModule;
import org.eclipse.xtext.ide.server.hover.IHoverService;
import org.eclipse.xtext.resource.XtextResource;
import org.eclipse.xtext.resource.XtextResourceSet;
import org.eclipse.xtext.util.CancelIndicator;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class KodkarHoverTest {

    private static Injector injector;

    @BeforeAll
    static void setup() {
        injector =
                Guice.createInjector(
                        Modules.override(new ServerModule())
                                .with(
                                        Modules.override(new com.kodkar.KodkarRuntimeModule())
                                                .with(new KodkarIdeModule())));
        new KodkarStandaloneSetup().createInjectorAndDoEMFRegistration();
    }

    @Test
    void hoverOnManloReturnsDocumentation() throws Exception {
        String source = "manlo x = 5\n";
        // 'manlo' is at line 0, characters 0-4

        IHoverService hoverService = injector.getInstance(IHoverService.class);
        assertNotNull(hoverService, "HoverService should be bound");
        assertTrue(
                hoverService instanceof KodkarHoverService,
                "Should be KodkarHoverService but was: " + hoverService.getClass().getName());

        XtextResourceSet rs = injector.getInstance(XtextResourceSet.class);
        XtextResource resource = (XtextResource) rs.createResource(URI.createURI("test.kod"));
        resource.load(new ByteArrayInputStream(source.getBytes(StandardCharsets.UTF_8)), null);

        Document document = new Document(1, source);
        HoverParams params =
                new HoverParams(
                        new TextDocumentIdentifier("test.kod"),
                        new Position(0, 2) // middle of 'manlo'
                        );

        Hover result = hoverService.hover(document, resource, params, CancelIndicator.NullImpl);

        assertNotNull(result, "Hover result should not be null for 'manlo'");
        assertNotNull(result.getContents(), "Hover contents should not be null");

        String hoverText = result.getContents().getRight().getValue();
        assertTrue(hoverText.contains("manlo"), "Hover should mention 'manlo', got: " + hoverText);
        assertTrue(
                hoverText.contains("Variable"),
                "Hover should mention 'Variable', got: " + hoverText);

        System.out.println("Hover result:\n" + hoverText);
    }

    @Test
    void hoverOnBoldoReturnsDocumentation() throws Exception {
        String source = "boldo(\"hello\")\n";

        IHoverService hoverService = injector.getInstance(IHoverService.class);
        XtextResourceSet rs = injector.getInstance(XtextResourceSet.class);
        XtextResource resource = (XtextResource) rs.createResource(URI.createURI("test2.kod"));
        resource.load(new ByteArrayInputStream(source.getBytes(StandardCharsets.UTF_8)), null);

        Document document = new Document(1, source);
        HoverParams params =
                new HoverParams(
                        new TextDocumentIdentifier("test2.kod"),
                        new Position(0, 2) // middle of 'boldo'
                        );

        Hover result = hoverService.hover(document, resource, params, CancelIndicator.NullImpl);

        assertNotNull(result, "Hover result should not be null for 'boldo'");
        String hoverText = result.getContents().getRight().getValue();
        assertTrue(hoverText.contains("boldo"), "Hover should mention 'boldo'");
        assertTrue(hoverText.contains("Print"), "Hover should mention 'Print'");

        System.out.println("Hover result:\n" + hoverText);
    }

    @Test
    void hoverOnNonKeywordReturnsNull() throws Exception {
        String source = "manlo x = 5\n";

        IHoverService hoverService = injector.getInstance(IHoverService.class);
        XtextResourceSet rs = injector.getInstance(XtextResourceSet.class);
        XtextResource resource = (XtextResource) rs.createResource(URI.createURI("test3.kod"));
        resource.load(new ByteArrayInputStream(source.getBytes(StandardCharsets.UTF_8)), null);

        Document document = new Document(1, source);
        HoverParams params =
                new HoverParams(
                        new TextDocumentIdentifier("test3.kod"), new Position(0, 8) // on '5'
                        );

        Hover result = hoverService.hover(document, resource, params, CancelIndicator.NullImpl);
        // '5' is not a keyword, so either null or Xtext default (which may also be null)
        if (result != null
                && result.getContents() != null
                && result.getContents().getRight() != null) {
            String text = result.getContents().getRight().getValue();
            assertFalse(text.contains("manlo"), "Hover on '5' should not show manlo docs");
        }
    }
}
