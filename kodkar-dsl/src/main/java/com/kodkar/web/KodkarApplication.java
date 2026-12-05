package com.kodkar.web;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication(scanBasePackages = "com.kodkar")
public class KodkarApplication {
    public static void main(String[] args) {
        SpringApplication.run(KodkarApplication.class, args);
    }
}
