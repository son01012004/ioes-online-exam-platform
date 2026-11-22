import { describe, it, expect } from 'vitest'
import {
	normalizeSeverity,
	severityForEventType,
	describeViolation,
	shouldWarn,
	shouldAutoStop,
	VIOLATION_LABELS,
	COUNTED_SEVERITIES,
	AUTO_STOP_SEVERITIES,
} from './proctoring'

describe('normalizeSeverity', () => {
	it('chuyển severity về lowercase', () => {
		expect(normalizeSeverity('LOW')).toBe('low')
		expect(normalizeSeverity('MEDIUM')).toBe('medium')
		expect(normalizeSeverity('HIGH')).toBe('high')
		expect(normalizeSeverity('CRITICAL')).toBe('critical')
	})

	it('giữ nguyên severity đã lowercase', () => {
		expect(normalizeSeverity('low')).toBe('low')
		expect(normalizeSeverity('critical')).toBe('critical')
	})

	it('trả về medium cho giá trị không hợp lệ hoặc thiếu', () => {
		expect(normalizeSeverity(undefined)).toBe('medium')
		expect(normalizeSeverity(null)).toBe('medium')
		expect(normalizeSeverity('')).toBe('medium')
		expect(normalizeSeverity('bogus')).toBe('medium')
	})
})

describe('severityForEventType', () => {
	it('khớp với severity mặc định của backend config', () => {
		expect(severityForEventType('FACE_NOT_DETECTED')).toBe('high')
		expect(severityForEventType('MULTIPLE_FACES')).toBe('high')
		expect(severityForEventType('MOBILE_PHONE_DETECTED')).toBe('critical')
		expect(severityForEventType('CAMERA_TAMPERED')).toBe('medium')
		expect(severityForEventType('LOOKING_AWAY')).toBe('medium')
		expect(severityForEventType('GAZE_AWAY')).toBe('medium')
	})

	it('trả về medium cho loại vi phạm lạ', () => {
		expect(severityForEventType('UNKNOWN_EVENT')).toBe('medium')
	})
})

describe('describeViolation', () => {
	it('trả về nhãn có sẵn cho loại vi phạm', () => {
		expect(describeViolation('GAZE_AWAY')).toBe(VIOLATION_LABELS.GAZE_AWAY)
		expect(describeViolation('MULTIPLE_FACES')).toBe(VIOLATION_LABELS.MULTIPLE_FACES)
	})

	it('bổ sung hướng nhìn cho GAZE_AWAY khi có metadata', () => {
		const description = describeViolation('GAZE_AWAY', {
			horizontalDirection: 'left',
			verticalDirection: 'down',
			maxDeviation: 0.2353,
		})

		expect(description).toContain('left-down')
		expect(description).toContain('0.24')
	})

	it('trả về nhãn chung cho loại vi phạm lạ', () => {
		expect(describeViolation('SOMETHING_ELSE')).toBe('Phát hiện vi phạm giám sát')
	})
})

describe('shouldWarn / shouldAutoStop', () => {
	it('cảnh báo cho medium trở lên', () => {
		expect(shouldWarn('low')).toBe(false)
		expect(shouldWarn('medium')).toBe(true)
		expect(shouldWarn('high')).toBe(true)
		expect(shouldWarn('critical')).toBe(true)
	})

	it('chỉ cho phép tự dừng bài thi ở high/critical', () => {
		expect(shouldAutoStop('low')).toBe(false)
		expect(shouldAutoStop('medium')).toBe(false)
		expect(shouldAutoStop('high')).toBe(true)
		expect(shouldAutoStop('critical')).toBe(true)
	})

	it('khớp với ngưỡng backend', () => {
		expect(COUNTED_SEVERITIES).toEqual(['MEDIUM', 'HIGH', 'CRITICAL'])
		expect(AUTO_STOP_SEVERITIES).toEqual(['HIGH', 'CRITICAL'])
	})
})
