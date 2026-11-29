package com.hireflow.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;

/**
 * Turns on {@code @Async}. Methods run on Spring Boot's auto-configured {@code applicationTaskExecutor},
 * sized by {@code spring.task.execution.*}. Async code has no logged-in user: pass the company id along.
 */
@Configuration
@EnableAsync
public class AsyncConfig {
}
