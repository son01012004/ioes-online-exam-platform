package com.dao.identity_service.key;

import com.yubico.webauthn.CredentialRepository;
import com.yubico.webauthn.RegisteredCredential;
import com.yubico.webauthn.data.ByteArray;
import com.yubico.webauthn.data.PublicKeyCredentialDescriptor;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Repository
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class YubicoCredentialRepository implements CredentialRepository {

    private final WebAuthnCredentialRepository credentialRepository;

    @Override
    public Set<PublicKeyCredentialDescriptor> getCredentialIdsForUsername(String username) {
        return credentialRepository.findByUsernameOrEmail(username).stream()
                .map(cred -> PublicKeyCredentialDescriptor.builder().id(new ByteArray(cred.getCredentialId())).build())
                .collect(Collectors.toSet());
    }

    @Override
    public Optional<ByteArray> getUserHandleForUsername(String username) {
        return credentialRepository.findByUsernameOrEmail(username).stream()
                .findFirst()
                .map(this::userHandleOf);
    }

    @Override
    public Optional<String> getUsernameForUserHandle(ByteArray userHandle) {
        return credentialRepository.findByUserHandle(userHandle.getBytes())
                .map(WebAuthnCredential::getUsername);
    }

    @Override
    public Optional<RegisteredCredential> lookup(ByteArray credentialId, ByteArray userHandle) {
        return credentialRepository.findByCredentialId(credentialId.getBytes())
                .map(cred -> RegisteredCredential.builder()
                        .credentialId(new ByteArray(cred.getCredentialId()))
                        .userHandle(userHandleOf(cred))
                        .publicKeyCose(new ByteArray(cred.getPublicKey()))
                        .signatureCount(cred.getCounter())
                        .build());
    }

    @Override
    public Set<RegisteredCredential> lookupAll(ByteArray credentialId) {
        return credentialRepository.findByCredentialId(credentialId.getBytes()).stream()
                .map(cred -> RegisteredCredential.builder()
                        .credentialId(new ByteArray(cred.getCredentialId()))
                        .userHandle(userHandleOf(cred))
                        .publicKeyCose(new ByteArray(cred.getPublicKey()))
                        .signatureCount(cred.getCounter())
                        .build())
                .collect(Collectors.toSet());
    }

    /**
     * User handle đã dùng khi đăng ký khoá bảo mật. Phải khớp với user.id mà
     * authenticator lưu lại, nếu không Yubico sẽ báo "user handle does not own credential".
     */
    private ByteArray userHandleOf(WebAuthnCredential cred) {
        byte[] handle = cred.getUserHandle();
        if (handle != null && handle.length > 0) {
            return new ByteArray(handle);
        }
        return new ByteArray(cred.getUsername().getBytes());
    }
}
