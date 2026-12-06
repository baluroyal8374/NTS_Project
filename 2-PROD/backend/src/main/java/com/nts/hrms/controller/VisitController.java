package com.nts.hrms.controller;

import com.nts.hrms.model.VisitDevice;
import com.nts.hrms.service.VisitService;
import io.netty.util.NetUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
public class VisitController {
    private final VisitService visits;
    private final boolean trustLoopbackProxy;

    public VisitController(VisitService visits,
                           @Value("${app.visits.trust-loopback-proxy:false}") boolean trustLoopbackProxy) {
        this.visits = visits;
        this.trustLoopbackProxy = trustLoopbackProxy;
    }

    @PostMapping("/api/public/visit")
    Mono<Map<String, Long>> visit(ServerHttpRequest request,
                                  @RequestParam(name = "visitKey", required = false) UUID visitKey,
                                  @RequestParam(name = "tablet", defaultValue = "false") boolean desktopIpadHint) {
        HttpHeaders headers = request.getHeaders();
        VisitDevice device = VisitDevice.fromBrowser(headers.getFirst(HttpHeaders.USER_AGENT),
                headers.getFirst("Sec-CH-UA-Mobile"), headers.getFirst("Sec-CH-UA-Platform"), desktopIpadHint);
        String ipAddress = clientIp(request.getRemoteAddress(), headers, trustLoopbackProxy);
        return visits.record(ipAddress, device, visitKey).map(stats -> Map.of("total", stats.get("total")));
    }

    @GetMapping("/api/public/visits")
    Mono<Map<String, Long>> total() {
        return visits.stats().map(stats -> Map.of("total", stats.get("total")));
    }

    @GetMapping("/api/admin/site-visits")
    Mono<ResponseEntity<VisitService.VisitPage>> recent(@RequestParam(name = "before", required = false) Long before) {
        return visits.page(before)
                .map(page -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(page));
    }

    static String clientIp(InetSocketAddress remote, HttpHeaders headers, boolean trustLoopbackProxy) {
        InetAddress peer = remote == null ? null : remote.getAddress();
        if (peer == null) return null;

        // The same-host Nginx replaces X-Real-IP with its own client socket address.
        if (trustLoopbackProxy && peer.isLoopbackAddress()) {
            List<String> values = headers.get("X-Real-IP");
            if (values != null && values.size() == 1 && isIpLiteral(values.getFirst())) {
                return values.getFirst();
            }
        }
        String address = peer.getHostAddress();
        int zone = address.indexOf('%');
        return zone < 0 ? address : address.substring(0, zone);
    }

    private static boolean isIpLiteral(String value) {
        return value.length() <= 45 && value.indexOf('%') < 0 && value.indexOf('[') < 0
                && (NetUtil.isValidIpV4Address(value) || NetUtil.isValidIpV6Address(value));
    }
}
