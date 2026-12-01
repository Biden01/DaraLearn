import { Button } from '@/shared/ui/button'
import { CardCover } from '@/shared/ui/card-cover'
import clsx from 'clsx'
import { Eye, Star, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import s from './MaterialCard.module.scss'

import { t } from '@/shared/i18n'
interface MaterialCardProps {
	id: number
	title: string
	description?: string | null
	thumbnail?: string | null
	path: string
	subjectName?: string
	/** Сынып/тоқсан белгішесі - сипаттама жолын былғамау үшін бөлек */
	gradeLabel?: string
	templateName?: string | null
	isFavorite?: boolean
	showDelete?: boolean
	onFavoriteToggle?: (id: number) => void
	onDelete?: (id: number) => void
}

const badgeClassMap: Record<string, string> = {
	карточка: s.badgeCard,
	тест: s.badgeTest,
	қмж: s.badgeKmzh,
	презентация: s.badgePresentation,
	'жұмыс парағы': s.badgeCard,
	ойын: s.badgeTest,
	анимация: s.badgePresentation
}

export const MaterialCard = ({
	id,
	title,
	description,
	thumbnail,
	path,
	subjectName,
	gradeLabel,
	templateName,
	isFavorite = false,
	showDelete = true,
	onFavoriteToggle,
	onDelete
}: MaterialCardProps) => {
	// Материалдардың 99,9%-ында нобай жоқ (ескі жүйеден көшкенде сурет
	// файлдары тасылмай қалған). Бұрын бәріне бірдей сұр сурет қойылатын -
	// төрт карточка қатар тұрғанда каталог бұзылған сияқты көрінетін.
	const normalizedThumbnail =
		thumbnail &&
		thumbnail !== 'null' &&
		thumbnail !== 'None' &&
		thumbnail.trim() !== ''
			? thumbnail
			: null

	const templateCodeName = templateName?.toLowerCase() || 'card'
	const badgeClass = badgeClassMap[templateCodeName] || s.badgeCard

	const handleFavoriteClick = (e: React.MouseEvent) => {
		e.preventDefault()
		e.stopPropagation()
		onFavoriteToggle?.(id)
	}

	const handleDeleteClick = (e: React.MouseEvent) => {
		e.preventDefault()
		e.stopPropagation()
		onDelete?.(id)
	}

	return (
		<article className={s.card}>
			<div className={s.thumbnail}>
				{normalizedThumbnail ? (
					<img
						src={normalizedThumbnail}
						alt={title}
						className={s.thumbnailImage}
						loading="lazy"
					/>
				) : (
					<CardCover
						type={templateName}
						variantSeed={id}
					/>
				)}
				{templateName && (
					<span className={clsx(s.badge, badgeClass)}>{templateName}</span>
				)}
			</div>
			<div className={s.content}>
				{subjectName && <span className={s.subject}>{subjectName}</span>}
				<h3 className={s.title}>{title}</h3>
				{gradeLabel && <span className={s.grade}>{gradeLabel}</span>}
				{description && <p className={s.description}>{description}</p>}
				<div className={s.actions}>
					<Link
						to={path}
						className={s.link}
					>
						<Button className={s.button}>
							<Eye size={18} />
							{t('Көру')}
						</Button>
					</Link>
					<button
						type="button"
						className={clsx(s.iconButton, isFavorite && s.iconButtonActive)}
						onClick={handleFavoriteClick}
						title={isFavorite ? t('Таңдаулыдан алу') : t('Таңдаулыға қосу')}
					>
						<Star
							size={18}
							fill={isFavorite ? 'currentColor' : 'none'}
						/>
					</button>
					{showDelete && (
						<button
							type="button"
							className={clsx(s.iconButton, s.iconButtonDelete)}
							onClick={handleDeleteClick}
							title={t('Жою')}
						>
							<Trash2 size={18} />
						</button>
					)}
				</div>
			</div>
		</article>
	)
}
