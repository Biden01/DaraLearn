import { useAuthStore } from '@/entities/user'
import hero from '@/shared/assets/images/home-illustration.png'
import { Container } from '@/shared/ui/container/ui/Container'
import { Link } from 'react-router-dom'
import s from './HeroSection.module.scss'

import { t, tr, useLang } from '@/shared/i18n'
export const HeroSection = () => {
	const { isAuthenticated } = useAuthStore()
	const isAuth = isAuthenticated()

	return (
		<section className={s.heroSection}>
			<Container className={s.container}>
				<div className={s.content}>
					<p className={s.eyebrow}>{t('DaraUstaz платформасы')}</p>

					<h1 className={s.title}>
						{/* выделено ключевое слово; порядок слов в языках разный */}
						{useLang.getState().lang === 'ru' ? (
							<>
								<span className={s.highlight}>Готовые материалы</span> к урокам для учителей
							</>
						) : (
							<>
								Мұғалімдерге арналған дайын сабақ <span className={s.highlight}>материалдары</span>
							</>
						)}
					</h1>

					<p className={s.subtitle}>
						{tr(
							'Презентациялар, жұмыс парақтары, ойындар, тесттер және ҚМЖ — бәрі бір жерде. ИИ көмекшілері сабаққа дайындалу уақытын қысқартады.',
							'Презентации, рабочие листы, игры, тесты и КСП — всё в одном месте. ИИ-помощники сокращают время подготовки к уроку.'
						)}
					</p>

					<div className={s.actions}>
						<Link
							to="/subjects"
							className={s.primaryAction}
						>
							{t('Пәндер каталогы')}
						</Link>

						{!isAuth && (
							<Link
								to="/register"
								className={s.secondaryAction}
							>
								{t('Тегін тіркелу')}
							</Link>
						)}
					</div>
				</div>

				<div className={s.illustration}>
					<div className={s.imageWrapper}>
						<img
							src={hero}
							alt={t('Сабаққа дайындалып отырған мұғалім')}
							className={s.heroImage}
						/>
						<div
							className={s.decorCircle}
							aria-hidden="true"
						></div>
					</div>
				</div>
			</Container>
		</section>
	)
}
