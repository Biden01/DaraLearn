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

export const AdminDashboardPage = () => {
	const { data, isLoading, isError, refetch } = useAdminStats(30)

	if (isLoading) {
		return <Loader text="Статистика жүктелуде..." />
	}

	if (isError || !data) {
		return (
			<ErrorState
				handleRetry={refetch}
				title="Статистиканы жүктеу мүмкін болмады"
				description="Серверге сұрау сәтсіз аяқталды. Қайта байқап көріңіз."
			/>
		)
	}

	return (
		<div className={s.page}>
			<header className={s.header}>
				<div>
					<h1 className={s.title}>Басқару панелі</h1>
					<p className={s.subtitle}>
						Платформа бойынша жиынтық көрсеткіштер
					</p>
				</div>

				<div className={s.headerLinks}>
					<Link
						to="/crm/users"
						className={s.headerLink}
					>
						Пайдаланушылар
					</Link>
					<Link
						to="/crm/subscriptions"
						className={s.headerLink}
					>
						Жазылымдар
					</Link>
					<Link
						to="/crm/password-resets"
						className={s.headerLink}
					>
						Құпиясөз өтінімдері
					</Link>
				</div>
			</header>

			<section
				className={s.heroRow}
				aria-label="Негізгі көрсеткіштер"
			>
				<StatCard
					hero
					label="Барлық пайдаланушы"
					value={data.users_total}
					hint={`${data.users_active.toLocaleString('kk-KZ')} белсенді · ${data.users_verified.toLocaleString('kk-KZ')} телефоны расталған`}
					icon={<Users />}
				/>

				<div className={s.heroSide}>
					<StatCard
						label="Бүгін тіркелді"
						value={data.users_new_today}
						hint={`7 күнде ${data.users_new_7d} · 30 күнде ${data.users_new_30d}`}
						icon={<UserPlus />}
					/>
					<StatCard
						label="Белсенді жазылым"
						value={data.subscriptions_active}
						hint={`${data.users_with_active_subscription.toLocaleString('kk-KZ')} пайдаланушыда қолжетімділік бар`}
						icon={<CreditCard />}
					/>
					<StatCard
						label="7 күнде бітеді"
						value={data.subscriptions_expiring_7d}
						hint={`${data.subscriptions_expired.toLocaleString('kk-KZ')} жазылым мерзімі өткен`}
						icon={<CalendarClock />}
					/>
					<StatCard
						label="Әкімшілер"
						value={data.users_admins}
						hint="Панельге кіре алатын аккаунттар"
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
						<strong>{data.password_resets_pending}</strong> құпиясөзді
						қалпына келтіру өтінімі қаралуын күтіп тұр
					</span>
					<span className={s.alertAction}>Кезекті ашу →</span>
				</Link>
			)}

			<section className={s.charts}>
				<RegistrationsChart data={data.registrations_daily} />
				<SubjectBars data={data.subscriptions_by_subject} />
			</section>

			<section
				className={s.contentRow}
				aria-label="Контент көлемі"
			>
				<StatCard
					label="Материал карточкалары"
					value={data.content.cards}
					icon={<BookOpen />}
				/>
				<StatCard
					label="ҚМЖ жоспарлары"
					value={data.content.qmj}
					icon={<FileText />}
				/>
				<StatCard
					label="Тесттер"
					value={data.content.tests}
					icon={<FileText />}
				/>
			</section>
		</div>
	)
}

export default AdminDashboardPage
