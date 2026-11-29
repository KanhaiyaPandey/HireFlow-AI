package com.hireflow.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Turns on {@code @Async} and {@code @Scheduled}. Async methods run on Spring Boot's auto-configured
 * {@code applicationTaskExecutor}, sized by {@code spring.task.execution.*}. Background code has no
 * logged-in user: pass the company id along.
 */
@Configuration
@EnableAsync
@EnableScheduling
public class AsyncConfig {
}
