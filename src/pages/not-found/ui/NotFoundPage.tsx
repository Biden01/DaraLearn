import { Container } from '@/shared/ui/container'
import { Link, useNavigate } from 'react-router-dom'
import s from './NotFoundPage.module.scss'

const SUGGESTIONS = [
	{ to: '/subjects', label: 'Пәндер каталогы' },
	{ to: '/tests', label: 'Тесттер' },
	{ to: '/lesson-plans-list', label: 'Сабақ жоспарлары' }
]

export const NotFoundPage = () => {
	const navigate = useNavigate()

	return (
		<Container>
			<div className={s.notFound}>
				<span className={s.code}>404</span>

				<h1 className={s.title}>Бұл бет табылмады</h1>

				<p className={s.description}>
					Сілтеме ескірген немесе мекенжайда қате болуы мүмкін. Төмендегі
					бөлімдерден іздеп көріңіз.
				</p>

				<div className={s.actions}>
					<Link
						to="/"
						className={s.primaryButton}
					>
						Басты бетке
					</Link>
					<button
						type="button"
						onClick={() => navigate(-1)}
						className={s.secondaryButton}
					>
						Артқа
					</button>
				</div>

				<nav
					className={s.suggestions}
					aria-label="Пайдалы сілтемелер"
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
