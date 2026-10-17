import type {
	UserSort,
	UserStatusFilter,
	UserSubscriptionFilter
} from '@/entities/admin'
import { useAdminUsers } from '@/entities/admin'
import { formatDate } from '@/shared/lib/formatDate'
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue'
import { Badge } from '@/shared/ui/badge'
import { EmptyState } from '@/shared/ui/empty-state'
import { ErrorState } from '@/shared/ui/error-state'
import { Loader } from '@/shared/ui/loader'
import { Pagination } from '@/shared/ui/pagination'
import { SearchInput } from '@/shared/ui/search-input'
import { TableShell } from '@/shared/ui/table'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import s from './AdminUsersPage.module.scss'

const PAGE_SIZE = 25

const STATUS_OPTIONS: { value: UserStatusFilter | ''; label: string }[] = [
	{ value: '', label: 'Барлық статус' },
	{ value: 'active', label: 'Белсенді' },
	{ value: 'blocked', label: 'Бұғатталған' },
	{ value: 'verified', label: 'Телефоны расталған' },
	{ value: 'unverified', label: 'Расталмаған' },
	{ value: 'admin', label: 'Әкімшілер' }
]

const SUBSCRIPTION_OPTIONS: {
	value: UserSubscriptionFilter | ''
	label: string
}[] = [
	{ value: '', label: 'Жазылымы — бәрі' },
	{ value: 'active', label: 'Белсенді жазылым' },
	{ value: 'expired', label: 'Мерзімі өткен' },
	{ value: 'none', label: 'Жазылымы жоқ' }
]

const SORT_OPTIONS: { value: UserSort; label: string }[] = [
	{ value: 'created_desc', label: 'Жаңа тіркелгендер' },
	{ value: 'created_asc', label: 'Ескі тіркелгендер' },
	{ value: 'name_asc', label: 'Аты (А→Я)' },
	{ value: 'name_desc', label: 'Аты (Я→А)' }
]

export const AdminUsersPage = () => {
	const [search, setSearch] = useState('')
	const appliedSearch = useDebouncedValue(search.trim())
	const [status, setStatus] = useState<UserStatusFilter | ''>('')
	const [subscription, setSubscription] = useState<UserSubscriptionFilter | ''>(
		''
	)
	const [sort, setSort] = useState<UserSort>('created_desc')
	const [skip, setSkip] = useState(0)

	const params = useMemo(
		() => ({
			search: appliedSearch || undefined,
			status: status || undefined,
			subscription: subscription || undefined,
			sort,
			skip,
			limit: PAGE_SIZE
		}),
		[appliedSearch, status, subscription, sort, skip]
	)

	const { data, isLoading, isFetching, isError, refetch } = useAdminUsers(params)

	// Іздеу мәтіні өзгергенде бірінші бетке қайтамыз
	useEffect(() => {
		setSkip(0)
	}, [appliedSearch])

	const resetAndSet = (apply: () => void) => {
		apply()
		setSkip(0)
	}

	const handleClearFilters = () => {
		setSearch('')
		setStatus('')
		setSubscription('')
		setSort('created_desc')
		setSkip(0)
	}

	return (
		<div className={s.page}>
			<header className={s.header}>
				<div>
					<h1 className={s.title}>Пайдаланушылар</h1>
					<p className={s.subtitle}>
						{data
							? `${data.total.toLocaleString('kk-KZ')} аккаунт табылды`
							: 'Клиенттер базасы'}
					</p>
				</div>
			</header>

			<div className={s.filters}>
				<SearchInput
					className={s.search}
					placeholder="Аты, телефон немесе ЖСН"
					value={search}
					onChange={event => setSearch(event.target.value)}
				/>

				<select
					className={s.select}
					value={status}
					onChange={event =>
						resetAndSet(() =>
							setStatus(event.target.value as UserStatusFilter | '')
						)
					}
					aria-label="Статус бойынша сүзу"
				>
					{STATUS_OPTIONS.map(option => (
						<option
							key={option.value}
							value={option.value}
						>
							{option.label}
						</option>
					))}
				</select>

				<select
					className={s.select}
					value={subscription}
					onChange={event =>
						resetAndSet(() =>
							setSubscription(
								event.target.value as UserSubscriptionFilter | ''
							)
						)
					}
					aria-label="Жазылым бойынша сүзу"
				>
					{SUBSCRIPTION_OPTIONS.map(option => (
						<option
							key={option.value}
							value={option.value}
						>
							{option.label}
						</option>
					))}
				</select>

				<select
					className={s.select}
					value={sort}
					onChange={event =>
						resetAndSet(() => setSort(event.target.value as UserSort))
					}
					aria-label="Сұрыптау"
				>
					{SORT_OPTIONS.map(option => (
						<option
							key={option.value}
							value={option.value}
						>
							{option.label}
						</option>
					))}
				</select>
			</div>

			{isLoading ? (
				<Loader text="Пайдаланушылар жүктелуде..." />
			) : isError || !data ? (
				<ErrorState
					handleRetry={refetch}
					title="Тізімді жүктеу мүмкін болмады"
					description="Серверге сұрау сәтсіз аяқталды. Қайта байқап көріңіз."
				/>
			) : data.items.length === 0 ? (
				<EmptyState
					search={appliedSearch}
					handleClearSearch={handleClearFilters}
					title="Пайдаланушы табылмады"
				/>
			) : (
				<>
					<TableShell className={isFetching ? s.loadingTable : undefined}>
						<table>
							<thead>
								<tr>
									<th scope="col">Пайдаланушы</th>
									<th scope="col">ЖСН</th>
									<th scope="col">Телефон</th>
									<th scope="col">Статус</th>
									<th scope="col">Жазылым</th>
									<th scope="col">Тіркелген</th>
									<th scope="col">
										<span className="visually-hidden">Әрекет</span>
									</th>
								</tr>
							</thead>

							<tbody>
								{data.items.map(user => (
									<tr key={user.id}>
										<td>
											<Link
												to={`/crm/users/${user.id}`}
												className={s.userLink}
											>
												{user.name}
											</Link>
											{(user.is_admin || user.is_superuser) && (
												<Badge
													tone="info"
													className={s.rowBadge}
												>
													{user.is_superuser ? 'Суперәкімші' : 'Әкімші'}
												</Badge>
											)}
										</td>

										<td className={s.numeric}>{user.iin}</td>
										<td className={s.numeric}>{user.phone}</td>

										<td>
											<div className={s.badges}>
												<Badge tone={user.is_active ? 'success' : 'danger'}>
													{user.is_active ? 'Белсенді' : 'Бұғатталған'}
												</Badge>
												{!user.is_verified && (
													<Badge tone="warning">Расталмаған</Badge>
												)}
											</div>
										</td>

										<td>
											{user.subscriptions_active > 0 ? (
												<div className={s.badges}>
													<Badge tone="success">
														{user.subscriptions_active} белсенді
													</Badge>
													<span className={s.muted}>
														{formatDate(user.subscription_end_date)}-ге дейін
													</span>
												</div>
											) : user.subscriptions_total > 0 ? (
												<Badge tone="warning">Мерзімі өткен</Badge>
											) : (
												<Badge>Жоқ</Badge>
											)}
										</td>

										<td className={s.numeric}>{formatDate(user.created_at)}</td>

										<td>
											<Link
												to={`/crm/users/${user.id}`}
												className={s.openLink}
											>
												Ашу
											</Link>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</TableShell>

					<Pagination
						skip={data.skip}
						limit={data.limit}
						total={data.total}
						onChange={setSkip}
					/>
				</>
			)}
		</div>
	)
}

export default AdminUsersPage
