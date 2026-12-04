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

import { t, tr } from '@/shared/i18n'
const PAGE_SIZE = 25

const STATUS_OPTIONS: { value: UserStatusFilter | ''; label: string }[] = [
	{ value: '', label: t('Барлық статус') },
	{ value: 'active', label: t('Белсенді') },
	{ value: 'blocked', label: t('Бұғатталған') },
	{ value: 'verified', label: t('Телефоны расталған') },
	{ value: 'unverified', label: t('Расталмаған') },
	{ value: 'admin', label: t('Әкімшілер') }
]

const SUBSCRIPTION_OPTIONS: {
	value: UserSubscriptionFilter | ''
	label: string
}[] = [
	{ value: '', label: t('Жазылымы — бәрі') },
	{ value: 'active', label: t('Белсенді жазылым') },
	{ value: 'expired', label: t('Мерзімі өткен') },
	{ value: 'none', label: t('Жазылымы жоқ') }
]

const SORT_OPTIONS: { value: UserSort; label: string }[] = [
	{ value: 'created_desc', label: t('Жаңа тіркелгендер') },
	{ value: 'created_asc', label: t('Ескі тіркелгендер') },
	{ value: 'name_asc', label: t('Аты (А→Я)') },
	{ value: 'name_desc', label: t('Аты (Я→А)') }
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
					<h1 className={s.title}>{t('Пайдаланушылар')}</h1>
					<p className={s.subtitle}>
						{data
							? tr(`${data.total.toLocaleString('kk-KZ')} аккаунт табылды`, `найдено аккаунтов: ${data.total.toLocaleString('ru-RU')}`)
							: tr('Клиенттер базасы', 'База клиентов')}
					</p>
				</div>
			</header>

			<div className={s.filters}>
				<SearchInput
					className={s.search}
					placeholder={t('Аты, телефон немесе ЖСН')}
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
					aria-label={t('Статус бойынша сүзу')}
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
					aria-label={t('Жазылым бойынша сүзу')}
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
					aria-label={t('Сұрыптау')}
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
				<Loader text={t('Пайдаланушылар жүктелуде...')} />
			) : isError || !data ? (
				<ErrorState
					handleRetry={refetch}
					title={t('Тізімді жүктеу мүмкін болмады')}
					description={t('Серверге сұрау сәтсіз аяқталды. Қайта байқап көріңіз.')}
				/>
			) : data.items.length === 0 ? (
				<EmptyState
					search={appliedSearch}
					handleClearSearch={handleClearFilters}
					title={t('Пайдаланушы табылмады')}
				/>
			) : (
				<>
					<TableShell className={isFetching ? s.loadingTable : undefined}>
						<table>
							<thead>
								<tr>
									<th scope="col">{t('Пайдаланушы')}</th>
									<th scope="col">{t('ЖСН')}</th>
									<th scope="col">{t('Телефон')}</th>
									<th scope="col">{t('Статус')}</th>
									<th scope="col">{t('Жазылым')}</th>
									<th scope="col">{t('Тіркелген')}</th>
									<th scope="col">
										<span className="visually-hidden">{t('Әрекет')}</span>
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
													{user.is_superuser ? t('Суперәкімші') : t('Әкімші')}
												</Badge>
											)}
										</td>

										<td className={s.numeric}>{user.iin}</td>
										<td className={s.numeric}>{user.phone}</td>

										<td>
											<div className={s.badges}>
												<Badge tone={user.is_active ? 'success' : 'danger'}>
													{user.is_active ? tr('Белсенді', 'Активен') : tr('Бұғатталған', 'Заблокирован')}
												</Badge>
												{!user.is_verified && (
													<Badge tone="warning">{t('Расталмаған')}</Badge>
												)}
											</div>
										</td>

										<td>
											{user.subscriptions_active > 0 ? (
												<div className={s.badges}>
													<Badge tone="success">
														{tr(`${user.subscriptions_active} белсенді`, `активных: ${user.subscriptions_active}`)}
													</Badge>
													<span className={s.muted}>
														{tr(`${formatDate(user.subscription_end_date)}-ге дейін`, `до ${formatDate(user.subscription_end_date)}`)}
													</span>
												</div>
											) : user.subscriptions_total > 0 ? (
												<Badge tone="warning">{t('Мерзімі өткен')}</Badge>
											) : (
												<Badge>{t('Жоқ')}</Badge>
											)}
										</td>

										<td className={s.numeric}>{formatDate(user.created_at)}</td>

										<td>
											<Link
												to={`/crm/users/${user.id}`}
												className={s.openLink}
											>
												{t('Ашу')}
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
