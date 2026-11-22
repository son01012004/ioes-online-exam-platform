export interface PlatformAuthenticatorSupport {
	/** Máy có authenticator tích hợp (Windows Hello, Touch ID, khoá sinh trắc học của máy) hay không */
	available: boolean
	/** Authenticator tích hợp có hỗ trợ xác minh người dùng (PIN / vân tay) hay không */
	userVerifying: boolean
}

/**
 * Trình duyệt hiện tại có hỗ trợ authenticator tích hợp của máy không.
 *
 * Lưu ý: Chrome/Edge chỉ triển khai `isUserVerifyingPlatformAuthenticatorAvailable()`,
 * `isPlatformAuthenticatorAvailable()` không tồn tại -> phải kiểm tra bằng typeof trước khi gọi.
 * Nếu máy có authenticator tích hợp hỗ trợ xác minh thì chắc chắn cũng có authenticator tích hợp.
 */
export async function detectPlatformAuthenticator(): Promise<PlatformAuthenticatorSupport> {
	// Chrome/Edge chỉ có isUserVerifyingPlatformAuthenticatorAvailable(), các API khác
	// có thể vắng mặt tùy trình duyệt -> khai báo kiểu optional thay vì ép kiểu.
	const credential = PublicKeyCredential as unknown as {
		isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>
		isPlatformAuthenticatorAvailable?: () => Promise<boolean>
	}
	let platformAvailable = false
	let userVerifying = false

	try {
		if (typeof credential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
			userVerifying = await credential.isUserVerifyingPlatformAuthenticatorAvailable()
		}
		if (typeof credential.isPlatformAuthenticatorAvailable === 'function') {
			platformAvailable = await credential.isPlatformAuthenticatorAvailable()
		}
	} catch {
		return { available: false, userVerifying: false }
	}

	return { available: platformAvailable || userVerifying, userVerifying }
}

/**
 * Cấu hình `authenticatorSelection` cho đăng ký khoá bảo mật.
 *
 * Không được ép `authenticatorAttachment`:
 * - ép 'platform' => trình duyệt chỉ cho dùng Windows Hello / Touch ID, khoá bảo mật USB
 *   (FIDO2 cross-platform) sẽ không bao giờ xuất hiện => lỗi NotAllowedError.
 * - ép 'cross-platform' => ngược lại, máy không có khoá USB thì không đăng ký được.
 *
 * Để trình duyệt tự hiện lựa chọn (Windows Hello + USB key + điện thoại) khi cả hai tồn tại.
 */
export function buildAuthenticatorSelection(
	support: PlatformAuthenticatorSupport,
): PublicKeyCredentialCreationOptions['authenticatorSelection'] {
	void support
	return {
		residentKey: 'preferred',
		requireResidentKey: false,
		userVerification: 'preferred',
	}
}

/**
 * Mô tả môi trường WebAuthn để đưa vào thông báo lỗi, giúp xác định nguyên nhân
 * (sai RP ID, sai origin, thiếu khoá USB...).
 */
export async function describeWebAuthnEnvironment(rpId?: string): Promise<string> {
	const parts: string[] = [`origin=${window.location.origin}`, `rpId=${rpId ?? '?'}`]

	if (!window.PublicKeyCredential) {
		parts.push('trình duyệt không hỗ trợ WebAuthn')
		return parts.join(' | ')
	}

	const support = await detectPlatformAuthenticator()
	parts.push(
		support.available
			? `có authenticator tích hợp (${support.userVerifying ? 'có xác minh' : 'không xác minh'})`
			: 'không có authenticator tích hợp'
	)

	const host = window.location.hostname
	if (rpId && host !== rpId && !host.endsWith(`.${rpId}`)) {
		parts.push(`RP ID "${rpId}" không khớp với hostname "${host}"`)
	}

	return parts.join(' | ')
}
