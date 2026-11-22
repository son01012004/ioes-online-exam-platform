import { describe, it, expect, afterEach, vi } from 'vitest'
import {
	detectPlatformAuthenticator,
	buildAuthenticatorSelection,
	describeWebAuthnEnvironment,
} from './webauthn'

const originalPublicKeyCredential = globalThis.PublicKeyCredential

function stubPublicKeyCredential(value: Partial<typeof PublicKeyCredential> | undefined) {
	Object.defineProperty(globalThis, 'PublicKeyCredential', {
		value,
		configurable: true,
		writable: true,
	})
}

describe('detectPlatformAuthenticator', () => {
	afterEach(() => {
		stubPublicKeyCredential(originalPublicKeyCredential)
		vi.unstubAllGlobals()
	})

	it('báo có authenticator tích hợp khi trình duyệt hỗ trợ xác minh', async () => {
		stubPublicKeyCredential({
			isUserVerifyingPlatformAuthenticatorAvailable: async () => true,
		} as unknown as typeof PublicKeyCredential)

		await expect(detectPlatformAuthenticator()).resolves.toEqual({
			available: true,
			userVerifying: true,
		})
	})

	it('báo không có authenticator khi trình duyệt không có API nào', async () => {
		stubPublicKeyCredential({} as unknown as typeof PublicKeyCredential)

		await expect(detectPlatformAuthenticator()).resolves.toEqual({
			available: false,
			userVerifying: false,
		})
	})

	it('trả về false khi API ném lỗi', async () => {
		stubPublicKeyCredential({
			isUserVerifyingPlatformAuthenticatorAvailable: async () => {
				throw new Error('not allowed')
			},
		} as unknown as typeof PublicKeyCredential)

		await expect(detectPlatformAuthenticator()).resolves.toEqual({
			available: false,
			userVerifying: false,
		})
	})
})

describe('buildAuthenticatorSelection', () => {
	it('không ép authenticatorAttachment để trình duyệt tự chọn', () => {
		const selection = buildAuthenticatorSelection({ available: true, userVerifying: true })

		expect(selection).toEqual({
			residentKey: 'preferred',
			requireResidentKey: false,
			userVerification: 'preferred',
		})
		expect(selection?.authenticatorAttachment).toBeUndefined()
	})
})

describe('describeWebAuthnEnvironment', () => {
	afterEach(() => {
		stubPublicKeyCredential(originalPublicKeyCredential)
	})

	it('nêu rõ khi RP ID không khớp hostname', async () => {
		stubPublicKeyCredential({
			isUserVerifyingPlatformAuthenticatorAvailable: async () => true,
		} as unknown as typeof PublicKeyCredential)

		const description = await describeWebAuthnEnvironment('example.com')

		expect(description).toContain('rpId=example.com')
		expect(description).toContain('không khớp')
	})

	it('báo trình duyệt không hỗ trợ WebAuthn', async () => {
		stubPublicKeyCredential(undefined)

		const description = await describeWebAuthnEnvironment()

		expect(description).toContain('không hỗ trợ WebAuthn')
	})
})
