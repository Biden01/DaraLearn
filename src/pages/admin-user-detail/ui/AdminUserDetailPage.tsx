import type { AdminSubscriptionItem } from '@/entities/admin'
import {
	useAdminUser,
	useDeleteSubscription,
	useExtendSubscription,
	useUpdateAdminUser
} from '@/entities/admin'
import { useMe } from '@/entities/user'
import { SubscriptionFormModal } from '@/features/manage-subscription'
import { formatDate } from '@/shared/lib/formatDate'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ConfirmModal } from '@/shared/ui/confirm-modal'
import { ErrorState } from '@/shared/ui/error-state'
import { Loader } from '@/shared/ui/loader'
import { StatCard } from '@/shared/ui/stat-card'
import { TableShell } from '@/shared/ui/table'
import clsx from 'clsx'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useParams } from 'react-router-dom'
import s from './AdminUserDetailPage.module.scss'

export const AdminUserDetailPage = () => {
	const { userId } = useParams<{ userId: string }>()
	const id = userId ? Number(userId) : undefined

	const { data: user, isLoading, isError, refetch } = useAdminUser(id)
	const { data: me } = useMe()

	const updateUser = useUpdateAdminUser()
	const extendSubscription = useExtendSubscription()
	const deleteSubscription = useDeleteSubscription()

	const [isFormOpen, setIsFormOpen] = useState(false)
	const [editing, setEditing] = useState<AdminSubscriptionItem | null>(null)
	const [confirmBlock, setConfirmBlock] = useState(false)
	const [deleting, setDeleting] = useState<AdminSubscriptionItem | null>(null)

	if (isLoading) {
		return <Loader text="Профиль жүктелуде..." />
	}

	if (isError || !user) {
		return (
			<ErrorState
				handleRetry={refetch}
				title="Пайдаланушы табылмады"
				description="Жазба жойылған болуы мүмкін немесе сұрау сәтсіз аяқталды."
			/>
		)
	}

	const isSelf = me?.id === user.id
	const canManageAdmin = Boolean(me?.is_superuser) && !isSelf

	const patch = async (
		payload: Parameters<typeof updateUser.mutateAsync>[0]['payload'],
		successText: string
	) => {
		try {
			await updateUser.mutateAsync({ userId: user.id, payload })
			toast.success(successText)
		} catch (error: unknown) {
			const detail =
				(error as { response?: { data?: { detail?: string } } })?.response?.data
					?.detail ?? 'Өзгерту мүмкін болмады'
			toast.error(String(detail))
		}
	}

	const handleExtend = async (subscription: AdminSubscriptionItem) => {
		try {
			await extendSubscription.mutateAsync({
				subscriptionId: subscription.id,
				months: 3
			})
			toast.success('Жазылым 3 айға ұзартылды')
		} catch {
			toast.error('Ұзарту мүмкін болмады')
		}
	}

	const handleDelete = async () => {
		if (!deleting) return
		try {
			await deleteSubscription.mutateAsync(deleting.id)
			toast.success('Жазылым жойылды')
			setDeleting(null)
		} catch {
			toast.error('Жою мүмкін болмады')
		}
	}

	return (
		<div className={s.page}>
			<Link
				to="/crm/users"
				className={s.back}
			>
				<ArrowLeft
					size={16}
					aria-hidden="true"
				/>
				Пайдаланушылар тізіміне
			</Link>

			<header className={s.header}>
				<div className={s.headerMain}>
					<h1 className={s.title}>{user.name}</h1>

					<div className={s.badges}>
						<Badge tone={user.is_active ? 'success' : 'danger'}>
							{user.is_active ? 'Белсенді' : 'Бұғатталған'}
						</Badge>
						<Badge tone={user.is_verified ? 'success' : 'warning'}>
							{user.is_verified ? 'Телефон расталған' : 'Телефон расталмаған'}
						</Badge>
						{(user.is_admin || user.is_superuser) && (
							<Badge tone="info">
								{user.is_superuser ? 'Суперәкімші' : 'Әкімші'}
							</Badge>
						)}
					</div>

					<dl className={s.meta}>
						<div>
							<dt>ЖСН</dt>
							<dd className={s.numeric}>{user.iin}</dd>
						</div>
						<div>
							<dt>Телефон</dt>
							<dd className={s.numeric}>{user.phone}</dd>
						</div>
						<div>
							<dt>Тіркелген</dt>
							<dd className={s.numeric}>{formatDate(user.created_at)}</dd>
						</div>
						<div>
							<dt>Шарттар нұсқасы</dt>
							<dd>
								{user.terms_version
									? `${user.terms_version} · ${formatDate(user.terms_accepted_at)}`
									: '—'}
							</dd>
						</div>
					</dl>
				</div>

				<div className={s.actions}>
					<Button
						variant="outline"
						size="sm"
						onClick={() => setIsFormOpen(true)}
					>
						Жазылым беру
					</Button>

					{!user.is_verified && (
						<Button
							variant="outline"
							size="sm"
							loading={updateUser.isPending}
							onClick={() =>
								patch({ is_verified: true }, 'Телефон расталды деп белгіленді')
							}
						>
							Телефонды растау
						</Button>
					)}

					{user.is_active ? (
						<Button
							variant="outline"
							size="sm"
							disabled={isSelf}
							onClick={() => setConfirmBlock(true)}
						>
							Бұғаттау
						</Button>
					) : (
						<Button
							size="sm"
							loading={updateUser.isPending}
							onClick={() => patch({ is_active: true }, 'Бұғаттау алынды')}
						>
							Бұғаттауды алу
						</Button>
					)}

					{canManageAdmin && (
						<Button
							variant="outline"
							size="sm"
							loading={updateUser.isPending}
							onClick={() =>
								patch(
									{ is_admin: !user.is_admin },
									user.is_admin
										? 'Әкімші құқығы алынды'
										: 'Әкімші құқығы берілді'
								)
							}
						>
							{user.is_admin ? 'Әкімші құқығын алу' : 'Әкімші құқығын беру'}
						</Button>
					)}
				</div>
			</header>

			<section
				className={s.activity}
				aria-label="Белсенділік"
			>
				<StatCard
					label="Материал карточкалары"
					value={user.activity.cards}
				/>
				<StatCard
					label="ҚМЖ жоспарлары"
					value={user.activity.qmj}
				/>
				<StatCard
					label="Құрған тесттері"
					value={user.activity.tests}
				/>
				<StatCard
					label="ИИ материалдары"
					value={user.activity.materials}
				/>
				<StatCard
					label="ИИ чат сұхбаттары"
					value={user.activity.chats}
				/>
			</section>

			<section className={s.subscriptions}>
				<div className={s.sectionHead}>
					<h2 className={s.sectionTitle}>Жазылымдар</h2>
					<span className={s.sectionHint}>
						{user.subscriptions_active} белсенді / {user.subscriptions_total}{' '}
						барлығы
					</span>
				</div>

				{user.subscriptions.length === 0 ? (
					<p className={s.empty}>Бұл пайдаланушыда жазылым жоқ.</p>
				) : (
					<TableShell>
						<table>
							<thead>
								<tr>
									<th scope="col">Пән</th>
									<th scope="col">Мекеме түрі</th>
									<th scope="col">Аяқталады</th>
									<th scope="col">Статус</th>
									<th scope="col">
										<span className="visually-hidden">Әрекеттер</span>
									</th>
								</tr>
							</thead>
							<tbody>
								{user.subscriptions.map(subscription => (
									<tr key={subscription.id}>
										<td>{subscription.subject_name ?? `#${subscription.subject_id}`}</td>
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
													{subscription.days_left} күн қалды
												</Badge>
											) : (
												<Badge tone="danger">Мерзімі өткен</Badge>
											)}
										</td>
										<td>
											<div className={s.rowActions}>
												<button
													type="button"
													className={s.rowAction}
													onClick={() => handleExtend(subscription)}
												>
													+3 ай
												</button>
												<button
													type="button"
													className={s.rowAction}
													onClick={() => {
														setEditing(subscription)
														setIsFormOpen(true)
													}}
												>
													Өңдеу
												</button>
												<button
													type="button"
													className={clsx(
														s.rowAction,
														s.rowActionDanger
													)}
													onClick={() => setDeleting(subscription)}
												>
													Жою
												</button>
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</TableShell>
				)}
			</section>

			<SubscriptionFormModal
				open={isFormOpen}
				onClose={() => {
					setIsFormOpen(false)
					setEditing(null)
				}}
				userId={editing ? undefined : user.id}
				userName={user.name}
				subscription={editing}
			/>

			<ConfirmModal
				open={confirmBlock}
				onClose={() => setConfirmBlock(false)}
				onConfirm={async () => {
					await patch({ is_active: false }, 'Пайдаланушы бұғатталды')
					setConfirmBlock(false)
				}}
				title="Пайдаланушыны бұғаттау"
				message={`${user.name} платформаға кіре алмайды. Бұны кейін қайтаруға болады.`}
				confirmText="Бұғаттау"
				cancelText="Болдырмау"
				variant="danger"
				loading={updateUser.isPending}
			/>

			<ConfirmModal
				open={Boolean(deleting)}
				onClose={() => setDeleting(null)}
				onConfirm={handleDelete}
				title="Жазылымды жою"
				message={`${deleting?.subject_name ?? 'Жазылым'} бойынша қолжетімділік дереу тоқтайды.`}
				confirmText="Жою"
				cancelText="Болдырмау"
				variant="danger"
				loading={deleteSubscription.isPending}
			/>
		</div>
	)
}

export default AdminUserDetailPage
