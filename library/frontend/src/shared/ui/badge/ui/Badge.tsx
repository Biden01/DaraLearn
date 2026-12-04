import clsx from 'clsx'
import type { ReactNode } from 'react'
import s from './Badge.module.scss'

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

interface BadgeProps {
	children: ReactNode
	tone?: BadgeTone
	className?: string
}

export const Badge = ({
	children,
	tone = 'neutral',
	className
}: BadgeProps) => {
	return <span className={clsx(s.badge, s[tone], className)}>{children}</span>
}
