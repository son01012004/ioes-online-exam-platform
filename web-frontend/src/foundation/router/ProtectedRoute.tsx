import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAppSelector } from '@/foundation/store'
import type { AppRole } from '@/foundation/auth/roles'
import { defaultRouteForRole } from '@/foundation/auth/roles'

interface ProtectedRouteProps {
	children: React.ReactNode
	/** Danh sách vai trò được phép truy cập. */
	requiredRole?: AppRole | AppRole[]
	fallbackPath?: string
}

export default function ProtectedRoute({
	children,
	requiredRole,
	fallbackPath = '/auth'
}: ProtectedRouteProps): JSX.Element {
	const { loggedIn, role, initialized } = useAppSelector((state) => state.auth)
	const location = useLocation()

	// Chờ khôi phục phiên từ localStorage trước khi quyết định redirect (tránh bị đá ra khi F5)
	if (!initialized) {
		return (
			<div style={{ padding: 24, textAlign: 'center', color: 'var(--muted-foreground)' }}>
				Đang khôi phục phiên đăng nhập...
			</div>
		)
	}

	// Not logged in
	if (!loggedIn) {
		return <Navigate to={fallbackPath} state={{ from: location }} replace />
	}

	// Role-based access control
	if (requiredRole) {
		const allowed = Array.isArray(requiredRole) ? requiredRole : [requiredRole]
		if (!role || !allowed.includes(role)) {
			return <Navigate to={defaultRouteForRole(role)} replace />
		}
	}

	return <>{children}</>
}
