package com.hireflow.storage;

import com.hireflow.common.exception.NotFoundException;
import io.swagger.v3.oas.annotations.Hidden;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * Serves private files behind a signed link when storage is local (development). Public in
 * SecurityConfig: the signed token IS the permission, issued only after ResumeService checked access.
 * With Cloudinary this controller doesn't exist; Cloudinary serves its own signed URLs.
 */
@Hidden
@RestController
@RequiredArgsConstructor
@ConditionalOnProperty(name = "hireflow.storage.type", havingValue = "local", matchIfMissing = true)
class LocalFileController {

    private final FileStorage fileStorage;

    @GetMapping("/api/v1/files/{token}")
    ResponseEntity<byte[]> download(@PathVariable String token) {
        if (!(fileStorage instanceof LocalFileStorage local)) {
            throw new NotFoundException("File not found");
        }
        // Forged, tampered and expired links all look like a missing file.
        LocalFileLinks.Grant grant = local.verifyLink(token).orElseThrow(() -> new NotFoundException("File not found"));
        return ResponseEntity.ok()
                .contentType(grant.storageKey().endsWith(".pdf") ? MediaType.APPLICATION_PDF : MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(grant.downloadName()).build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header("X-Content-Type-Options", "nosniff")
                .body(local.readPrivateFile(grant.storageKey()));
    }
}
