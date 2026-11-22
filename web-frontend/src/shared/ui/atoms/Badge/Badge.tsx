import React from 'react'

interface BadgeProps {
	children: React.ReactNode
	variant?: 'primary' | 'accent' | 'success' | 'warning' | 'error' | 'danger' | 'info' | 'secondary'
	size?: 'sm' | 'md' | 'lg'
	style?: React.CSSProperties
	className?: string
}

export default function Badge({ children, variant = 'primary', size = 'md', style, className }: BadgeProps): JSX.Element {
	const getVariantStyles = (): React.CSSProperties => {
		switch (variant) {
			case 'primary':
				return {
					background: 'var(--primary)',
					color: 'var(--primary-foreground)'
				}
			case 'accent':
			case 'success':
				return {
					background: 'var(--accent)',
					color: 'var(--accent-foreground)'
				}
			case 'warning':
				return {
					background: 'var(--destructive)',
					color: 'var(--destructive-foreground)'
				}
			case 'error':
			case 'danger':
				return {
					background: 'var(--destructive)',
					color: 'var(--destructive-foreground)'
				}
			case 'info':
				return {
					background: 'var(--muted)',
					color: 'var(--foreground)'
				}
			case 'secondary':
				return {
					background: 'var(--secondary)',
					color: 'var(--secondary-foreground)'
				}
			default:
				return {
					background: 'var(--primary)',
					color: 'var(--primary-foreground)'
				}
		}
	}

	const getSizeStyles = (): React.CSSProperties => {
		switch (size) {
			case 'sm':
				return {
					fontSize: '10px',
					padding: '2px 6px'
				}
			case 'md':
				return {
					fontSize: '12px',
					padding: '4px 8px'
				}
			case 'lg':
				return {
					fontSize: '14px',
					padding: '6px 12px'
				}
			default:
				return {
					fontSize: '12px',
					padding: '4px 8px'
				}
		}
	}

	const variantStyles = getVariantStyles()
	const sizeStyles = getSizeStyles()

	return (
		<span
			className={className}
			style={{
				...variantStyles,
				...sizeStyles,
				fontWeight: 600,
				borderRadius: '9999px',
				display: 'inline-flex',
				alignItems: 'center',
				gap: '4px',
				...style
			}}
		>
			{children}
		</span>
	)
}
