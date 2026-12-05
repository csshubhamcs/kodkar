plugins {
    java
    id("org.springframework.boot") version "3.5.16"
    id("io.spring.dependency-management") version "1.1.7"
    id("com.diffplug.spotless") version "8.10.2"
}

spotless {
    java {
        target("src/com/kodkar/**/*.java", "src/main/java/**/*.java", "src/test/java/**/*.java")
        googleJavaFormat("1.36.1").aosp()
        removeUnusedImports()
        trimTrailingWhitespace()
        endWithNewline()
    }
}

group = "com.kodkar"
version = "0.1.0"

java {
    toolchain {
        languageVersion.set(JavaLanguageVersion.of(25))
    }
}

repositories {
    mavenCentral()
}

val xtextVersion = "2.44.0"

// Configuration for MWE2 code generation
val mwe2 by configurations.creating

dependencies {
    // Xtext runtime
    implementation("org.eclipse.xtext:org.eclipse.xtext:${xtextVersion}")
    implementation("org.eclipse.xtext:org.eclipse.xtext.xbase:${xtextVersion}")
    implementation("org.eclipse.xtext:org.eclipse.xtext.ide:${xtextVersion}")
    implementation("org.eclipse.xtext:org.eclipse.xtext.xbase.ide:${xtextVersion}")

    // EMF
    implementation("org.eclipse.emf:org.eclipse.emf.ecore:2.37.0")
    implementation("org.eclipse.emf:org.eclipse.emf.common:2.30.0")
    implementation("org.eclipse.emf:org.eclipse.emf.ecore.xmi:2.37.0")

    // Guice (Xtext DI)
    implementation("com.google.inject:guice:7.0.0")

    // LSP4J (Language Server Protocol)
    implementation("org.eclipse.lsp4j:org.eclipse.lsp4j:0.21.1")
    implementation("org.eclipse.lsp4j:org.eclipse.lsp4j.jsonrpc:0.21.1")

    // Spring Boot
    implementation("org.springframework.boot:spring-boot-starter-websocket")
    implementation("org.springframework.boot:spring-boot-starter-web")

    // Jackson for JSON
    implementation("com.fasterxml.jackson.core:jackson-databind")

    // Test
    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.eclipse.xtext:org.eclipse.xtext.testing:${xtextVersion}")

    // MWE2 generation dependencies
    mwe2("org.eclipse.xtext:org.eclipse.xtext.xtext.generator:${xtextVersion}")
    mwe2("org.eclipse.xtext:org.eclipse.xtext:${xtextVersion}")
    mwe2("org.eclipse.xtext:org.eclipse.xtext.xbase:${xtextVersion}")
    mwe2("org.eclipse.emf:org.eclipse.emf.mwe2.launch:2.17.0")
    mwe2("org.eclipse.emf:org.eclipse.emf.mwe2.lib:2.17.0")
    mwe2("org.eclipse.emf:org.eclipse.emf.common:2.30.0")
    mwe2("org.eclipse.emf:org.eclipse.emf.ecore:2.37.0")
    mwe2("org.eclipse.emf:org.eclipse.emf.ecore.xmi:2.37.0")
    mwe2("org.eclipse.emf:org.eclipse.emf.codegen.ecore:2.38.0")
    mwe2("org.eclipse.xtext:org.eclipse.xtext.ecore:${xtextVersion}")
    mwe2("org.eclipse.xtext:org.eclipse.xtext.common.types:${xtextVersion}")
    mwe2("org.antlr:antlr-runtime:3.2")
}

// Task to generate Xtext language infrastructure from Kodkar.xtext.
//
// Runs on the project toolchain (Java 25). Xtext 2.43 added Java 25 support to
// the MWE2 generator's type model, so the old JDK-21 pin is gone -- one JDK
// builds, generates, tests and runs everything.
tasks.register<JavaExec>("generateXtextLanguage") {
    mainClass.set("org.eclipse.emf.mwe2.launch.runtime.Mwe2Launcher")
    classpath = mwe2
    args = listOf("src/main/java/com/kodkar/GenerateKodkar.mwe2")
    workingDir = projectDir
}

// Compile depends on generated sources + Xtext convention source dirs
sourceSets {
    main {
        java {
            srcDir("src-gen")
            srcDir("src")  // Xtext stubs go in src/ not src/main/java/
            exclude("test/**")
        }
        resources {
            srcDir("src-gen")
            srcDir("src")
            exclude("test/**")
        }
    }
}

tasks.compileJava {
    dependsOn("generateXtextLanguage")
}

tasks.test {
    useJUnitPlatform()
}

// Spring Boot's `build` produces TWO artifacts: the executable boot jar and a
// dependency-less "-plain" jar. Nothing here wants the plain one, and having two
// files means every `*.jar` glob is ambiguous -- `java -jar build/libs/kodkar-*.jar`
// picks kodkar-0.1.0-plain.jar (it sorts first) and dies with "no main manifest
// attribute". Turning it off makes the glob mean exactly one thing.
tasks.named<Jar>("jar") { enabled = false }
