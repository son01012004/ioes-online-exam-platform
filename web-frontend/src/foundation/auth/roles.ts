/**
 * Vai trò ứng dụng và quyền truy cập theo vai trò.
 *
 * Nguồn sự thật về vai trò nằm ở `identity_db.roles`:
 *   ADMIN, TEACHER, PROCTOR, USER
 *
 * Lưu ý: `frontend/types/user.ts` dùng bộ vai trò riêng cho màn hình
 * quản lý người dùng (`admin | user | teacher | student`) — không dùng ở đây.
 */

export type AppRole = 'admin' | 'teacher' | 'proctor' | 'user'

/** Thứ tự ưu tiên khi một tài khoản có nhiều vai trò. */
const ROLE_PRIORITY: AppRole[] = ['admin', 'teacher', 'proctor', 'user']

/** Nhân viên trong nhà trường — được vào khu vực quản trị (/admin/*). */
export const STAFF_ROLES: AppRole[] = ['admin', 'teacher', 'proctor']

const ROLE_ALIASES: Record<string, AppRole> = {
	ADMIN: 'admin',
	TEACHER: 'teacher',
	INSTRUCTOR: 'teacher',
	PROCTOR: 'proctor',
	USER: 'user',
	STUDENT: 'user',
}

export const ROLE_LABELS: Record<AppRole, string> = {
	admin: 'Quản trị viên',
	teacher: 'Giảng viên',
	proctor: 'Giám thị',
	user: 'Người dùng',
}

/**
 * Chuẩn hoá tên vai trò từ backend về `AppRole`.
 * Chấp nhận cả dạng thô (`ADMIN`) và dạng authority (`ROLE_ADMIN`).
 */
export function normalizeRole(rawRole: string | null | undefined): AppRole | null {
	if (!rawRole) return null
	const cleaned = rawRole.replace(/^ROLE_/, '').trim().toUpperCase()
	return ROLE_ALIASES[cleaned] ?? null
}

/**
 * Chọn vai trò chính của tài khoản từ danh sách vai trò backend trả về.
 * Nhiều vai trò được chọn theo thứ tự ưu tiên để không phụ thuộc thứ tự
 * `Set` mà backend serialize ra.
 */
export function resolveAppRole(rawRoles: string[] | null | undefined): AppRole {
	if (!rawRoles || rawRoles.length === 0) return 'user'

	const normalized = rawRoles
		.map(normalizeRole)
		.filter((role): role is AppRole => role !== null)

	if (normalized.length === 0) return 'user'

	return ROLE_PRIORITY.find(role => normalized.includes(role)) ?? 'user'
}

export function isStaffRole(role: AppRole | null | undefined): boolean {
	return !!role && STAFF_ROLES.includes(role)
}

/** Trang đích sau khi đăng nhập, tùy theo vai trò. */
export function defaultRouteForRole(role: AppRole | null | undefined): string {
	switch (role) {
		case 'admin':
			return '/admin/dashboard'
		case 'teacher':
			return '/admin/exams'
		case 'proctor':
			return '/admin/proctoring'
		default:
			return '/user'
	}
}
