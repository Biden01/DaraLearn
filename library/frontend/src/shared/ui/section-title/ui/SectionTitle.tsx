import clsx from 'clsx'
import s from './SectionTitle.module.scss'

interface SectionTitleProps {
	className?: string
	title?: string
	subtitle?: string
	as?: 'h1' | 'h2' | 'h3'
	align?: 'left' | 'center'
}

export const SectionTitle = ({
	title,
	subtitle,
	className,
	as: Tag = 'h2',
	align = 'left'
}: SectionTitleProps) => {
	return (
		<div className={clsx(s.wrapper, align === 'center' && s.center, className)}>
			<Tag className={s.sectionTitle}>{title}</Tag>
			{subtitle && <p className={s.subtitle}>{subtitle}</p>}
		</div>
	)
}
