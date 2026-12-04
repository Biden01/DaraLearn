import type { AdminPasswordResetItem, PasswordResetStatus } from '@/entities/admin'
import {
	adminApi,
	useAdminPasswordResets,
	useApprovePasswordReset,
	useRejectPasswordReset
} from '@/entities/admin'
import { formatDate } from '@/shared/lib/formatDate'
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue'
import { Badge, type BadgeTone } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { ErrorState } from '@/shared/ui/error-state'
import { Input } from '@/shared/ui/input'
import { Loader } from '@/shared/ui/loader'
import { Modal } from '@/shared/ui/modal'
import { Pagination } from '@/shared/ui/pagination'
import { SearchInput } from '@/shared/ui/search-input'
import { TableShell } from '@/shared/ui/table'
import clsx from 'clsx'
import { FileText } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import s from './AdminPasswordResetsPage.module.scss'

import { t, tr } from '@/shared/i18n'
const PAGE_SIZE = 25

const STATUS_OPTIONS: { value: PasswordResetStatus | ''; label: string }[] = [
	{ value: 'pending', label: t('Қаралуын күтуде') },
	{ value: '', label: t('Барлық өтінім') },
	{ value: 'approved', label: t('Мақұлданған') },
	{ value: 'rejected', label: t('Қабылданбаған') },
	{ value: 'completed', label: t('Құпиясөз ауысқан') }
]

const STATUS_LABELS: Record<PasswordResetStatus, { text: string; tone: BadgeTone }> =
	{
		pending: { text: t('Күтуде'), tone: 'warning' },
		approved: { text: t('Мақұлданған'), tone: 'success' },
		rejected: { text: t('Қабылданбаған'), tone: 'danger' },
		completed: { text: t('Құпиясөз ауысқан'), tone: 'neutral' }
	}

const formatDateTime = (iso: string | null): string => {
	if (!iso) return '—'
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return '—'
	return `${formatDate(iso)}, ${date.toLocaleTimeString('ru-RU', {
		hour: '2-digit',
		minute: '2-digit'
	})}`
}

