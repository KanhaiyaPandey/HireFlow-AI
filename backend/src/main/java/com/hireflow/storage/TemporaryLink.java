package com.hireflow.storage;

import java.net.URI;
import java.time.Instant;

/**
 * A short-lived, signed URL to a private file, handed out only after the caller's permission was
 * checked. Anyone holding it can download the file until {@code expiresAt}, so lifetimes are minutes.
 */
public record TemporaryLink(URI url, Instant expiresAt) {
}
