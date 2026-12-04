import { Link } from 'react-router-dom'
import s from '../SubjectsMaterialsPage.module.scss'

import { t } from '@/shared/i18n'
interface TopicFilterBadgeProps {
	topicName: string
	subjectCode: string
	windowId?: number
}

export const TopicFilterBadge = ({
	topicName,
	subjectCode,
	windowId
}: TopicFilterBadgeProps) => {
	const resetLink = `/subjects-materials/${subjectCode}${windowId ? `?window=${windowId}` : ''}`

	return (
		<div className={s.topicFilter}>
			<div className={s.topicFilterContent}>
				<div className={s.topicFilterIcon}>📚</div>
				<span>
					{t('Тақырып:')} <strong>{topicName}</strong>
				</span>
			</div>
			<Link to={resetLink} className={s.topicFilterReset}>
				{t('Тақырыпты алып тастау')}
			</Link>
		</div>
	)
}
