package com.hireflow.ai.gemini;

import java.util.regex.Pattern;

import com.hireflow.ai.config.AiProperties;
import com.hireflow.ai.dto.ResumeExtraction;
import com.hireflow.ai.port.ExtractionException;
import com.hireflow.ai.port.ExtractionException.Reason;
import com.hireflow.ai.port.ResumeExtractor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.ResponseEntity;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.google.genai.GoogleGenAiChatOptions;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

/**
 * {@link ResumeExtractor} on Google Gemini through Spring AI's {@link ChatClient}.
 *
 * <ul>
 *   <li>{@code .responseEntity(ResumeExtraction.class)} sends the record's JSON schema with the
 *       request and maps the reply back into the record.</li>
 *   <li>The resume goes in the user message only, between markers; the system prompt says it is
 *       data (prompt-injection defence, docs/architecture.md §8.8).</li>
 *   <li>Low temperature: extraction should be repeatable, not creative.</li>
 * </ul>
 */
@Slf4j
@Component
public class GeminiResumeExtractor implements ResumeExtractor {

    public static final String PROMPT_VERSION = "resume-extraction-v1";

    /** A resume must not be able to close our marker and pose as the system. */
    private static final Pattern MARKERS = Pattern.compile("RESUME (START|END)", Pattern.CASE_INSENSITIVE);

    private final ChatClient chatClient;
    private final Resource systemPrompt;
    private final String configuredModel;
    private final int maxChars;

    public GeminiResumeExtractor(ChatClient.Builder chatClientBuilder,
                                 @Value("classpath:prompts/" + PROMPT_VERSION + ".st") Resource systemPrompt,
                                 @Value("${spring.ai.google.genai.chat.options.model}") String configuredModel,
                                 AiProperties properties) {
        this.chatClient = chatClientBuilder.build();
        this.systemPrompt = systemPrompt;
        this.configuredModel = configuredModel;
        this.maxChars = properties.maxResumeChars();
    }

    @Override
    public Result extract(String resumeText) {
        ResponseEntity<ChatResponse, ResumeExtraction> reply;
        try {
            reply = chatClient.prompt()
                    .system(systemPrompt)
                    .user(userMessage(resumeText))
                    .options(GoogleGenAiChatOptions.builder()
                            .temperature(0.1)
                            .responseMimeType("application/json")
                            .build())
                    .call()
                    .responseEntity(ResumeExtraction.class);
        } catch (RuntimeException ex) {
            // Never log the resume text: it is personal data.
            log.warn("Gemini resume extraction failed: {}", ex.toString());
            throw new ExtractionException(classify(ex), "The AI provider call failed", ex);
        }
        if (reply.entity() == null) {
            throw new ExtractionException(Reason.INVALID_OUTPUT, "The AI reply was empty", null);
        }
        return new Result(reply.entity(), modelOf(reply.response()), PROMPT_VERSION);
    }

    @Override
    public String promptVersion() {
        return PROMPT_VERSION;
    }

    String userMessage(String resumeText) {
        String text = resumeText.length() > maxChars ? resumeText.substring(0, maxChars) : resumeText;
        return "RESUME START\n" + MARKERS.matcher(text).replaceAll("[removed]") + "\nRESUME END";
    }

    private String modelOf(ChatResponse response) {
        String model = response == null || response.getMetadata() == null ? null : response.getMetadata().getModel();
        return model == null || model.isBlank() ? configuredModel : model;
    }

    /** JSON that doesn't fit the record surfaces as a Jackson or conversion error; anything else is the provider. */
    private static Reason classify(RuntimeException ex) {
        for (Throwable t = ex; t != null; t = t.getCause()) {
            String name = t.getClass().getName();
            if (name.startsWith("com.fasterxml.jackson") || name.contains("Conversion")) {
                return Reason.INVALID_OUTPUT;
            }
        }
        return Reason.PROVIDER_ERROR;
    }
}
