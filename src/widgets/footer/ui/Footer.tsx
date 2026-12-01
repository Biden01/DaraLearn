import Logo from '@/shared/assets/images/logo.png'
import { Container } from '@/shared/ui/container'
import { Instagram, MessageCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import s from './Footer.module.scss'

import { t } from '@/shared/i18n'
export const Footer = () => {
	const year = new Date().getFullYear()

	const navLinks = [
		{ to: '/subjects', label: t('Пәндер') },
		{ to: '/tests', label: t('Тесттер') },
		{ to: '/lesson-plans/bastau', label: t('Сабақ жоспарлары') },
		{ to: '/profile', label: t('Профиль') }
	]

	const legalLinks = [
		{ to: '/legal/terms', label: t('Пользовательское соглашение') },
		{ to: '/legal/offer', label: t('Публичная оферта') },
		{ to: '/legal/privacy', label: t('Политика конфиденциальности') },
		{ to: '/legal/consent', label: t('Согласие на обработку данных') }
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
						aria-label={t('Сайт бөлімдері')}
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
							aria-label={t('Instagram-дағы DaraUstaz')}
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
							aria-label={t('WhatsApp арқылы жазу')}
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
					aria-label={t('Құқықтық құжаттар')}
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
						© {year} {t('DaraUstaz. Барлық құқықтар сақталған.')}
					</span>
					<span className={s.tagline}>{t('Платформа мұғалімдер үшін жасалған')}</span>
				</div>
			</Container>
		</footer>
	)
}
