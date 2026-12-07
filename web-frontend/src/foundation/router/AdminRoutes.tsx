import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAppSelector } from '@/foundation/store'
import { DashboardLayout } from '@/features/admin/ui/layout'
import { ADMIN_ROUTE_ACCESS, firstAllowedAdminRoute } from '@/foundation/router/adminRouteAccess'
import type { AppRole } from '@/foundation/auth/roles'
import DashboardPage from '@/pages/admin/DashboardPage/DashboardPage'
import UsersPage from '@/pages/admin/UsersPage/UsersPage'
import ExamsPage from '@/pages/admin/ExamsPage/ExamsPage'
import ProctoringPage from '@/pages/admin/ProctoringPage/ProctoringPage'
import SecurityPage from '@/pages/admin/SecurityPage/SecurityPage'
import RewardPage from '@/pages/admin/RewardPage/RewardPage'
import TokenManagementPage from '@/pages/admin/TokenManagementPage/TokenManagementPage'
import CoursesPage from '@/pages/admin/CoursesPage/CoursesPage'
import OrganizationsPage from '@/pages/admin/OrganizationsPage/OrganizationsPage'
import AdminPage from '@/pages/admin/AdminPage/AdminPage'
import { AnalyticsPage } from '@/pages/admin/AnalyticsPage/AnalyticsPage'
import { CopyrightPage } from '@/pages/admin/CopyrightPage/CopyrightPage'
import CertifyPage from '@/pages/admin/CertifyPage/CertifyPage'
import MultisigPage from '@/pages/admin/MultisigPage/MultisigPage'

/**
 * Chặn trang quản trị mà vai trò hiện tại không được phép mở.
 * Người dùng bị chuyển về trang quản trị đầu tiên mà vai trò đó được phép.
 */
function RoleGate({ path, children }: { path: string; children: React.ReactNode }): JSX.Element {
	const role = useAppSelector((state) => state.auth.role) as AppRole | null
	const allowed = ADMIN_ROUTE_ACCESS[path] ?? []

	if (!role || !allowed.includes(role)) {
		return <Navigate to={firstAllowedAdminRoute(role) ?? '/user'} replace />
	}

	return <>{children}</>
}

/** Chuyển tới trang quản trị đầu tiên mà vai trò hiện tại được phép mở. */
function AdminIndex(): JSX.Element {
	const role = useAppSelector((state) => state.auth.role) as AppRole | null
	return <Navigate to={firstAllowedAdminRoute(role) ?? '/user'} replace />
}

export default function AdminRoutes(): JSX.Element {
	return (
		<Routes>
			<Route element={<DashboardLayout />}>
				<Route index element={<AdminIndex />} />
				<Route path="dashboard" element={<RoleGate path="/admin/dashboard"><DashboardPage /></RoleGate>} />
				<Route path="users" element={<RoleGate path="/admin/users"><UsersPage /></RoleGate>} />
				<Route path="exams" element={<RoleGate path="/admin/exams"><ExamsPage /></RoleGate>} />
				<Route path="proctoring" element={<RoleGate path="/admin/proctoring"><ProctoringPage /></RoleGate>} />
				<Route path="security" element={<RoleGate path="/admin/security"><SecurityPage /></RoleGate>} />
				<Route path="reward" element={<RoleGate path="/admin/reward"><RewardPage /></RoleGate>} />
				<Route path="tokens" element={<RoleGate path="/admin/tokens"><TokenManagementPage /></RoleGate>} />
				<Route path="multisig" element={<RoleGate path="/admin/multisig"><MultisigPage /></RoleGate>} />
				<Route path="courses" element={<RoleGate path="/admin/courses"><CoursesPage /></RoleGate>} />
				<Route path="organizations" element={<RoleGate path="/admin/organizations"><OrganizationsPage /></RoleGate>} />
				<Route path="certify" element={<RoleGate path="/admin/certify"><CertifyPage /></RoleGate>} />
				<Route path="admin" element={<RoleGate path="/admin/admin"><AdminPage /></RoleGate>} />
				<Route path="analytics" element={<RoleGate path="/admin/analytics"><AnalyticsPage /></RoleGate>} />
				<Route path="copyright" element={<RoleGate path="/admin/copyright"><CopyrightPage /></RoleGate>} />
			</Route>
		</Routes>
	)
}
