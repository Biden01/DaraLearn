import { Button } from '@/shared/ui/button'
import { AlertTriangle } from 'lucide-react'
import s from './ErrorState.module.scss'

interface ErrorStateProps {
	handleRetry: () => void
	title?: string
	description?: string
}

export const ErrorState = ({
	handleRetry,
	title = 'Жүктеу сәтсіз аяқталды',
	description = 'Деректерді жүктеу кезінде қате пайда болды. Қайта байқап көріңіз.'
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
			<Button onClick={handleRetry}>Қайта жүктеу</Button>
		</div>
	)
}
