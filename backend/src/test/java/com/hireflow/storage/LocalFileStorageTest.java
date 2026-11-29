package com.hireflow.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import javax.crypto.SecretKey;

import com.hireflow.common.exception.NotFoundException;
import com.hireflow.security.AuthenticatedUser;
import com.hireflow.security.JwtProperties;
import com.hireflow.security.JwtService;
import com.hireflow.security.Role;
import com.hireflow.support.TestFiles;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class LocalFileStorageTest {

    private static final byte[] SECRET = new byte[32];
    private static final SecretKey KEY = Keys.hmacShaKeyFor(SECRET);
    private static final Instant NOW = Instant.parse("2026-11-29T10:00:00Z");

    @TempDir
    Path dir;

    private LocalFileStorage storageAt(Instant now) {
        Clock clock = Clock.fixed(now, ZoneOffset.UTC);
        return new LocalFileStorage(dir, "http://localhost:8080/media/", clock,
                new LocalFileLinks(KEY, Duration.ofMinutes(5), clock));
    }

    private LocalFileStorage storage() {
        return storageAt(NOW);
    }

    private static String tokenOf(TemporaryLink link) {
        return link.url().toString().substring(LocalFileLinks.PATH_PREFIX.length());
    }

    @Test
    void privateFileIsReachableOnlyThroughAVerifiedLink() {
        LocalFileStorage storage = storage();
        byte[] pdf = TestFiles.pdfWithText("hello");
        storage.storePrivateFile("resumes/a.pdf", pdf, FileType.PDF);

        TemporaryLink link = storage.privateFileLink("resumes/a.pdf", "cv.pdf");

        assertThat(link.url().toString()).startsWith("/api/v1/files/");
        assertThat(link.expiresAt()).isEqualTo(NOW.plus(Duration.ofMinutes(5)));
        LocalFileLinks.Grant grant = storage.verifyLink(tokenOf(link)).orElseThrow();
        assertThat(grant).isEqualTo(new LocalFileLinks.Grant("resumes/a.pdf", "cv.pdf"));
        assertThat(storage.readPrivateFile(grant.storageKey())).isEqualTo(pdf);
    }

    @Test
    void privateFilesCannotBeOverwrittenAndDeletedOnesHaveNoLink() {
        LocalFileStorage storage = storage();
        byte[] pdf = TestFiles.pdfWithText("hello");
        storage.storePrivateFile("resumes/a.pdf", pdf, FileType.PDF);

        assertThatThrownBy(() -> storage.storePrivateFile("resumes/a.pdf", pdf, FileType.PDF))
                .isInstanceOf(IllegalStateException.class);

        storage.deletePrivateFile("resumes/a.pdf");
        assertThatThrownBy(() -> storage.privateFileLink("resumes/a.pdf", "cv.pdf")).isInstanceOf(NotFoundException.class);
    }

    @Test
    void tamperedExpiredAndForeignTokensAreRejected() {
        LocalFileStorage storage = storage();
        storage.storePrivateFile("resumes/b.pdf", TestFiles.pdfWithText("x"), FileType.PDF);
        String token = tokenOf(storage.privateFileLink("resumes/b.pdf", "cv.pdf"));

        // Tampered: change one character of the signature.
        String tampered = token.substring(0, token.length() - 2) + (token.endsWith("A") ? "BB" : "AA");
        assertThat(storage.verifyLink(tampered)).isEmpty();

        // Expired: the same token checked six minutes later.
        assertThat(storageAt(NOW.plus(Duration.ofMinutes(6))).verifyLink(token)).isEmpty();

        // A normal access token (issuer "hireflow") is not a file link, even though it uses the same key.
        String accessToken = new JwtService(
                new JwtProperties(java.util.Base64.getEncoder().encodeToString(SECRET), Duration.ofMinutes(15), Duration.ofDays(7), "hireflow"),
                Clock.fixed(NOW, ZoneOffset.UTC))
                .issue(new AuthenticatedUser(UUID.randomUUID(), "a@b.test", Role.HR_ADMIN, UUID.randomUUID()));
        assertThat(storage.verifyLink(accessToken)).isEmpty();

        assertThat(storage.verifyLink("garbage")).isEmpty();
    }

    @Test
    void privateFilesAreOutsideThePublicFolder() {
        storage().storePrivateFile("resumes/b.pdf", TestFiles.pdfWithText("x"), FileType.PDF);

        assertThat(dir.resolve("private/resumes/b.pdf")).exists();
        assertThat(dir.resolve("public")).doesNotExist();
    }

    @Test
    void publicImageGetsAVersionedUrlAndReplacingItRemovesTheOldExtension() {
        LocalFileStorage storage = storage();

        String url = storage.storePublicImage("companies/1/logo", TestFiles.PNG, FileType.PNG);
        assertThat(url).isEqualTo("http://localhost:8080/media/companies/1/logo.png?v=" + NOW.toEpochMilli());

        storage.storePublicImage("companies/1/logo", TestFiles.JPEG, FileType.JPEG);
        assertThat(dir.resolve("public/companies/1/logo.png")).doesNotExist();
        assertThat(dir.resolve("public/companies/1/logo.jpg")).exists();

        storage.deletePublicImage("companies/1/logo");
        assertThat(dir.resolve("public/companies/1/logo.jpg")).doesNotExist();
    }

    @Test
    void keysCannotEscapeTheStorageDirectory() throws Exception {
        Path secret = Files.writeString(dir.resolve("secret.txt"), "top secret");
        LocalFileStorage storage = storage();
        byte[] content = {1};

        assertThatThrownBy(() -> storage.privateFileLink("../secret.txt", "x"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> storage.readPrivateFile("../secret.txt"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> storage.storePrivateFile("../../escape.pdf", content, FileType.PDF))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(secret).hasContent("top secret");
    }
}
