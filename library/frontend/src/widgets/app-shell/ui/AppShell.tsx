import { useAuthStore, useIsAdmin } from '@/entities/user'
import { logoutUser } from '@/features/auth/api/loginApi'
import logo from '@/shared/assets/images/logo.png'
import { useLang, useTr } from '@/shared/i18n'
import clsx from 'clsx'
import { LogOut, Menu, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { NAV_BOTTOM, NAV_GROUPS, ROLE_LABEL, type NavItem } from './nav'
import s from './AppShell.module.scss'

// Учитель работает в кабинете /app: там одно меню, а эти разделы открываются в нём через iframe (#/u/<раздел>).
// Здесь — только содержимое страницы; переход в уже перенесённые разделы уводит всё окно в кабинет.
const EMBEDDED = typeof window !== 'undefined' && window.self !== window.top
const SECTION: [RegExp, string][] = [
	[/^\/(lesson-plans|lesson-plans-list)(\/|$)/, 'plans'],
	[/^\/tests(\/|$)/, 'tests'],
	[/^\/(ai-chat|ai-preza|ai-test)(\/|$)/, 'ai'],
	[/^\/presentations(\/|$)/, 'show'],
]
const MOVED: [RegExp, string][] = [
	[/^\/$/, '/app/'],
	[/^\/(login|register)(\/|$)/, '/app/'],
	[/^\/(library|subjects|subjects-materials|subject-windows|materials)(\/|$)/, '/app/#/library'],
	[/^\/(billing|subscriptions)(\/|$)/, '/app/#/billing'],
	[/^\/(profile|profile-settings)(\/|$)/, '/app/#/profile'],
]
function cabinetUrl(path: string, search: string): string | null {
	const moved = MOVED.find(([re]) => re.test(path))
	if (moved) return moved[1]
	if (EMBEDDED) return null
	const sec = SECTION.find(([re]) => re.test(path))
	return sec ? `/app/#/u/${sec[1]}?p=${encodeURIComponent(path + search)}` : null
}

/**
 * Оболочка DaraUstaz для вошедшего учителя — та же, что в кабинете платформы (/app):
 * боковое меню группами, сверху поиск, язык ҚАЗ/РУС и профиль.
 */
export const AppShell = ({ children }: { children: ReactNode }) => {
	const tr = useTr()
	const { lang, setLang } = useLang()
	const user = useAuthStore(state => state.user)
	const logout = useAuthStore(state => state.logout)
	const { isAdmin } = useIsAdmin()
	const navigate = useNavigate()
	const location = useLocation()
	const [menuOpen, setMenuOpen] = useState(false)
	const [query, setQuery] = useState('')
	const searchRef = useRef<HTMLInputElement>(null)

	useEffect(() => setMenuOpen(false), [location.pathname])

	// один кабинет: перенесённые разделы и открытые напрямую страницы библиотеки ведут в /app
	const target = cabinetUrl(location.pathname, location.search)
	useEffect(() => {
		if (target) (window.top ?? window).location.href = target
	}, [target])

	// Ctrl/⌘+K — поиск, как в кабинете
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
				e.preventDefault()
				searchRef.current?.focus()
			}
			if (e.key === 'Escape') setMenuOpen(false)
		}
		document.addEventListener('keydown', onKey)
		return () => document.removeEventListener('keydown', onKey)
	}, [])

	const onSearch = (e: FormEvent) => {
		e.preventDefault()
		const q = query.trim()
		if (q) navigate(`/library?q=${encodeURIComponent(q)}`)
	}

	const onLogout = () => {
		void logoutUser()
			.catch(() => undefined)
			.finally(() => {
				logout()
				navigate('/login')
			})
	}

	const link = (item: NavItem) => {
		const Icon = item.icon
		const label = tr(item.kk, item.ru)
		const inner = (
			<>
				<span className={s.navIcon} aria-hidden="true">
					<Icon size={18} strokeWidth={2} />
				</span>
				<span className={s.navLabel}>{label}</span>
			</>
		)
		if (item.external) {
			return (
				<a key={item.to} href={item.to} className={s.navLink}>
					{inner}
				</a>
			)
		}
		return (
			<NavLink
				key={item.to}
				to={item.to}
				end={item.end}
				className={({ isActive }) => clsx(s.navLink, isActive && s.navLinkActive)}
			>
				{inner}
			</NavLink>
		)
	}

	const role = ROLE_LABEL[user?.role ?? 'teacher'] ?? ROLE_LABEL.teacher

	if (target) return null
	if (EMBEDDED) return <main id="main-content" className={s.embedded}>{children}</main>

	return (
		<div className={clsx(s.shell, menuOpen && s.menuOpen)}>
			<a href="#main-content" className="skip-link">
				{tr('Мазмұнға өту', 'Перейти к содержанию')}
			</a>

			<aside className={s.sidebar} aria-label={tr('Мәзір', 'Меню')}>
				<Link to="/" className={s.brand} aria-label={tr('DaraUstaz — басты бет', 'DaraUstaz — главная')}>
					<img src={logo} alt="" className={s.brandLogo} />
					<span>
						Dara<span className={s.brandAccent}>Ustaz</span>
					</span>
				</Link>

				<nav className={s.nav}>
					{NAV_GROUPS.map((g, i) => (
						<div key={g.kk ?? i} className={s.navGroup} role="group" aria-label={g.kk ? tr(g.kk, g.ru ?? g.kk) : undefined}>
							{g.kk && (
								<div className={s.navGroupTitle} aria-hidden="true">
									{tr(g.kk, g.ru ?? g.kk)}
								</div>
							)}
							{g.items.map(link)}
						</div>
					))}
				</nav>

				<nav className={clsx(s.nav, s.navBottom)}>
					{NAV_BOTTOM.filter(item => !item.adminOnly || isAdmin).map(link)}
					<button type="button" className={s.navLink} onClick={onLogout}>
						<span className={s.navIcon} aria-hidden="true">
							<LogOut size={18} strokeWidth={2} />
						</span>
						<span className={s.navLabel}>{tr('Шығу', 'Выйти')}</span>
					</button>
				</nav>
			</aside>

			{menuOpen && <div className={s.overlay} onClick={() => setMenuOpen(false)} aria-hidden="true" />}

			<header className={s.topbar}>
				<button
					type="button"
					className={s.burger}
					onClick={() => setMenuOpen(open => !open)}
					aria-expanded={menuOpen}
					aria-label={menuOpen ? tr('Мәзірді жабу', 'Закрыть меню') : tr('Мәзірді ашу', 'Открыть меню')}
				>
					{menuOpen ? <X size={20} /> : <Menu size={20} />}
				</button>

				<form className={s.search} role="search" onSubmit={onSearch}>
					<Search size={18} aria-hidden="true" />
					<input
						ref={searchRef}
						value={query}
						onChange={e => setQuery(e.target.value)}
						placeholder={tr('Материалдарды іздеу…', 'Поиск материалов…')}
						aria-label={tr('Материалдарды іздеу', 'Поиск материалов')}
					/>
					<kbd className={s.kbd}>Ctrl K</kbd>
				</form>

				<div className={s.topRight}>
					<div className={s.lang} role="group" aria-label={tr('Тіл', 'Язык')}>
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

					<Link to="/profile" className={s.user}>
						<span className={s.avatar} aria-hidden="true">
							{(user?.name ?? '?').trim().charAt(0).toUpperCase()}
						</span>
						<span className={s.userText}>
							<span className={s.userName}>{user?.name}</span>
							<span className={s.userRole}>{tr(role[0], role[1])}</span>
						</span>
					</Link>
				</div>
			</header>

			<main id="main-content" className={s.main}>
				{children}
			</main>
		</div>
	)
}
