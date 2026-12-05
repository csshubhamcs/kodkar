package com.kodkar.validation;

import com.kodkar.kodkar.*;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.eclipse.emf.ecore.EObject;
import org.eclipse.emf.ecore.EStructuralFeature;
import org.eclipse.xtext.nodemodel.ICompositeNode;
import org.eclipse.xtext.nodemodel.ILeafNode;
import org.eclipse.xtext.nodemodel.util.NodeModelUtils;
import org.eclipse.xtext.validation.Check;

public class KodkarValidator extends AbstractKodkarValidator {

    public static final String DUPLICATE_FUNCTION = "duplicateFunction";
    public static final String RETURN_OUTSIDE_FUNCTION = "returnOutsideFunction";
    public static final String DUPLICATE_DECLARATION = "duplicateDeclaration";
    public static final String UNDECLARED_VARIABLE = "undeclaredVariable";

    @Check
    public void checkDuplicateFunctions(FunctionDecl decl) {
        if (decl.eContainer() instanceof Program program) {
            long count =
                    program.getStatements().stream()
                            .filter(s -> s instanceof FunctionDecl)
                            .map(s -> (FunctionDecl) s)
                            .filter(f -> f.getName().equals(decl.getName()))
                            .count();
            if (count > 1) {
                error(
                        "Galat: '"
                                + decl.getName()
                                + "' kaam pehle se define hai! (Function already defined)",
                        KodkarPackage.Literals.FUNCTION_DECL__NAME,
                        DUPLICATE_FUNCTION);
            }
        }
    }

    @Check
    public void checkReturnInsideFunction(ReturnStatement ret) {
        EObject container = ret.eContainer();
        while (container != null) {
            if (container instanceof FunctionDecl) return;
            container = container.eContainer();
        }
        error(
                "Galat: 'wapas' sirf kaam ke andar use karo! (Return only inside functions)",
                KodkarPackage.Literals.RETURN_STATEMENT__VALUE,
                RETURN_OUTSIDE_FUNCTION);
    }

    /**
     * The grammar collapses {@code manlo x = ...} (declaration) and {@code x = ...} (reassignment)
     * into a single {@link VariableDecl} AST type. We distinguish them syntactically via {@link
     * NodeModelUtils}, then check:
     *
     * <ul>
     *   <li>{@code manlo x} twice in accessible scope → {@link #DUPLICATE_DECLARATION}
     *   <li>Bare {@code x = ...} with no prior declaration → {@link #UNDECLARED_VARIABLE}
     * </ul>
     */
    @Check
    public void checkVariableDecl(VariableDecl v) {
        String name = v.getName();
        if (name == null) return;

        boolean isDeclaration = isManloDeclaration(v);
        Set<String> inScope = collectDeclarationsBefore(v);

        if (isDeclaration && inScope.contains(name)) {
            error(
                    "Galat: '"
                            + name
                            + "' pehle se declare ho chuki hai. Dobara 'manlo' mat likho — "
                            + "sidha '"
                            + name
                            + " = ...' likho. (Variable already declared)",
                    KodkarPackage.Literals.VARIABLE_DECL__NAME,
                    DUPLICATE_DECLARATION);
        } else if (!isDeclaration && !inScope.contains(name)) {
            error(
                    "Galat: '"
                            + name
                            + "' declare nahi hui. Pehle 'manlo "
                            + name
                            + " = ...' likho. (Undeclared variable)",
                    KodkarPackage.Literals.VARIABLE_DECL__NAME,
                    UNDECLARED_VARIABLE);
        }
    }

    /**
     * Returns {@code true} if this VariableDecl was written with the leading {@code manlo} keyword
     * (a fresh declaration) as opposed to a bare reassignment.
     */
    private boolean isManloDeclaration(VariableDecl v) {
        ICompositeNode node = NodeModelUtils.getNode(v);
        if (node == null) return true;
        for (ILeafNode leaf : node.getLeafNodes()) {
            if (leaf.isHidden()) continue;
            return "manlo".equals(leaf.getText());
        }
        return true;
    }

    /**
     * Collects names in scope at {@code v}'s position: all {@code manlo} declarations appearing
     * before {@code v} in any enclosing block, plus function parameters and for-loop variables of
     * enclosing ForLoop/FunctionDecl containers.
     */
    private Set<String> collectDeclarationsBefore(VariableDecl v) {
        Set<String> result = new HashSet<>();
        EObject current = v;
        EObject parent = v.eContainer();

        while (parent != null) {
            List<? extends Statement> siblings = siblingsOf(current, parent);

            if (parent instanceof FunctionDecl f) {
                for (String p : f.getParams()) result.add(p);
            } else if (parent instanceof ForLoop l) {
                if (l.getName() != null) result.add(l.getName());
            }

            if (siblings != null) {
                for (Statement sib : siblings) {
                    if (sib == current) break;
                    if (sib instanceof VariableDecl vd
                            && vd.getName() != null
                            && isManloDeclaration(vd)) {
                        result.add(vd.getName());
                    }
                }
            }

            current = parent;
            parent = parent.eContainer();
        }

        return result;
    }

    /** Finds the statement list containing {@code current} within {@code parent}. */
    private List<? extends Statement> siblingsOf(EObject current, EObject parent) {
        if (parent instanceof Program p) return p.getStatements();
        if (parent instanceof FunctionDecl f) return f.getBody();
        if (parent instanceof WhileLoop w) return w.getBody();
        if (parent instanceof ForLoop l) return l.getBody();
        if (parent instanceof ElseIfBlock ei) return ei.getBody();
        if (parent instanceof IfStatement ifs) {
            EStructuralFeature feat = current.eContainingFeature();
            if (feat == KodkarPackage.Literals.IF_STATEMENT__THEN_BLOCK) return ifs.getThenBlock();
            if (feat == KodkarPackage.Literals.IF_STATEMENT__ELSE_BLOCK) return ifs.getElseBlock();
        }
        return null;
    }
}
