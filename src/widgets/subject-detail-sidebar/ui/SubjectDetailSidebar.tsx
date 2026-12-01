import type { CardDetailResponse } from '@/entities/card/api/cardApi'
import { useNavigate } from 'react-router-dom'
import s from './SubjectDetailSidebar.module.scss'

import { t, tr } from '@/shared/i18n'
interface SubjectDetailSidebarProps {
	lesson: CardDetailResponse
}

export const SubjectDetailSidebar = ({ lesson }: SubjectDetailSidebarProps) => {
	const navigate = useNavigate()

	const quarterLabel = lesson.quarter ? tr(`${lesson.quarter} тоқсан`, `${lesson.quarter} четверть`) : null
	const gradeLabel = lesson.grade ? tr(`${lesson.grade} сынып`, `${lesson.grade} класс`) : null
	const institutionType = lesson.institution_types?.[0]?.name ?? null
	const topicName = lesson.topic?.topic ?? null

	return (
		<aside className={s.root}>
			<h2 className={s.heading}>{t('Маңызды ақпарат')}</h2>

			<div className={s.cards}>
				<button
					className={s.card}
					onClick={() => navigate('/tests')}
				>
					<div className={s.cardMeta}>
						<span className={s.cardLabel}>{t('Тапсырмалар')}</span>
						{/* <span className={s.cardSub}>{t('Тесттер саны: 3')}</span> */}
					</div>
					<span className={s.cardAction}>{t('Өту')}</span>
				</button>

				{topicName && (
					<div className={s.card}>
						<div className={s.cardMeta}>
							<span className={s.cardLabel}>{t('Бөлім')}</span>
							<span className={s.cardSub}>{topicName}</span>
						</div>
					</div>
				)}

				{institutionType && (
					<div className={s.card}>
						<div className={s.cardMeta}>
							<span className={s.cardLabel}>{t('Оқу материалы')}</span>
							<span className={s.cardSub}>{institutionType}</span>
						</div>
					</div>
				)}
			</div>

			<div className={s.divider} />

			<div className={s.stats}>
				{gradeLabel && (
					<div className={s.stat}>
						<div className={s.statValue}>{lesson.grade}</div>
						<div className={s.statLabel}>{t('Сынып')}</div>
					</div>
				)}
				{quarterLabel && (
					<div className={s.stat}>
						<div className={s.statValue}>{lesson.quarter}</div>
						<div className={s.statLabel}>{t('Тоқсан')}</div>
					</div>
				)}
			</div>

			<button
				className={s.backBtn}
				onClick={() => navigate(-1)}
			>
				<span className={s.backIcon} />
				{t('Курстарға оралу')}
			</button>
		</aside>
	)
}