export const AdminPasswordResetsPage = () => {
	const [search, setSearch] = useState('')
	const appliedSearch = useDebouncedValue(search.trim())
	const [status, setStatus] = useState<PasswordResetStatus | ''>('pending')
	const [skip, setSkip] = useState(0)

	const [rejecting, setRejecting] = useState<AdminPasswordResetItem | null>(null)
	const [reason, setReason] = useState('')
	const [openingId, setOpeningId] = useState<number | null>(null)

	const params = useMemo(
		() => ({
			status: status || undefined,
			search: appliedSearch || undefined,
			skip,
			limit: PAGE_SIZE
		}),
		[status, appliedSearch, skip]
	)

	const { data, isLoading, isFetching, isError, refetch } =
		useAdminPasswordResets(params)
	const approve = useApprovePasswordReset()
	const reject = useRejectPasswordReset()

	useEffect(() => {
		setSkip(0)
	}, [appliedSearch])

	const handleOpenDocument = async (item: AdminPasswordResetItem) => {
		setOpeningId(item.id)
		try {
			await adminApi.openPasswordResetDocument(item.id)
		} catch {
			toast.error(t('Құжатты ашу мүмкін болмады'))
		} finally {
			setOpeningId(null)
		}
	}

	const handleApprove = async (item: AdminPasswordResetItem) => {
		try {
			await approve.mutateAsync(item.id)
			toast.success(t('Өтінім мақұлданды — пайдаланушы құпиясөзін ауыстыра алады'))
		} catch (error: unknown) {
			const detail =
				(error as { response?: { data?: { detail?: string } } })?.response?.data
					?.detail ?? t('Мақұлдау мүмкін болмады')
			toast.error(String(detail))
		}
	}

	const handleReject = async () => {
		if (!rejecting) return
		try {
			await reject.mutateAsync({
				requestId: rejecting.id,
				reason: reason.trim() || undefined
			})
			toast.success(t('Өтінім қабылданбады'))
			setRejecting(null)
			setReason('')
		} catch (error: unknown) {
			const detail =
				(error as { response?: { data?: { detail?: string } } })?.response?.data
					?.detail ?? t('Әрекет орындалмады')
			toast.error(String(detail))
		}
	}

	const handleClearFilters = () => {
		setSearch('')
		setStatus('')
		setSkip(0)
	}

	return (
		<div className={s.page}>
			<header className={s.header}>
				<div>
					<h1 className={s.title}>{t('Құпиясөзді қалпына келтіру өтінімдері')}</h1>
					<p className={s.subtitle}>
						{tr('Пайдаланушы ЖСН мен жеке басын куәландыратын құжат жібереді. Құжатты тексеріп, құпиясөзді ауыстыруға рұқсат беріңіз.', 'Пользователь присылает ИИН и документ, удостоверяющий личность. Проверьте документ и разрешите смену пароля.')}
						
					</p>
				</div>
			</header>

			<div className={s.notice}>
				<strong>{tr('Назар салыңыз:', 'Внимание:')}</strong>{' '}
				{tr(
					'мақұлдағаннан кейін өтінім иесі аккаунтқа жаңа құпиясөз қоя алады. Құжаттағы ЖСН мен аты-жөні өтініммен сәйкес келетінін тексеріңіз.',
					'после одобрения автор заявки сможет задать новый пароль. Проверьте, что ИИН и ФИО в документе совпадают с заявкой.'
				)}
			</div>

			<div className={s.filters}>
				<SearchInput
					className={s.search}
					placeholder={t('ЖСН, аты немесе телефон')}
					value={search}
					onChange={event => setSearch(event.target.value)}
				/>

				<select
					className={s.select}
					value={status}
					onChange={event => {
						setStatus(event.target.value as PasswordResetStatus | '')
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
			</div>

			{isLoading ? (
				<Loader text={t('Өтінімдер жүктелуде...')} />
			) : isError || !data ? (
				<ErrorState
					handleRetry={refetch}
					title={t('Өтінімдерді жүктеу мүмкін болмады')}
					description={t('Серверге сұрау сәтсіз аяқталды. Қайта байқап көріңіз.')}
				/>
			) : data.items.length === 0 ? (
				<EmptyState
					search={appliedSearch}
					handleClearSearch={handleClearFilters}
					title={
						status === 'pending'
							? t('Қаралуын күтіп тұрған өтінім жоқ')
							: t('Өтінім табылмады')
					}
					description={
						status === 'pending'
							? t('Жаңа өтінім келгенде осы бетте бірден көрінеді.')
							: undefined
					}
				/>
			) : (
				<>
					<TableShell className={isFetching ? s.loadingTable : undefined}>
						<table>
							<thead>
								<tr>
									<th scope="col">{t('Пайдаланушы')}</th>
									<th scope="col">{t('ЖСН')}</th>
									<th scope="col">{t('Келген уақыты')}</th>
									<th scope="col">{t('Статус')}</th>
									<th scope="col">{t('Құжат')}</th>
									<th scope="col">
										<span className="visually-hidden">{t('Шешім')}</span>
									</th>
								</tr>
							</thead>
							<tbody>
								{data.items.map(item => (
									<tr key={item.id}>
										<td>
											<Link
												to={`/crm/users/${item.user_id}`}
												className={s.userLink}
											>
												{item.user_name ?? `#${item.user_id}`}
											</Link>
											<span className={s.userMeta}>{item.user_phone}</span>
										</td>

										<td className={s.numeric}>{item.iin}</td>

										<td className={s.numeric}>
											{formatDateTime(item.created_at)}
											{item.is_overdue && (
												<span className={s.overdue}>{t('мерзімі өтті')}</span>
											)}
										</td>

										<td>
											<Badge tone={STATUS_LABELS[item.status].tone}>
												{STATUS_LABELS[item.status].text}
											</Badge>
											{item.decided_at && item.status !== 'pending' && (
												<span className={s.userMeta}>
													{formatDateTime(item.decided_at)}
												</span>
											)}
										</td>

										<td>
											{item.has_document ? (
												<button
													type="button"
													className={s.documentButton}
													onClick={() => handleOpenDocument(item)}
													disabled={openingId === item.id}
												>
													<FileText size={14} />
													{openingId === item.id ? t('Ашылуда...') : t('PDF ашу')}
												</button>
											) : (
												<span className={s.userMeta}>{t('файл жоқ')}</span>
											)}
										</td>

										<td>
											{item.status === 'pending' ? (
												<div className={s.rowActions}>
													<Button
														size="sm"
														onClick={() => handleApprove(item)}
														loading={
															approve.isPending &&
															approve.variables === item.id
														}
													>
														{t('Мақұлдау')}
													</Button>
													<button
														type="button"
														className={clsx(s.rowAction, s.rowActionDanger)}
														onClick={() => {
															setRejecting(item)
															setReason('')
														}}
													>
														{t('Қабылдамау')}
													</button>
												</div>
											) : (
												<span className={s.userMeta}>{t('шешім қабылданды')}</span>
											)}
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

			<Modal
				open={Boolean(rejecting)}
				onClose={() => setRejecting(null)}
				title={t('Өтінімді қабылдамау')}
			>
				<div className={s.rejectForm}>
					<p className={s.rejectText}>
						{tr(
							`${rejecting?.user_name ?? 'Пайдаланушы'} (${rejecting?.iin}) өтінімі жабылады. Ол қаласа жаңа өтінім жібере алады.`,
							`Заявка ${rejecting?.user_name ?? 'пользователя'} (${rejecting?.iin}) будет закрыта. При желании он сможет отправить новую.`
						)}
					</p>

					<Input
						label={t('Себебі (міндетті емес)')}
						placeholder={t('Мысалы: құжат оқылмайды, ЖСН сәйкес емес')}
						value={reason}
						onChange={event => setReason(event.target.value)}
						hint={t('Себеп серверлік журналға жазылады')}
					/>

					<div className={s.rejectActions}>
						<Button
							type="button"
							variant="outline"
							onClick={() => setRejecting(null)}
						>
							{t('Болдырмау')}
						</Button>
						<Button
							type="button"
							onClick={handleReject}
							loading={reject.isPending}
						>
							{t('Қабылдамау')}
						</Button>
					</div>
				</div>
			</Modal>
		</div>
	)
}

export default AdminPasswordResetsPage
