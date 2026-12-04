import { useAuthStore } from '@/entities/user'
import logo from '@/shared/assets/images/logo.png'
import { Button } from '@/shared/ui/button'
import { Container } from '@/shared/ui/container'
import clsx from 'clsx'
import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { UserMenu } from '../user-menu/UserMenu'
import s from './Header.module.scss'

import { t, useLang } from '@/shared/i18n'
const NAV_LINKS = [
	{ to: '/subjects', label: t('Пәндер каталогы') },
	{ to: '/tests', label: t('Тесттер') },
	{ to: '/lesson-plans-list', label: t('Сабақ жоспарлары') },
	{ to: '/ai-chat', label: t('ИИ чат') },
	{ to: '/presentations', label: t('Сабақта көрсету') },
	{ to: '/billing', label: t('Жазылым') }
]

export const Header = () => {
	const navigate = useNavigate()
	const location = useLocation()
	const { isAuthenticated } = useAuthStore()
	const isAuth = isAuthenticated()
	const [isMenuOpen, setIsMenuOpen] = useState(false)
	const { lang, setLang } = useLang()

	// Бет ауысқанда мобильді мәзірді жабамыз
	useEffect(() => {
		setIsMenuOpen(false)
	}, [location.pathname])

	useEffect(() => {
		if (!isMenuOpen) return

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') setIsMenuOpen(false)
		}

		document.addEventListener('keydown', handleKeyDown)
		return () => document.removeEventListener('keydown', handleKeyDown)
	}, [isMenuOpen])

	return (
		<header className={s.header}>
			<Container className={s.container}>
				<div className={s.leftSide}>
					<Link
						to="/"
						className={s.logoLink}
						aria-label={t('DaraUstaz — басты бет')}
					>
						<img
							className={s.logo}
							src={logo}
							alt=""
						/>
						<span className={s.wordmark}>
							Dara<span className={s.wordmarkAccent}>Ustaz</span>
						</span>
					</Link>

					<nav
						className={s.nav}
						aria-label={t('Негізгі навигация')}
					>
						{NAV_LINKS.map(link => (
							<NavLink
								key={link.to}
								to={link.to}
								className={({ isActive }) =>
									clsx(s.navLink, isActive && s.navLinkActive)
								}
							>
								{link.label}
							</NavLink>
						))}
					</nav>
				</div>

				<div className={s.rightSide}>
					<div className={s.lang} role="group" aria-label={t('Тіл')}>
						{(['kk', 'ru'] as const).map(l => (
							<button
								key={l}
								type="button"
								aria-pressed={lang === l}
								onClick={() => lang !== l && setLang(l, { persist: true, reload: true })}
							>
								{l === 'kk' ? 'ҚАЗ' : 'РУС'}
							</button>
						))}
					</div>
					{isAuth && (
						// Кабинет платформы (классы, ученики, расписание) — отдельное приложение на /app
						<a
							href="/app/"
							className={s.cabinetLink}
						>
							{t('Кабинет')}
						</a>
					)}
					{isAuth ? (
						<UserMenu />
					) : (
						<Button
							onClick={() => navigate('/login')}
							variant="primary"
							size="sm"
							className={s.loginBtn}
						>
							{t('Кіру')}
						</Button>
					)}

					<button
						type="button"
						className={s.menuToggle}
						onClick={() => setIsMenuOpen(prev => !prev)}
						aria-expanded={isMenuOpen}
						aria-controls="mobile-nav"
						aria-label={isMenuOpen ? t('Мәзірді жабу') : t('Мәзірді ашу')}
					>
						{isMenuOpen ? <X size={22} /> : <Menu size={22} />}
					</button>
				</div>
			</Container>

			<div
				id="mobile-nav"
				className={clsx(s.mobileNav, isMenuOpen && s.mobileNavOpen)}
				hidden={!isMenuOpen}
			>
				<Container>
					<nav
						className={s.mobileNavList}
						aria-label={t('Мобильді навигация')}
					>
						{NAV_LINKS.map(link => (
							<NavLink
								key={link.to}
								to={link.to}
								className={({ isActive }) =>
									clsx(s.mobileNavLink, isActive && s.mobileNavLinkActive)
								}
							>
								{link.label}
							</NavLink>
						))}
					</nav>
				</Container>
			</div>
		</header>
	)
}
