import type { AppRole } from '@/foundation/auth/roles'

/**
 * Quyền truy cập từng trang trong khu vực quản trị.
 *
 * Cơ sở: quyền thực tế của từng vai trò ở `identity-service` và
 * `analytics-service` (role `TEACHER` có `examRoleAdmin`, `proctoring:*`,
 * `courseWrite`…; role `PROCTOR` chỉ có `proctoring:*`).
 */
export const ADMIN_ROUTE_ACCESS: Record<string, AppRole[]> = {
	'/admin/dashboard': ['admin'],
	'/admin/users': ['admin'],
	'/admin/exams': ['admin', 'teacher'],
	'/admin/proctoring': ['admin', 'teacher', 'proctor'],
	'/admin/security': ['admin'],
	'/admin/reward': ['admin'],
	'/admin/tokens': ['admin'],
	'/admin/multisig': ['admin'],
	'/admin/courses': ['admin', 'teacher'],
	'/admin/organizations': ['admin'],
	'/admin/certify': ['admin'],
	'/admin/admin': ['admin'],
	'/admin/analytics': ['admin', 'teacher'],
	'/admin/copyright': ['admin', 'teacher'],
}

/** Trang quản trị đầu tiên mà vai trò được phép mở. */
export function firstAllowedAdminRoute(role: AppRole | null | undefined): string | null {
	if (!role) return null
	const entry = Object.entries(ADMIN_ROUTE_ACCESS).find(([, allowed]) => allowed.includes(role))
	return entry ? entry[0] : null
}

export function canAccessAdminRoute(path: string, role: AppRole | null | undefined): boolean {
	if (!role) return false
	const allowed = ADMIN_ROUTE_ACCESS[path]
	return allowed ? allowed.includes(role) : false
}
