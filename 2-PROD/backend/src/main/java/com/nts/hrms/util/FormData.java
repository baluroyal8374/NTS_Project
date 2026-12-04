package com.nts.hrms.util;

import lombok.RequiredArgsConstructor;
import org.springframework.http.codec.multipart.FilePart;
import org.springframework.http.codec.multipart.FormFieldPart;
import org.springframework.http.codec.multipart.Part;
import org.springframework.util.MultiValueMap;
import reactor.core.publisher.Mono;

/** Small helper to read text fields and the optional file from a multipart form. */
@RequiredArgsConstructor
public final class FormData {
    private final MultiValueMap<String, Part> parts;

    public String text(String name) {
        return parts.getFirst(name) instanceof FormFieldPart f ? f.value().trim() : "";
    }

    /** True when the browser really sent a file for this field. */
    public boolean hasFile(String name) {
        return parts.getFirst(name) instanceof FilePart f && !f.filename().isBlank();
    }

    /** Empty when the browser sent no file (blank filename). */
    public Mono<FilePart> file(String name) {
        return parts.getFirst(name) instanceof FilePart f && !f.filename().isBlank() ? Mono.just(f) : Mono.empty();
    }
}
