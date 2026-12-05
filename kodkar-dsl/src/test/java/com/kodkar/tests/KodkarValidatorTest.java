package com.kodkar.tests;

import static org.junit.jupiter.api.Assertions.*;

import com.google.inject.Injector;
import com.kodkar.KodkarStandaloneSetup;
import com.kodkar.validation.KodkarValidator;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.eclipse.emf.common.util.URI;
import org.eclipse.emf.ecore.resource.Resource;
import org.eclipse.xtext.resource.XtextResourceSet;
import org.eclipse.xtext.util.CancelIndicator;
import org.eclipse.xtext.validation.CheckMode;
import org.eclipse.xtext.validation.IResourceValidator;
import org.eclipse.xtext.validation.Issue;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * Guards {@link KodkarValidator}'s distinction between {@code manlo}-declarations and bare
 * reassignments. The grammar produces {@code VariableDecl} for both, so the validator relies on
 * node-model inspection — these tests prevent regressions there.
 */
class KodkarValidatorTest {

    private static Injector injector;
    private static int resourceId = 0;

    @BeforeAll
    static void setup() {
        injector = new KodkarStandaloneSetup().createInjectorAndDoEMFRegistration();
    }

    private List<Issue> validate(String source) throws Exception {
        XtextResourceSet rs = injector.getInstance(XtextResourceSet.class);
        Resource resource =
                rs.createResource(URI.createURI("validator-test-" + (++resourceId) + ".kod"));
        resource.load(new ByteArrayInputStream(source.getBytes(StandardCharsets.UTF_8)), null);
        IResourceValidator validator = injector.getInstance(IResourceValidator.class);
        return validator.validate(resource, CheckMode.ALL, CancelIndicator.NullImpl);
    }

    private static boolean hasIssue(List<Issue> issues, String code) {
        return issues.stream().anyMatch(i -> code.equals(i.getCode()));
    }

    @Test
    void reassignmentInWhileLoopIsClean() throws Exception {
        List<Issue> issues =
                validate("manlo i = 0\njabtak (i < 5) {\n  boldo(i)\n  i = i + 1\n}\n");
        assertFalse(
                hasIssue(issues, KodkarValidator.DUPLICATE_DECLARATION),
                "reassignment must not be flagged as duplicate declaration");
        assertFalse(
                hasIssue(issues, KodkarValidator.UNDECLARED_VARIABLE),
                "reassignment to prior manlo must not be flagged as undeclared");
    }

    @Test
    void manloTwiceOnSameNameErrors() throws Exception {
        List<Issue> issues = validate("manlo x = 1\nmanlo x = 2\n");
        assertTrue(
                hasIssue(issues, KodkarValidator.DUPLICATE_DECLARATION),
                "double manlo on same name must error");
    }

    @Test
    void manloInsideLoopShadowingOuterErrors() throws Exception {
        List<Issue> issues = validate("manlo i = 0\njabtak (i < 5) {\n  manlo i = i + 1\n}\n");
        assertTrue(
                hasIssue(issues, KodkarValidator.DUPLICATE_DECLARATION),
                "redeclaring an outer variable inside a loop must error");
    }

    @Test
    void bareAssignmentWithoutDeclarationErrors() throws Exception {
        List<Issue> issues = validate("x = 5\nboldo(x)\n");
        assertTrue(
                hasIssue(issues, KodkarValidator.UNDECLARED_VARIABLE),
                "assigning an undeclared variable must error");
    }

    @Test
    void forLoopVariableIsInScope() throws Exception {
        List<Issue> issues = validate("chalao i = 1 se 5 {\n  boldo(i)\n  i = i * 2\n}\n");
        assertFalse(
                hasIssue(issues, KodkarValidator.UNDECLARED_VARIABLE),
                "for-loop variable must be treated as declared inside the body");
    }

    @Test
    void functionParamCanBeReassigned() throws Exception {
        List<Issue> issues = validate("kaam foo(x) {\n  x = x + 1\n  wapas x\n}\nboldo(foo(5))\n");
        assertFalse(
                hasIssue(issues, KodkarValidator.UNDECLARED_VARIABLE),
                "reassigning a function parameter must not be flagged");
    }
}
