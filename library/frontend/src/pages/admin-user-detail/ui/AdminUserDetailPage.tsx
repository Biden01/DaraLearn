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

import { t, tr } from '@/shared/i18n'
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
		return <Loader text={t('Профиль жүктелуде...')} />
	}

	if (isError || !user) {
		return (
			<ErrorState
				handleRetry={refetch}
				title={t('Пайдаланушы табылмады')}
				description={t('Жазба жойылған болуы мүмкін немесе сұрау сәтсіз аяқталды.')}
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
					?.detail ?? t('Өзгерту мүмкін болмады')
			toast.error(String(detail))
		}
	}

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
				{t('Пайдаланушылар тізіміне')}
			</Link>

			<header className={s.header}>
				<div className={s.headerMain}>
					<h1 className={s.title}>{user.name}</h1>

					<div className={s.badges}>
						<Badge tone={user.is_active ? 'success' : 'danger'}>
							{user.is_active ? t('Белсенді') : t('Бұғатталған')}
						</Badge>
						<Badge tone={user.is_verified ? 'success' : 'warning'}>
							{user.is_verified ? t('Телефон расталған') : t('Телефон расталмаған')}
						</Badge>
						{(user.is_admin || user.is_superuser) && (
							<Badge tone="info">
								{user.is_superuser ? t('Суперәкімші') : t('Әкімші')}
							</Badge>
						)}
					</div>

					<dl className={s.meta}>
						<div>
							<dt>{t('ЖСН')}</dt>
							<dd className={s.numeric}>{user.iin}</dd>
						</div>
						<div>
							<dt>{t('Телефон')}</dt>
							<dd className={s.numeric}>{user.phone}</dd>
						</div>
						<div>
							<dt>{t('Тіркелген')}</dt>
							<dd className={s.numeric}>{formatDate(user.created_at)}</dd>
						</div>
						<div>
							<dt>{t('Шарттар нұсқасы')}</dt>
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
						{t('Жазылым беру')}
					</Button>

					{!user.is_verified && (
						<Button
							variant="outline"
							size="sm"
							loading={updateUser.isPending}
							onClick={() =>
								patch({ is_verified: true }, tr('Телефон расталды деп белгіленді', 'Телефон отмечен как подтверждённый'))
							}
						>
							{t('Телефонды растау')}
						</Button>
					)}

					{user.is_active ? (
						<Button
							variant="outline"
							size="sm"
							disabled={isSelf}
							onClick={() => setConfirmBlock(true)}
						>
							{t('Бұғаттау')}
						</Button>
					) : (
						<Button
							size="sm"
							loading={updateUser.isPending}
							onClick={() => patch({ is_active: true }, tr('Бұғаттау алынды', 'Пользователь разблокирован'))}
						>
							{t('Бұғаттауды алу')}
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
										? t('Әкімші құқығы алынды')
										: t('Әкімші құқығы берілді')
								)
							}
						>
							{user.is_admin ? t('Әкімші құқығын алу') : t('Әкімші құқығын беру')}
						</Button>
					)}
				</div>
			</header>

			<section
				className={s.activity}
				aria-label={t('Белсенділік')}
			>
				<StatCard
					label={t('Материал карточкалары')}
					value={user.activity.cards}
				/>
				<StatCard
					label={t('ҚМЖ жоспарлары')}
					value={user.activity.qmj}
				/>
				<StatCard
					label={t('Құрған тесттері')}
					value={user.activity.tests}
				/>
				<StatCard
					label={t('ИИ материалдары')}
					value={user.activity.materials}
				/>
				<StatCard
					label={t('ИИ чат сұхбаттары')}
					value={user.activity.chats}
				/>
			</section>

			<section className={s.subscriptions}>
				<div className={s.sectionHead}>
					<h2 className={s.sectionTitle}>{t('Жазылымдар')}</h2>
					<span className={s.sectionHint}>
						{tr(`${user.subscriptions_active} белсенді / ${user.subscriptions_total} барлығы`, `${user.subscriptions_active} активных / ${user.subscriptions_total} всего`)}
						
					</span>
				</div>

				{user.subscriptions.length === 0 ? (
					<p className={s.empty}>{t('Бұл пайдаланушыда жазылым жоқ.')}</p>
				) : (
					<TableShell>
						<table>
							<thead>
								<tr>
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
													{subscription.days_left} {t('күн қалды')}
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
													className={clsx(
														s.rowAction,
														s.rowActionDanger
													)}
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
					await patch({ is_active: false }, tr('Пайдаланушы бұғатталды', 'Пользователь заблокирован'))
					setConfirmBlock(false)
				}}
				title={t('Пайдаланушыны бұғаттау')}
				message={tr(`${user.name} платформаға кіре алмайды. Бұны кейін қайтаруға болады.`, `${user.name} не сможет войти на платформу. Это можно отменить позже.`)}
				confirmText={t('Бұғаттау')}
				cancelText={t('Болдырмау')}
				variant="danger"
				loading={updateUser.isPending}
			/>

			<ConfirmModal
				open={Boolean(deleting)}
				onClose={() => setDeleting(null)}
				onConfirm={handleDelete}
				title={t('Жазылымды жою')}
				message={tr(`${deleting?.subject_name ?? 'Жазылым'} бойынша қолжетімділік дереу тоқтайды.`, `Доступ по «${deleting?.subject_name ?? 'подписке'}» прекратится сразу.`)}
				confirmText={t('Жою')}
				cancelText={t('Болдырмау')}
				variant="danger"
				loading={deleteSubscription.isPending}
			/>
		</div>
	)
}

export default AdminUserDetailPage
