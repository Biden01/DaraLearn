import type {
	AdminSubscriptionItem,
	SubscriptionStatusFilter
} from '@/entities/admin'
import {
	useAdminSubscriptions,
	useDeleteSubscription,
	useExtendSubscription
} from '@/entities/admin'
import { useSubjects } from '@/entities/subject/model/useSubjects'
import { SubscriptionFormModal } from '@/features/manage-subscription'
import { formatDate } from '@/shared/lib/formatDate'
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ConfirmModal } from '@/shared/ui/confirm-modal'
import { EmptyState } from '@/shared/ui/empty-state'
import { ErrorState } from '@/shared/ui/error-state'
import { Loader } from '@/shared/ui/loader'
import { Pagination } from '@/shared/ui/pagination'
import { SearchInput } from '@/shared/ui/search-input'
import { TableShell } from '@/shared/ui/table'
import clsx from 'clsx'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import s from './AdminSubscriptionsPage.module.scss'

import { t, tr } from '@/shared/i18n'
const PAGE_SIZE = 25

const STATUS_OPTIONS: { value: SubscriptionStatusFilter | ''; label: string }[] =
	[
		{ value: '', label: t('Барлық жазылым') },
		{ value: 'active', label: t('Белсенді') },
		{ value: 'expiring', label: t('30 күнде бітеді') },
		{ value: 'expired', label: t('Мерзімі өткен') }
	]

