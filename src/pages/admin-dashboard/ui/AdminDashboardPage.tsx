import { useAdminStats } from '@/entities/admin'
import { ErrorState } from '@/shared/ui/error-state'
import { Loader } from '@/shared/ui/loader'
import { StatCard } from '@/shared/ui/stat-card'
import {
	BookOpen,
	CalendarClock,
	CreditCard,
	FileText,
	KeyRound,
	ShieldCheck,
	UserPlus,
	Users
} from 'lucide-react'
import { Link } from 'react-router-dom'
import s from './AdminDashboardPage.module.scss'
import { RegistrationsChart } from './RegistrationsChart'
import { SubjectBars } from './SubjectBars'

import { t, tr } from '@/shared/i18n'
export const AdminDashboardPage = () => {
	const { data, isLoading, isError, refetch } = useAdminStats(30)

	if (isLoading) {
		return <Loader text={t('Статистика жүктелуде...')} />
	}

	if (isError || !data) {
		return (
			<ErrorState
				handleRetry={refetch}
				title={t('Статистиканы жүктеу мүмкін болмады')}
				description={t('Серверге сұрау сәтсіз аяқталды. Қайта байқап көріңіз.')}
			/>
		)
	}

	return (
		<div className={s.page}>
			<header className={s.header}>
				<div>
					<h1 className={s.title}>{t('Басқару панелі')}</h1>
					<p className={s.subtitle}>
						{t('Платформа бойынша жиынтық көрсеткіштер')}
					</p>
				</div>

				<div className={s.headerLinks}>
					<Link
						to="/crm/users"
						className={s.headerLink}
					>
						{t('Пайдаланушылар')}
					</Link>
					<Link
						to="/crm/subscriptions"
						className={s.headerLink}
					>
						{t('Жазылымдар')}
					</Link>
					<Link
						to="/crm/password-resets"
						className={s.headerLink}
					>
						{t('Құпиясөз өтінімдері')}
					</Link>
				</div>
			</header>

			<section
				className={s.heroRow}
				aria-label={t('Негізгі көрсеткіштер')}
			>
				<StatCard
					hero
					label={t('Барлық пайдаланушы')}
					value={data.users_total}
					hint={tr(`${data.users_active.toLocaleString('kk-KZ')} белсенді · ${data.users_verified.toLocaleString('kk-KZ')} телефоны расталған`, `активных: ${data.users_active.toLocaleString('ru-RU')} · с подтверждённым телефоном: ${data.users_verified.toLocaleString('ru-RU')}`)}
					icon={<Users />}
				/>

				<div className={s.heroSide}>
					<StatCard
						label={t('Бүгін тіркелді')}
						value={data.users_new_today}
						hint={tr(`7 күнде ${data.users_new_7d} · 30 күнде ${data.users_new_30d}`, `за 7 дней ${data.users_new_7d} · за 30 дней ${data.users_new_30d}`)}
						icon={<UserPlus />}
					/>
					<StatCard
						label={tr('Белсенді жазылым', 'Активные подписки')}
						value={data.subscriptions_active}
						hint={tr(`${data.users_with_active_subscription.toLocaleString('kk-KZ')} пайдаланушыда қолжетімділік бар`, `доступ есть у ${data.users_with_active_subscription.toLocaleString('ru-RU')} пользователей`)}
						icon={<CreditCard />}
					/>
					<StatCard
						label={t('7 күнде бітеді')}
						value={data.subscriptions_expiring_7d}
						hint={tr(`${data.subscriptions_expired.toLocaleString('kk-KZ')} жазылым мерзімі өткен`, `просроченных подписок: ${data.subscriptions_expired.toLocaleString('ru-RU')}`)}
						icon={<CalendarClock />}
					/>
					<StatCard
						label={t('Әкімшілер')}
						value={data.users_admins}
						hint={t('Панельге кіре алатын аккаунттар')}
						icon={<ShieldCheck />}
					/>
				</div>
			</section>

			{data.password_resets_pending > 0 && (
				<Link
					to="/crm/password-resets"
					className={s.alert}
				>
					<KeyRound
						size={18}
						aria-hidden="true"
					/>
					<span>
						{tr(
							`${data.password_resets_pending} құпиясөзді қалпына келтіру өтінімі қаралуын күтіп тұр`,
							`Заявок на восстановление пароля ждут проверки: ${data.password_resets_pending}`
						)}
					</span>
					<span className={s.alertAction}>{t('Кезекті ашу →')}</span>
				</Link>
			)}

			<section className={s.charts}>
				<RegistrationsChart data={data.registrations_daily} />
				<SubjectBars data={data.subscriptions_by_subject} />
			</section>

			<section
				className={s.contentRow}
				aria-label={t('Контент көлемі')}
			>
				<StatCard
					label={t('Материал карточкалары')}
					value={data.content.cards}
					icon={<BookOpen />}
				/>
				<StatCard
					label={t('ҚМЖ жоспарлары')}
					value={data.content.qmj}
					icon={<FileText />}
				/>
				<StatCard
					label={t('Тесттер')}
					value={data.content.tests}
					icon={<FileText />}
				/>
			</section>
		</div>
	)
}

export default AdminDashboardPage
