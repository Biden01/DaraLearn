import clsx from 'clsx'
import type { ReactNode } from 'react'
import s from './StatCard.module.scss'

interface StatCardProps {
	/** Sentence case, нүкте/қос нүкте қойылмайды */
	label: string
	value: number | string
	hint?: string
	icon?: ReactNode
	/** Басты көрсеткіш — беттегі бір ғана карточка үшін */
	hero?: boolean
	className?: string
}

const compact = (value: number): string => {
	if (Math.abs(value) >= 1_000_000) {
		return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`
	}
	if (Math.abs(value) >= 10_000) {
		return `${(value / 1000).toFixed(1).replace('.0', '')}K`
	}
	return value.toLocaleString('kk-KZ')
}

export const StatCard = ({
	label,
	value,
	hint,
	icon,
	hero = false,
	className
}: StatCardProps) => {
	return (
		<div className={clsx(s.card, hero && s.hero, className)}>
			<div className={s.head}>
				<span className={s.label}>{label}</span>
				{icon && (
					<span
						className={s.icon}
						aria-hidden="true"
					>
						{icon}
					</span>
				)}
			</div>

			<span className={s.value}>
				{typeof value === 'number' ? compact(value) : value}
			</span>

			{hint && <span className={s.hint}>{hint}</span>}
		</div>
	)
}
