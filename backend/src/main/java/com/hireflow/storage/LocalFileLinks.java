package com.hireflow.storage;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

import javax.crypto.SecretKey;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;

/**
 * Signed download links for local storage, so development behaves like Cloudinary: the API checks
 * permissions, then hands out a short-lived URL that works without an Authorization header (a new
 * browser tab can open it).
 *
 * <p>The token is a JWT signed with the app's HMAC key but with its own issuer, so it can never be used
 * as an access token, and an access token can never be used as a file link (JwtService requires issuer
 * "hireflow").
 */
public class LocalFileLinks {

    static final String ISSUER = "hireflow-files";
    static final String PATH_PREFIX = "/api/v1/files/";
    private static final String CLAIM_NAME = "name";

    private final SecretKey key;
    private final Duration ttl;
    private final Clock clock;

    public LocalFileLinks(SecretKey key, Duration ttl, Clock clock) {
        this.key = key;
        this.ttl = ttl;
        this.clock = clock;
    }

    /** What a valid token grants: one storage key, with the name to download it as. */
    public record Grant(String storageKey, String downloadName) {
    }

    public TemporaryLink create(String storageKey, String downloadName) {
        Instant now = clock.instant();
        Instant expiresAt = now.plus(ttl);
        String token = Jwts.builder()
                .issuer(ISSUER)
                .subject(storageKey)
                .claim(CLAIM_NAME, downloadName)
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiresAt))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
        return new TemporaryLink(URI.create(PATH_PREFIX + token), expiresAt);
    }

    /** Empty for anything forged, tampered with, expired, or not a file token. */
    public Optional<Grant> verify(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .requireIssuer(ISSUER)
                    .clock(() -> Date.from(clock.instant()))
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            return Optional.of(new Grant(claims.getSubject(), claims.get(CLAIM_NAME, String.class)));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }
}
