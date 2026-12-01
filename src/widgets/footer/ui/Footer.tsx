import Logo from '@/shared/assets/images/logo.png'
import { Container } from '@/shared/ui/container'
import { Instagram, MessageCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import s from './Footer.module.scss'

export const Footer = () => {
	const year = new Date().getFullYear()

	const navLinks = [
		{ to: '/subjects', label: 'Пәндер' },
		{ to: '/tests', label: 'Тесттер' },
		{ to: '/lesson-plans/bastau', label: 'Сабақ жоспарлары' },
		{ to: '/profile', label: 'Профиль' }
	]

	const legalLinks = [
		{ to: '/legal/terms', label: 'Пользовательское соглашение' },
		{ to: '/legal/offer', label: 'Публичная оферта' },
		{ to: '/legal/privacy', label: 'Политика конфиденциальности' },
		{ to: '/legal/consent', label: 'Согласие на обработку данных' }
	]

	return (
		<footer className={s.footer}>
			<Container className={s.container}>
				<div className={s.top}>
					<div className={s.brand}>
						<img
							src={Logo}
							alt="DaraUstaz"
							className={s.logo}
						/>
						<span className={s.name}>DaraUstaz</span>
					</div>

					<nav
						className={s.nav}
						aria-label="Сайт бөлімдері"
					>
						{navLinks.map(link => (
							<Link
								key={link.to}
								to={link.to}
								className={s.navLink}
							>
								{link.label}
							</Link>
						))}
					</nav>

					<div className={s.socials}>
						<a
							href="https://instagram.com/ustazon"
							target="_blank"
							rel="noreferrer noopener"
							className={s.socialButton}
							aria-label="Instagram-дағы DaraUstaz"
						>
							<Instagram
								size={20}
								aria-hidden="true"
							/>
						</a>
						<a
							href="https://wa.me/7700XXXXXXX"
							target="_blank"
							rel="noreferrer noopener"
							className={s.socialButton}
							aria-label="WhatsApp арқылы жазу"
						>
							<MessageCircle
								size={20}
								aria-hidden="true"
							/>
						</a>
					</div>
				</div>

				<nav
					className={s.legalNav}
					aria-label="Құқықтық құжаттар"
				>
					{legalLinks.map(link => (
						<Link
							key={link.to}
							to={link.to}
							className={s.legalLink}
						>
							{link.label}
						</Link>
					))}
				</nav>

				<div className={s.bottom}>
					<span className={s.copyright}>
						© {year} DaraUstaz. Барлық құқықтар сақталған.
					</span>
					<span className={s.tagline}>Платформа мұғалімдер үшін жасалған</span>
				</div>
			</Container>
		</footer>
	)
}
