package com.hireflow.ai.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.yaml.snakeyaml.Yaml;

/**
 * Puts skill names into one comparable form, so "Spring-Boot 3", "springboot" and "Spring Boot"
 * match (docs/architecture.md §8.4). Job skills and resume skills go through the same steps:
 *
 * <ol>
 *   <li>lowercase; every character except letters, digits, {@code +} and {@code #} becomes a space
 *       (so C++ and C# stay distinct from C);</li>
 *   <li>collapse spaces and drop trailing version numbers ("java 17" → "java");</li>
 *   <li>map aliases from {@code skills-aliases.yml} to their canonical name.</li>
 * </ol>
 */
@Component
public class SkillNormalizer {

    private static final Pattern SEPARATORS = Pattern.compile("[^\\p{L}\\p{N}+#]+");
    private static final Pattern TRAILING_VERSION = Pattern.compile("( v?\\d+)+$");

    private final Map<String, String> canonicalByForm;

    public SkillNormalizer() {
        this(loadAliases("skills-aliases.yml"));
    }

    /** @param aliases canonical name → other spellings */
    public SkillNormalizer(Map<String, List<String>> aliases) {
        Map<String, String> forms = new HashMap<>();
        aliases.forEach((canonical, others) -> {
            String target = clean(canonical);
            forms.put(target, target);
            others.forEach(other -> forms.put(clean(other), target));
        });
        this.canonicalByForm = Map.copyOf(forms);
    }

    public String normalize(String skill) {
        String cleaned = clean(skill);
        return canonicalByForm.getOrDefault(cleaned, cleaned);
    }

    private static String clean(String skill) {
        String spaced = SEPARATORS.matcher(skill.toLowerCase(Locale.ROOT)).replaceAll(" ").trim();
        String withoutVersion = TRAILING_VERSION.matcher(spaced).replaceAll("").trim();
        // A bare version-like name such as "5" stays as it was rather than becoming empty.
        return withoutVersion.isEmpty() ? spaced : withoutVersion;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, List<String>> loadAliases(String path) {
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            Map<String, List<String>> loaded = new Yaml().load(in);
            return loaded == null ? Map.of() : loaded;
        } catch (IOException ex) {
            throw new UncheckedIOException("Cannot read " + path, ex);
        }
    }
}