export const AdminSubscriptionsPage = () => {
	const [search, setSearch] = useState('')
	const appliedSearch = useDebouncedValue(search.trim())
	const [status, setStatus] = useState<SubscriptionStatusFilter | ''>('')
	const [subjectId, setSubjectId] = useState<number | ''>('')
	const [skip, setSkip] = useState(0)

	const [isFormOpen, setIsFormOpen] = useState(false)
	const [editing, setEditing] = useState<AdminSubscriptionItem | null>(null)
	const [deleting, setDeleting] = useState<AdminSubscriptionItem | null>(null)

	const params = useMemo(
		() => ({
			search: appliedSearch || undefined,
			status: status || undefined,
			subject_id: subjectId === '' ? undefined : Number(subjectId),
			skip,
			limit: PAGE_SIZE
		}),
		[appliedSearch, status, subjectId, skip]
	)

	const { data, isLoading, isFetching, isError, refetch } =
		useAdminSubscriptions(params)
	const { data: subjects } = useSubjects({ limit: 100 })

	// Іздеу мәтіні өзгергенде бірінші бетке қайтамыз
	useEffect(() => {
		setSkip(0)
	}, [appliedSearch])

	const extendSubscription = useExtendSubscription()
	const deleteSubscription = useDeleteSubscription()

	const handleExtend = async (subscription: AdminSubscriptionItem) => {
		try {
			await extendSubscription.mutateAsync({
				subscriptionId: subscription.id,
				months: 3
			})
			toast.success(t('Жазылым 3 айға ұзартылды'))
		} catch {
			toast.error(t('Ұзарту мүмкін болмады'))
		}
	}

	const handleDelete = async () => {
		if (!deleting) return
		try {
			await deleteSubscription.mutateAsync(deleting.id)
			toast.success(t('Жазылым жойылды'))
			setDeleting(null)
		} catch {
			toast.error(t('Жою мүмкін болмады'))
		}
	}

	const handleClearFilters = () => {
		setSearch('')
		setStatus('')
		setSubjectId('')
		setSkip(0)
	}

	return (
		<div className={s.page}>
			<header className={s.header}>
				<div>
					<h1 className={s.title}>{t('Жазылымдар')}</h1>
					<p className={s.subtitle}>
						{data
							? tr(`${data.total.toLocaleString('kk-KZ')} жазылым`, `подписок: ${data.total.toLocaleString('ru-RU')}`)
							: tr('Қолжетімділікті басқару', 'Управление доступом')}
					</p>
				</div>

				<Button
					size="sm"
					onClick={() => {
						setEditing(null)
						setIsFormOpen(true)
					}}
				>
					{t('Жазылым беру')}
				</Button>
			</header>

			<div className={s.filters}>
				<SearchInput
					className={s.search}
					placeholder={t('Пайдаланушы: аты, телефон, ЖСН')}
					value={search}
					onChange={event => setSearch(event.target.value)}
				/>

				<select
					className={s.select}
					value={status}
					onChange={event => {
						setStatus(event.target.value as SubscriptionStatusFilter | '')
						setSkip(0)
					}}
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
					value={subjectId}
					onChange={event => {
						setSubjectId(
							event.target.value === '' ? '' : Number(event.target.value)
						)
						setSkip(0)
					}}
					aria-label={t('Пән бойынша сүзу')}
				>
					<option value="">{t('Барлық пән')}</option>
					{(subjects ?? []).map(subject => (
						<option
							key={subject.id}
							value={subject.id}
						>
							{subject.name}
						</option>
					))}
				</select>
			</div>

			{isLoading ? (
				<Loader text={t('Жазылымдар жүктелуде...')} />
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
					title={t('Жазылым табылмады')}
				/>
			) : (
				<>
					<TableShell className={isFetching ? s.loadingTable : undefined}>
						<table>
							<thead>
								<tr>
									<th scope="col">{t('Пайдаланушы')}</th>
									<th scope="col">{t('Пән')}</th>
									<th scope="col">{t('Мекеме түрі')}</th>
									<th scope="col">{t('Аяқталады')}</th>
									<th scope="col">{t('Статус')}</th>
									<th scope="col">
										<span className="visually-hidden">{t('Әрекеттер')}</span>
									</th>
								</tr>
							</thead>
							<tbody>
								{data.items.map(subscription => (
									<tr key={subscription.id}>
										<td>
											<Link
												to={`/crm/users/${subscription.user_id}`}
												className={s.userLink}
											>
												{subscription.user_name ?? `#${subscription.user_id}`}
											</Link>
											<span className={s.userMeta}>
												{subscription.user_phone}
											</span>
										</td>

										<td>
											{subscription.subject_name ??
												`#${subscription.subject_id}`}
										</td>
										<td>{subscription.institution_type_name ?? '—'}</td>
										<td className={s.numeric}>
											{formatDate(subscription.end_date)}
										</td>

										<td>
											{subscription.is_active ? (
												<Badge
													tone={
														subscription.days_left <= 30 ? 'warning' : 'success'
													}
												>
													{tr(`${subscription.days_left} күн қалды`, `осталось ${subscription.days_left} дн.`)}
												</Badge>
											) : (
												<Badge tone="danger">{t('Мерзімі өткен')}</Badge>
											)}
										</td>

										<td>
											<div className={s.rowActions}>
												<button
													type="button"
													className={s.rowAction}
													onClick={() => handleExtend(subscription)}
												>
													{t('+3 ай')}
												</button>
												<button
													type="button"
													className={s.rowAction}
													onClick={() => {
														setEditing(subscription)
														setIsFormOpen(true)
													}}
												>
													{t('Өңдеу')}
												</button>
												<button
													type="button"
													className={clsx(s.rowAction, s.rowActionDanger)}
													onClick={() => setDeleting(subscription)}
												>
													{t('Жою')}
												</button>
											</div>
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

			<SubscriptionFormModal
				open={isFormOpen}
				onClose={() => {
					setIsFormOpen(false)
					setEditing(null)
				}}
				subscription={editing}
			/>

			<ConfirmModal
				open={Boolean(deleting)}
				onClose={() => setDeleting(null)}
				onConfirm={handleDelete}
				title={t('Жазылымды жою')}
				message={tr(`${deleting?.user_name ?? 'Пайдаланушы'} — ${deleting?.subject_name ?? 'пән'} бойынша қолжетімділік дереу тоқтайды.`, `${deleting?.user_name ?? 'Пользователь'}: доступ по «${deleting?.subject_name ?? 'предмету'}» прекратится сразу.`)}
				confirmText={t('Жою')}
				cancelText={t('Болдырмау')}
				variant="danger"
				loading={deleteSubscription.isPending}
			/>
		</div>
	)
}

export default AdminSubscriptionsPage
