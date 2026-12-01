import {
	normalizeShowCode,
	presentPaths,
	presentSessionApi
} from '@/entities/present-session'
import { Button } from '@/shared/ui/button'
import { isAxiosError } from 'axios'
import { Presentation } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import s from './PresentJoinPage.module.scss'

import { t, tr } from '@/shared/i18n'
/**
 * Opened on the classroom computer: no login, just the show code the teacher
 * reads off their phone. Checks the code, then opens the fullscreen screen.
 */
export const PresentJoinPage = () => {
	const navigate = useNavigate()
	const [params] = useSearchParams()
	const [code, setCode] = useState(params.get('code') ?? '')
	const [error, setError] = useState<string | null>(null)
	const [loading, setLoading] = useState(false)

	useEffect(() => {
		document.title = tr('Көрсетілімге қосылу — DaraUstaz', 'Подключение к показу — DaraUstaz')
	}, [])

	const onSubmit = async (e: FormEvent) => {
		e.preventDefault()
		const showCode = normalizeShowCode(code)
		if (!showCode) {
			setError(tr('Код осындай болуы керек: aq-borik-27', 'Код должен выглядеть так: aq-borik-27'))
			return
		}
		setError(null)
		setLoading(true)
		try {
			await presentSessionApi.getPublic(showCode)
			// Fullscreen needs a user gesture, and this submit is one.
			void document.documentElement.requestFullscreen?.().catch(() => {})
			navigate(presentPaths.show(showCode))
		} catch (err) {
			const status = isAxiosError(err) ? err.response?.status : undefined
			setError(
				status === 404
					? t('Мұндай код табылмады немесе көрсетілім аяқталған.')
					: status === 429
						? t('Тым көп қате әрекет. 10 минуттан кейін қайталаңыз.')
						: t('Сервермен байланыс жоқ. Қайталап көріңіз.')
			)
		} finally {
			setLoading(false)
		}
	}

	return (
		<div className={s.page}>
			<form
				className={s.card}
				onSubmit={onSubmit}
			>
				<Presentation
					size={40}
					className={s.icon}
				/>
				<h1 className={s.title}>{t('Көрсетілімге қосылу')}</h1>
				<p className={s.text}>
					{t('Мұғалімнің телефонындағы кодты енгізіңіз')}
				</p>
				<input
					className={s.input}
					value={code}
					onChange={e => setCode(e.target.value)}
					placeholder="aq-borik-27"
					autoFocus
					autoComplete="off"
					autoCapitalize="none"
					spellCheck={false}
					aria-label={t('Көрсетілім коды')}
					aria-invalid={error ? true : undefined}
				/>
				{error && (
					<p
						className={s.error}
						role="alert"
					>
						{error}
					</p>
				)}
				<Button
					type="submit"
					size="lg"
					fullWidth
					loading={loading}
				>
					{t('Ашу')}
				</Button>
			</form>
		</div>
	)
}

export default PresentJoinPage
