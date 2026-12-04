import { Container } from '@/shared/ui/container'
import { Link, useNavigate } from 'react-router-dom'
import s from './NotFoundPage.module.scss'

import { t, tr } from '@/shared/i18n'
const SUGGESTIONS = [
	{ to: '/subjects', label: t('Пәндер каталогы') },
	{ to: '/tests', label: t('Тесттер') },
	{ to: '/lesson-plans-list', label: t('Сабақ жоспарлары') }
]

export const NotFoundPage = () => {
	const navigate = useNavigate()

	return (
		<Container>
			<div className={s.notFound}>
				<span className={s.code}>404</span>

				<h1 className={s.title}>{t('Бұл бет табылмады')}</h1>

				<p className={s.description}>
					{tr(
						'Сілтеме ескірген немесе мекенжайда қате болуы мүмкін. Төмендегі бөлімдерден іздеп көріңіз.',
						'Ссылка могла устареть, или в адресе ошибка. Поищите в разделах ниже.'
					)}
				</p>

				<div className={s.actions}>
					<Link
						to="/"
						className={s.primaryButton}
					>
						{t('Басты бетке')}
					</Link>
					<button
						type="button"
						onClick={() => navigate(-1)}
						className={s.secondaryButton}
					>
						{t('Артқа')}
					</button>
				</div>

				<nav
					className={s.suggestions}
					aria-label={t('Пайдалы сілтемелер')}
				>
					{SUGGESTIONS.map(item => (
						<Link
							key={item.to}
							to={item.to}
							className={s.suggestionLink}
						>
							{item.label}
						</Link>
					))}
				</nav>
			</div>
		</Container>
	)
}

export default NotFoundPage
