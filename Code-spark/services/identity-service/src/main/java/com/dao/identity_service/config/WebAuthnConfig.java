package com.dao.identity_service.config;

import com.dao.identity_service.key.YubicoCredentialRepository;
import com.yubico.webauthn.RelyingParty;
import com.yubico.webauthn.data.RelyingPartyIdentity;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;

@Configuration
@RequiredArgsConstructor
public class WebAuthnConfig {

    private final YubicoCredentialRepository credentialRepository;

    /**
     * Relying Party ID. Phải là domain (hoặc localhost) mà trình duyệt dùng để gọi WebAuthn.
     */
    @Value("${app.webauthn.rp-id:localhost}")
    private String rpId;

    /**
     * Danh sách origin của frontend, phân tách bằng dấu phẩy.
     */
    @Value("${app.webauthn.origins:http://localhost:4173,http://127.0.0.1:4173}")
    private String origins;

    @Bean
    public RelyingParty relyingParty() {
        RelyingPartyIdentity rpIdentity = RelyingPartyIdentity.builder()
                .id(rpId)
                .name("CodeSpark")
                .build();

        Set<String> allowedOrigins = Arrays.stream(origins.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .collect(Collectors.toCollection(LinkedHashSet::new));

        return RelyingParty.builder()
                .identity(rpIdentity)
                .credentialRepository(this.credentialRepository)
                .origins(allowedOrigins)
                .build();
    }
}
