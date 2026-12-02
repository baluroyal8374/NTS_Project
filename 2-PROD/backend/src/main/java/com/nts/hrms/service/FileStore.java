package com.nts.hrms.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.buffer.DataBufferLimitException;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.codec.multipart.FilePart;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

/**
 * Stores uploaded certificates on disk, OUTSIDE the public static folder, under random names.
 * Reactive: the upload is read as a stream (max 2 MB) and file I/O runs on the boundedElastic scheduler.
 * The file type is checked from the real bytes, not from the name or the browser's content type.
 */
@Slf4j
@Component
public class FileStore {
    private static final int MAX_BYTES = 2 * 1024 * 1024;
    private final Path dir;

    public FileStore(@Value("${nts.upload-dir:./uploads}") String d) throws IOException {
        dir = Path.of(d).toAbsolutePath().normalize();
        Files.createDirectories(dir);
        log.info("Certificates are stored in {}  (on a host with a temporary disk, mount a persistent volume here)", dir);
    }

    /** Saves the part and returns the stored file name; empty when there is no file. */
    public Mono<String> save(Mono<FilePart> part) {
        return part.flatMap(fp -> DataBufferUtils.join(fp.content(), MAX_BYTES)
                .onErrorMap(DataBufferLimitException.class, e -> bad("File must be 2 MB or smaller"))
                .map(buf -> {
                    byte[] b = new byte[buf.readableByteCount()];
                    buf.read(b);
                    DataBufferUtils.release(buf);
                    return b;
                })
                .flatMap(this::write));
    }

    private Mono<String> write(byte[] b) {
        String ext = ext(b);
        if (ext == null) return Mono.error(bad("Only PDF, JPG or PNG files are allowed"));
        String name = UUID.randomUUID() + ext;
        return Mono.fromCallable(() -> { Files.write(dir.resolve(name), b); return name; })
                .subscribeOn(Schedulers.boundedElastic());
    }

    public Mono<Void> delete(String name) {
        if (name == null) return Mono.empty();
        return Mono.<Void>fromRunnable(() -> {
            try { Files.deleteIfExists(dir.resolve(name).normalize()); }
            catch (IOException e) { log.warn("Could not delete {}: {}", name, e.getMessage()); }
        }).subscribeOn(Schedulers.boundedElastic());
    }

    public Mono<ResponseEntity<Resource>> serve(String name) {
        Path p = dir.resolve(name).normalize();
        if (!p.startsWith(dir)) return Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "Not found"));
        return Mono.fromCallable(() -> Files.isRegularFile(p)).subscribeOn(Schedulers.boundedElastic())
                .filter(Boolean::booleanValue)
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "The file is missing on the server")))
                .map(ok -> ResponseEntity.ok()
                        .contentType(MediaType.parseMediaType(mime(name)))
                        .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                        .header("X-Content-Type-Options", "nosniff")
                        .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
                        .<Resource>body(new FileSystemResource(p)));
    }

    private static String ext(byte[] b) {
        if (b.length > 4 && b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F') return ".pdf";
        if (b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return ".jpg";
        if (b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return ".png";
        return null;
    }

    private static String mime(String name) {
        return name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".png") ? "image/png" : "image/jpeg";
    }

    private static ResponseStatusException bad(String m) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, m); }
}
