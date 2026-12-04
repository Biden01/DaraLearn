import { useAdminStats } from '@/entities/admin'
import { useMe } from '@/entities/user'
import clsx from 'clsx'
import {
	ArrowLeft,
	CreditCard,
	KeyRound,
	LayoutDashboard,
	LayoutTemplate,
	Library,
	Users
} from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import s from './AdminLayout.module.scss'

import { t, tr } from '@/shared/i18n'
interface NavItem {
	to: string
	label: string
	icon: typeof LayoutDashboard
	end: boolean
	badgeKey?: 'password_resets_pending'
}

const NAV_ITEMS: NavItem[] = [
	{ to: '/crm', label: t('Басқару панелі'), icon: LayoutDashboard, end: true },
	{ to: '/crm/users', label: t('Пайдаланушылар'), icon: Users, end: false },
	{ to: '/crm/subscriptions', label: t('Жазылымдар'), icon: CreditCard, end: false },
	{ to: '/crm/payments', label: t('Төлемдер'), icon: CreditCard, end: false },
	{
		to: '/crm/materials',
		label: t('Материалдар'),
		icon: Library,
		end: false
	},
	{
		to: '/crm/presentation-templates',
		label: t('Презентация шаблондары'),
		icon: LayoutTemplate,
		end: false
	},
	{
		to: '/crm/password-resets',
		label: t('Құпиясөз өтінімдері'),
		icon: KeyRound,
		end: false,
		badgeKey: 'password_resets_pending'
	}
]

export const AdminLayout = () => {
	const { data: me } = useMe()
	// Кезекте қаралмаған өтінім бар-жоғын мәзірде көрсетеміз
	const { data: stats } = useAdminStats(30)

	return (
		<div className={s.shell}>
			<aside className={s.sidebar}>
				<div className={s.brand}>
					<span className={s.brandName}>DaraUstaz CRM</span>
					<span className={s.brandHint}>{t('Әкімші панелі')}</span>
				</div>

				<nav
					className={s.nav}
					aria-label={t('CRM бөлімдері')}
				>
					{NAV_ITEMS.map(({ to, label, icon: Icon, end, badgeKey }) => {
						const pending = badgeKey ? (stats?.[badgeKey] ?? 0) : 0

						return (
							<NavLink
								key={to}
								to={to}
								end={end}
								className={({ isActive }) =>
									clsx(s.navLink, isActive && s.navLinkActive)
								}
							>
								<Icon
									size={18}
									aria-hidden="true"
								/>
								<span className={s.navLabel}>{label}</span>
								{pending > 0 && (
									<span
										className={s.navBadge}
										aria-label={tr(`${pending} өтінім қаралуын күтуде`, `Заявок на проверке: ${pending}`)}
									>
										{pending}
									</span>
								)}
							</NavLink>
						)
					})}
				</nav>

				<div className={s.sidebarFooter}>
					{me && (
						<div className={s.user}>
							<span className={s.userName}>{me.name}</span>
							<span className={s.userRole}>
								{me.is_superuser ? t('Суперәкімші') : t('Әкімші')}
							</span>
						</div>
					)}

					<NavLink
						to="/"
						className={s.backLink}
					>
						<ArrowLeft
							size={16}
							aria-hidden="true"
						/>
						{t('Сайтқа қайту')}
					</NavLink>
				</div>
			</aside>

			<main
				className={s.content}
				id="admin-content"
			>
				<Outlet />
			</main>
		</div>
	)
}