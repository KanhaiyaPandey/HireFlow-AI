package com.hireflow.storage;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.DirectoryStream;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Clock;

import com.hireflow.common.exception.NotFoundException;

/**
 * Files on local disk, for development and tests.
 *
 * <pre>
 * {dir}/public/companies/{id}/logo.png   served at {publicBaseUrl}/companies/{id}/logo.png
 * {dir}/private/resumes/{uuid}.pdf       only through a signed link: /api/v1/files/{token}
 * </pre>
 */
public class LocalFileStorage implements FileStorage {

    private final Path publicRoot;
    private final Path privateRoot;
    private final String publicBaseUrl;
    private final Clock clock;
    private final LocalFileLinks links;

    public LocalFileStorage(Path dir, String publicBaseUrl, Clock clock, LocalFileLinks links) {
        Path root = dir.toAbsolutePath().normalize();
        this.publicRoot = root.resolve("public");
        this.privateRoot = root.resolve("private");
        this.publicBaseUrl = publicBaseUrl.replaceAll("/+$", "");
        this.clock = clock;
        this.links = links;
    }

    public Path publicRoot() {
        return publicRoot;
    }

    @Override
    public String storePublicImage(String key, byte[] bytes, FileType type) {
        deletePublicImage(key); // a new logo may have a different extension than the old one
        String fileKey = key + "." + type.extension();
        write(resolve(publicRoot, fileKey), bytes, false);
        // The version parameter changes on every upload, so browsers fetch the new image.
        return publicBaseUrl + "/" + fileKey + "?v=" + clock.millis();
    }

    @Override
    public void deletePublicImage(String key) {
        Path target = resolve(publicRoot, key);
        Path parent = target.getParent();
        if (!Files.isDirectory(parent)) {
            return;
        }
        try (DirectoryStream<Path> siblings = Files.newDirectoryStream(parent, target.getFileName() + ".*")) {
            for (Path sibling : siblings) {
                Files.deleteIfExists(sibling);
            }
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    @Override
    public void storePrivateFile(String key, byte[] bytes, FileType type) {
        write(resolve(privateRoot, key), bytes, true);
    }

    @Override
    public TemporaryLink privateFileLink(String key, String downloadName) {
        if (!Files.isRegularFile(resolve(privateRoot, key))) {
            throw new NotFoundException("The file is no longer available");
        }
        return links.create(key, downloadName);
    }

    /** Checks a link token; used by LocalFileController. Not part of FileStorage. */
    public java.util.Optional<LocalFileLinks.Grant> verifyLink(String token) {
        return links.verify(token);
    }

    /** The bytes behind a verified link, for LocalFileController. Not part of FileStorage. */
    public byte[] readPrivateFile(String key) {
        try {
            return Files.readAllBytes(resolve(privateRoot, key));
        } catch (java.nio.file.NoSuchFileException ex) {
            throw new NotFoundException("The file is no longer available");
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    @Override
    public void deletePrivateFile(String key) {
        try {
            Files.deleteIfExists(resolve(privateRoot, key));
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    /** Refuses any key that would escape the storage directory (e.g. "../../etc/passwd"). */
    private static Path resolve(Path root, String key) {
        Path target = root.resolve(key).normalize();
        if (!target.startsWith(root) || target.equals(root)) {
            throw new IllegalArgumentException("Invalid storage key: " + key);
        }
        return target;
    }

    private static void write(Path target, byte[] bytes, boolean failIfExists) {
        try {
            Files.createDirectories(target.getParent());
            if (failIfExists) {
                Files.write(target, bytes, StandardOpenOption.CREATE_NEW);
            } else {
                Files.write(target, bytes);
            }
        } catch (FileAlreadyExistsException ex) {
            throw new IllegalStateException("Storage key already exists: " + target.getFileName(), ex);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }
}
