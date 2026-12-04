import { Button } from '@/shared/ui/button'
import { AlertTriangle } from 'lucide-react'
import s from './ErrorState.module.scss'

import { t, tr } from '@/shared/i18n'
interface ErrorStateProps {
	handleRetry: () => void
	title?: string
	description?: string
}

export const ErrorState = ({
	handleRetry,
	title = tr('Жүктеу сәтсіз аяқталды', 'Не удалось загрузить'),
	description = tr('Деректерді жүктеу кезінде қате пайда болды. Қайта байқап көріңіз.', 'При загрузке данных произошла ошибка. Попробуйте ещё раз.')
}: ErrorStateProps) => {
	return (
		<div
			className={s.errorState}
			role="alert"
		>
			<div
				className={s.errorIcon}
				aria-hidden="true"
			>
				<AlertTriangle />
			</div>
			<h3 className={s.errorTitle}>{title}</h3>
			<p className={s.errorDescription}>{description}</p>
			<Button onClick={handleRetry}>{t('Қайта жүктеу')}</Button>
		</div>
	)
}
