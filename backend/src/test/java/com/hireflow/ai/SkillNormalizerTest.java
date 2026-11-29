package com.hireflow.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.hireflow.ai.service.SkillNormalizer;
import org.junit.jupiter.api.Test;

class SkillNormalizerTest {

    private final SkillNormalizer normalizer = new SkillNormalizer();

    @Test
    void spellingsAndAliasesMeetOnOneName() {
        assertThat(normalizer.normalize("Spring Boot")).isEqualTo("spring boot");
        assertThat(normalizer.normalize("spring-boot")).isEqualTo("spring boot");
        assertThat(normalizer.normalize("SpringBoot")).isEqualTo("spring boot");
        assertThat(normalizer.normalize("  Spring   Boot 3 ")).isEqualTo("spring boot");
        assertThat(normalizer.normalize("Postgres")).isEqualTo(normalizer.normalize("PostgreSQL"));
        assertThat(normalizer.normalize("JS")).isEqualTo("javascript");
        assertThat(normalizer.normalize("Node.js")).isEqualTo(normalizer.normalize("nodejs"));
        assertThat(normalizer.normalize("k8s")).isEqualTo("kubernetes");
    }

    @Test
    void versionsAreDroppedButLanguagesThatDifferOnlyBySymbolsStayApart() {
        assertThat(normalizer.normalize("Java 17")).isEqualTo("java");
        assertThat(normalizer.normalize("Python3")).isEqualTo("python");
        assertThat(normalizer.normalize("C++")).isEqualTo("c++");
        assertThat(normalizer.normalize("C#")).isEqualTo("c#");
        assertThat(normalizer.normalize("C")).isEqualTo("c");
        assertThat(normalizer.normalize("Java")).isNotEqualTo(normalizer.normalize("JavaScript"));
    }
}
