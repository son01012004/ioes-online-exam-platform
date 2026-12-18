/**
 * Hằng số giám sát (proctoring) dùng chung cho frontend.
 *
 * Nguồn sự thật cho phía backend là
 * Code-spark/services/proctoring-service/config/violation-thresholds.json.
 * File này chỉ chứa phần frontend cần: danh sách loại vi phạm, nhãn hiển thị
 * và ngưỡng tự động xử lý theo mức độ nghiêm trọng.
 */

/** Loại vi phạm có thể phát hiện. */
export type ViolationEventType =
	| 'FACE_NOT_DETECTED'
	| 'MULTIPLE_FACES'
	| 'MOBILE_PHONE_DETECTED'
	| 'CAMERA_TAMPERED'
	| 'LOOKING_AWAY'
	| 'GAZE_AWAY'
	| 'TALKING'
	| 'SUSPICIOUS_BEHAVIOR'
	| 'ADMIN_WARNING'
	| 'SCREEN_SHARE_STOPPED'
	| 'tab_switch'

/** Mức độ nghiêm trọng (luôn lowercase khi hiển thị). */
export type ViolationSeverity = 'low' | 'medium' | 'high' | 'critical'

/** Mức độ nghiêm trọng từ backend (uppercase). */
export type ViolationSeverityUpper = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export const SEVERITY_LEVELS: ViolationSeverityUpper[] = [
	'LOW',
	'MEDIUM',
	'HIGH',
	'CRITICAL',
]

/** Mức độ được tính vào ngưỡng vi phạm để tự động khóa bài thi. */
export const COUNTED_SEVERITIES: ViolationSeverityUpper[] = [
	'MEDIUM',
	'HIGH',
	'CRITICAL',
]

/** Mức độ khiến frontend hiện cảnh báo cho sinh viên. */
export const WARN_SEVERITIES: ViolationSeverityUpper[] = [
	'MEDIUM',
	'HIGH',
	'CRITICAL',
]

/** Mức độ khiến frontend cho phép tự dừng bài thi. */
export const AUTO_STOP_SEVERITIES: ViolationSeverityUpper[] = ['HIGH', 'CRITICAL']

export const DEFAULT_SEVERITY: ViolationSeverityUpper = 'MEDIUM'

/** Nhãn tiếng Việt cho từng loại vi phạm. */
export const VIOLATION_LABELS: Record<string, string> = {
	FACE_NOT_DETECTED: 'Không phát hiện khuôn mặt',
	MULTIPLE_FACES: 'Nhiều người trong khung hình',
	MOBILE_PHONE_DETECTED: 'Phát hiện điện thoại',
	CAMERA_TAMPERED: 'Camera bị can thiệp',
	LOOKING_AWAY: 'Nhìn ra ngoài',
	GAZE_AWAY: 'Liếc mắt khỏi màn hình',
	TALKING: 'Phát hiện nói chuyện',
	SUSPICIOUS_BEHAVIOR: 'Hành vi bất thường',
	ADMIN_WARNING: 'Cảnh báo từ giám thị',
	SCREEN_SHARE_STOPPED: 'Đã tắt chia sẻ toàn bộ màn hình',
	tab_switch: 'Chuyển tab',
}

/**
 * Chuẩn hóa severity về lowercase để frontend dùng.
 * Backend luôn trả uppercase, nhưng normalize cho chắc.
 */
export function normalizeSeverity(
	severity?: string | null
): ViolationSeverity {
	if (!severity) {
		return 'medium'
	}
	const lower = String(severity).toLowerCase()
	switch (lower) {
		case 'low':
			return 'low'
		case 'medium':
			return 'medium'
		case 'high':
			return 'high'
		case 'critical':
			return 'critical'
		default:
			return 'medium'
	}
}

/**
 * Severity mặc định của một loại vi phạm, khớp với backend config.
 */
export function severityForEventType(eventType: string): ViolationSeverity {
	switch (eventType) {
		case 'FACE_NOT_DETECTED':
		case 'MULTIPLE_FACES':
			return 'high'
		case 'MOBILE_PHONE_DETECTED':
			return 'critical'
		case 'SCREEN_SHARE_STOPPED':
			return 'high'
		case 'CAMERA_TAMPERED':
		case 'LOOKING_AWAY':
		case 'GAZE_AWAY':
		case 'TALKING':
		case 'SUSPICIOUS_BEHAVIOR':
		case 'ADMIN_WARNING':
			return 'medium'
		default:
			return 'medium'
	}
}

/**
 * Mô tả chi tiết cho một vi phạm, ưu tiên metadata từ AI (ví dụ gaze ratio).
 */
export function describeViolation(
	eventType: string,
	metadata?: Record<string, unknown> | null
): string {
	const label = VIOLATION_LABELS[eventType] || 'Phát hiện vi phạm giám sát'

	if (eventType === 'GAZE_AWAY' && metadata) {
		const horizontal = metadata.horizontalDirection
		const vertical = metadata.verticalDirection
		const deviation = metadata.maxDeviation
		if (horizontal && vertical) {
			const direction =
				horizontal === vertical ? horizontal : `${horizontal}-${vertical}`
			return `${label} (hướng: ${direction}${
				typeof deviation === 'number' ? `, độ lệch ${deviation.toFixed(2)}` : ''
			})`
		}
	}

	return label
}

/**
 * Mức độ nghiêm trọng có đủ điều kiện hiển thị cảnh báo cho sinh viên.
 */
export function shouldWarn(severity: ViolationSeverity): boolean {
	return WARN_SEVERITIES.includes(severity.toUpperCase() as ViolationSeverityUpper)
}

/**
 * Mức độ nghiêm trọng có đủ điều kiện tự dừng bài thi.
 */
export function shouldAutoStop(severity: ViolationSeverity): boolean {
	return AUTO_STOP_SEVERITIES.includes(
		severity.toUpperCase() as ViolationSeverityUpper
	)
}
