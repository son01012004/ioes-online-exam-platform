import React, { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '@/foundation/store/hooks'
import AuthForm from '@/shared/ui/molecules/AuthForm/AuthForm'
import Input from '@/shared/ui/atoms/Input/Input'
import Checkbox from '@/shared/ui/atoms/Checkbox/Checkbox'
import SocialAuthButtons from '@/shared/ui/molecules/SocialAuthButtons/SocialAuthButtons'
import SuccessNotification from '@/shared/ui/atoms/SuccessNotification/SuccessNotification'
import { validateEmail, validatePassword } from '@/features/auth/utils/authValidation'
import { useFormValidation } from '@/features/auth/hooks/useFormValidation'
import { loginUser, clearError } from '@/foundation/store/slices/authSlice'
import { defaultRouteForRole } from '@/foundation/auth/roles'
import styles from './LoginPage.module.css'
import authFormStyles from './AuthForm.module.css'

export default function LoginPage(): JSX.Element {
	const [rememberMe, setRememberMe] = useState(false)

	const dispatch = useAppDispatch()
	const navigate = useNavigate()
	const location = useLocation()
	const { loading, error, loggedIn, role } = useAppSelector((state) => state.auth)

	// Check for registration success data
	const registrationData = location.state?.registrationData || 
		(() => {
			const stored = sessionStorage.getItem('registrationSuccess')
			if (stored) {
				sessionStorage.removeItem('registrationSuccess') // Clean up
				return JSON.parse(stored)
			}
			return null
		})()

	// Form validation setup
	const {
		formData,
		fields,
		handleChange,
		handleBlur,
		handleFocus,
		handleSubmit,
		setFieldError
	} = useFormValidation(
		{ 
			email: registrationData?.email || '', 
			password: '' 
		},
		{
			email: validateEmail,
			password: validatePassword
		},
		{
			debounceMs: 500,
			validateOnChange: true,
			validateOnBlur: true
		}
	)

	// Redirect based on role after successful login
	useEffect(() => {
		if (loggedIn) {
			navigate(defaultRouteForRole(role))
		}
	}, [loggedIn, role, navigate])

	// Clear error when component mounts
	useEffect(() => {
		dispatch(clearError())
	}, [dispatch])

	// Set server errors to form fields
	useEffect(() => {
		if (error) {
			// Try to determine which field the error relates to
			if (error.toLowerCase().includes('email')) {
				setFieldError('email', error)
			} else if (error.toLowerCase().includes('password')) {
				setFieldError('password', error)
			}
		}
	}, [error, setFieldError])

	const onSubmit = useCallback(async () => {
		// Dispatch login action
		await dispatch(loginUser({
			usernameOrEmail: formData.email,
			password: formData.password
		})).unwrap()
	}, [dispatch, formData.email, formData.password])

	const handleGoogleAuth = async () => {
		try {
			const { initiateGoogleLogin } = await import('@/features/auth/api/authApi');
			initiateGoogleLogin();
		} catch (error) {
			console.error('Google authentication error:', error);
			setFieldError('email', 'Không thể kết nối với Google. Vui lòng thử lại.');
		}
	}

	const handleFacebookAuth = () => {
		console.log('Facebook authentication')
		// TODO: Implement Facebook OAuth
	}

	const handleGitHubAuth = () => {
		console.log('GitHub authentication')
		// TODO: Implement GitHub OAuth
	}

	// Utility functions for WebAuthn
	
	
	// Check WebAuthn support (runtime check)
	const isWebAuthnSupported = typeof window !== 'undefined' &&
									window.navigator &&
									'credentials' in window.navigator &&
									typeof window.navigator.credentials.create === 'function' &&
									typeof window.navigator.credentials.get === 'function'

	return (
		<div className={styles.page}>
			<div className={styles.container}>
				{/* Registration success message */}
				{registrationData && (
					<SuccessNotification
						title="Đăng ký thành công!"
						message={`Chào mừng ${registrationData.fullName}! Email của bạn đã được điền sẵn, chỉ cần nhập mật khẩu để đăng nhập.`}
					/>
				)}

				<AuthForm
					title={registrationData ? 'Đăng nhập ngay' : 'Chào mừng trở lại'}
					subtitle={registrationData
						? 'Email của bạn đã được điền sẵn, chỉ cần nhập mật khẩu'
						: 'Đăng nhập vào tài khoản của bạn để tiếp tục'}
					onSubmit={(e) => handleSubmit(onSubmit, e)}
					buttonText="Đăng nhập"
					loading={loading}
					error={error}
					afterButton={
						<div>
							<SocialAuthButtons
								onGoogleAuth={handleGoogleAuth}
								onGitHubAuth={handleGitHubAuth}
							/>
							{isWebAuthnSupported && (
								<div className={styles.webAuthnContainer}>
									<button
										type="button"
										disabled
										className={styles.webAuthnButton}
										title="Tính năng đang được phát triển"
									>
										Đăng nhập không mật khẩu (Sắp ra mắt)
									</button>
								</div>
							)}
						</div>
					}
					footer={
						<p>
							Chưa có tài khoản?{' '}
							<Link 
								to="/auth/register"
								className={authFormStyles.footerLink}
							>
								Đăng ký
							</Link>
						</p>
					}
				>
			<Input
				id="email"
				name="email"
				type="email"
				value={formData.email}
				onChange={handleChange}
				onBlur={handleBlur}
				onFocus={handleFocus}
				placeholder="Nhập email của bạn"
				error={fields.email?.error || undefined}
				success={fields.email?.isValid && fields.email?.value.length > 0}
				suggestions={fields.email?.suggestions}
				autoComplete="email"
				required
			/>
			
			<Input
				id="password"
				name="password"
				type="password"
				value={formData.password}
				onChange={handleChange}
				onBlur={handleBlur}
				onFocus={handleFocus}
				placeholder="Nhập mật khẩu của bạn"
				error={fields.password?.error || undefined}
				success={fields.password?.isValid && fields.password?.value.length > 0}
				suggestions={fields.password?.suggestions}
				autoComplete="current-password"
				required
			/>
			
					<div className={styles.rememberForgotContainer}>
						<Checkbox
							id="remember"
							label="Ghi nhớ đăng nhập"
							checked={rememberMe}
							onChange={setRememberMe}
						/>
						<Link 
							to="/auth/forgot"
							className={styles.forgotPasswordLink}
						>
							Quên mật khẩu?
						</Link>
					</div>
				</AuthForm>
			</div>
		</div>
	)
}