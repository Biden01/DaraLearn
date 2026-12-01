import { useAuthStore } from '@/entities/user'
import hero from '@/shared/assets/images/home-illustration.png'
import { Container } from '@/shared/ui/container/ui/Container'
import { Link } from 'react-router-dom'
import s from './HeroSection.module.scss'

export const HeroSection = () => {
	const { isAuthenticated } = useAuthStore()
	const isAuth = isAuthenticated()

	return (
		<section className={s.heroSection}>
			<Container className={s.container}>
				<div className={s.content}>
					<p className={s.eyebrow}>DaraUstaz платформасы</p>

					<h1 className={s.title}>
						Мұғалімдерге арналған дайын сабақ{' '}
						<span className={s.highlight}>материалдары</span>
					</h1>

					<p className={s.subtitle}>
						Презентациялар, жұмыс парақтары, ойындар, тесттер және ҚМЖ — бәрі
						бір жерде. ИИ көмекшілері сабаққа дайындалу уақытын қысқартады.
					</p>

					<div className={s.actions}>
						<Link
							to="/subjects"
							className={s.primaryAction}
						>
							Пәндер каталогы
						</Link>

						{!isAuth && (
							<Link
								to="/register"
								className={s.secondaryAction}
							>
								Тегін тіркелу
							</Link>
						)}
					</div>
				</div>

				<div className={s.illustration}>
					<div className={s.imageWrapper}>
						<img
							src={hero}
							alt="Сабаққа дайындалып отырған мұғалім"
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
