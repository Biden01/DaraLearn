import s from '../SubjectsMaterialsPage.module.scss'

import { t } from '@/shared/i18n'
interface WindowFilterBadgeProps {
	windowName: string
	onReset: () => void
}

export const WindowFilterBadge = ({
	windowName,
	onReset
}: WindowFilterBadgeProps) => {
	return (
		<div className={s.windowFilter}>
			<div className={s.windowFilterTitle}>{t('Бөлім:')} {windowName}</div>
			<button onClick={onReset} className={s.windowFilterReset}>
				{t('Қалпына келтіру')}
				<span className={s.resetIcon}>✕</span>
			</button>
		</div>
	)
}
