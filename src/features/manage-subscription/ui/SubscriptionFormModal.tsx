import type { AdminSubscriptionItem } from '@/entities/admin'
import {
	useAdminUsers,
	useCreateSubscription,
	useUpdateSubscription
} from '@/entities/admin'
import {
	useInstitutionTypes,
	useSubjects
} from '@/entities/subject/model/useSubjects'
import { isoDateFromToday } from '@/shared/lib/formatDate'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Modal } from '@/shared/ui/modal'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import s from './SubscriptionFormModal.module.scss'

import { t } from '@/shared/i18n'
interface SubscriptionFormModalProps {
	open: boolean
	onClose: () => void
	/** Берілсе — пайдаланушы бекітілген (клиент карточкасынан ашылған) */
	userId?: number
	userName?: string
	/** Берілсе — өңдеу режимі */
	subscription?: AdminSubscriptionItem | null
}

const QUICK_PERIODS = [
	{ label: t('+1 ай'), days: 30 },
	{ label: t('+3 ай'), days: 90 },
	{ label: t('+6 ай'), days: 182 },
	{ label: t('+1 жыл'), days: 365 }
]

export const SubscriptionFormModal = ({
	open,
	onClose,
	userId,
	userName,
	subscription = null
}: SubscriptionFormModalProps) => {
	const isEdit = Boolean(subscription)

	const [selectedUserId, setSelectedUserId] = useState<number | null>(
		userId ?? null
	)
	const [selectedUserLabel, setSelectedUserLabel] = useState<string>(
		userName ?? ''
	)
	const [userSearch, setUserSearch] = useState('')
	const [subjectId, setSubjectId] = useState<number | ''>('')
	const [institutionTypeId, setInstitutionTypeId] = useState<number | ''>('')
	const [endDate, setEndDate] = useState(isoDateFromToday(365))

	const { data: subjects } = useSubjects({ limit: 100 })
	const { data: institutionTypes } = useInstitutionTypes({ limit: 100 })
	const isUserSearchReady = userSearch.trim().length >= 3
	const { data: userResults } = useAdminUsers(
		{ search: userSearch.trim(), limit: 5 },
		{ enabled: isUserSearchReady }
	)

	const createSubscription = useCreateSubscription()
	const updateSubscription = useUpdateSubscription()

	// Модаль ашылған сайын форманы бастапқы күйге келтіреміз
	useEffect(() => {
		if (!open) return

		if (subscription) {
			setSelectedUserId(subscription.user_id)
			setSelectedUserLabel(subscription.user_name ?? `#${subscription.user_id}`)
			setSubjectId(subscription.subject_id)
			setInstitutionTypeId(subscription.institution_type_id)
			setEndDate(subscription.end_date)
		} else {
			setSelectedUserId(userId ?? null)
			setSelectedUserLabel(userName ?? '')
			setSubjectId('')
			setInstitutionTypeId('')
			setEndDate(isoDateFromToday(365))
		}
		setUserSearch('')
	}, [open, subscription, userId, userName])

	const isPending = createSubscription.isPending || updateSubscription.isPending

	const canSubmit =
		Boolean(endDate) &&
		(isEdit || (selectedUserId && subjectId !== '' && institutionTypeId !== ''))

	const handleSubmit = async (event: React.FormEvent) => {
		event.preventDefault()
		if (!canSubmit || isPending) return

		try {
			if (isEdit && subscription) {
				await updateSubscription.mutateAsync({
					subscriptionId: subscription.id,
					payload: {
						end_date: endDate,
						subject_id: subjectId === '' ? undefined : Number(subjectId),
						institution_type_id:
							institutionTypeId === '' ? undefined : Number(institutionTypeId)
					}
				})
				toast.success(t('Жазылым жаңартылды'))
			} else {
				await createSubscription.mutateAsync({
					user_id: Number(selectedUserId),
					subject_id: Number(subjectId),
					institution_type_id: Number(institutionTypeId),
					end_date: endDate
				})
				toast.success(t('Жазылым берілді'))
			}
			onClose()
		} catch (error: unknown) {
			const detail =
				(error as { response?: { data?: { detail?: string } } })?.response?.data
					?.detail ?? t('Сақтау мүмкін болмады')
			toast.error(String(detail))
		}
	}

	return (
		<Modal
			open={open}
			onClose={onClose}
			title={isEdit ? t('Жазылымды өңдеу') : t('Жазылым беру')}
		>
			<form
				className={s.form}
				onSubmit={handleSubmit}
			>
				{selectedUserId ? (
					<div className={s.selectedUser}>
						<span className={s.fieldLabel}>{t('Пайдаланушы')}</span>
						<span className={s.selectedUserName}>
							{selectedUserLabel || `#${selectedUserId}`}
						</span>
						{!isEdit && !userId && (
							<button
								type="button"
								className={s.changeUser}
								onClick={() => {
									setSelectedUserId(null)
									setSelectedUserLabel('')
								}}
							>
								{t('Басқасын таңдау')}
							</button>
						)}
					</div>
				) : (
					<div className={s.field}>
						<Input
							label={t('Пайдаланушыны іздеу')}
							placeholder={t('Аты, телефон немесе ЖСН (3+ таңба)')}
							value={userSearch}
							onChange={event => setUserSearch(event.target.value)}
							hint={t('Тізімнен керек адамды басыңыз')}
						/>

						{isUserSearchReady && (
							<ul className={s.results}>
								{(userResults?.items ?? []).map(user => (
									<li key={user.id}>
										<button
											type="button"
											className={s.resultItem}
											onClick={() => {
												setSelectedUserId(user.id)
												setSelectedUserLabel(`${user.name} · ${user.phone}`)
											}}
										>
											<span>{user.name}</span>
											<span className={s.resultMeta}>
												{user.phone} · {user.iin}
											</span>
										</button>
									</li>
								))}
								{userResults?.items.length === 0 && (
									<li className={s.resultEmpty}>{t('Табылмады')}</li>
								)}
							</ul>
						)}
					</div>
				)}

				<div className={s.field}>
					<label
						className={s.fieldLabel}
						htmlFor="subscription-subject"
					>
						{t('Пән')}
					</label>
					<select
						id="subscription-subject"
						className={s.select}
						value={subjectId}
						onChange={event => setSubjectId(Number(event.target.value))}
						required
					>
						<option value="">{t('Таңдаңыз')}</option>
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

				<div className={s.field}>
					<label
						className={s.fieldLabel}
						htmlFor="subscription-institution"
					>
						{t('Мекеме түрі')}
					</label>
					<select
						id="subscription-institution"
						className={s.select}
						value={institutionTypeId}
						onChange={event =>
							setInstitutionTypeId(Number(event.target.value))
						}
						required
					>
						<option value="">{t('Таңдаңыз')}</option>
						{(institutionTypes ?? []).map(type => (
							<option
								key={type.id}
								value={type.id}
							>
								{type.name}
							</option>
						))}
					</select>
				</div>

				<div className={s.field}>
					<Input
						id="subscription-end-date"
						type="date"
						label={t('Жазылым аяқталатын күн')}
						value={endDate}
						onChange={event => setEndDate(event.target.value)}
						required
					/>

					<div className={s.quickPeriods}>
						{QUICK_PERIODS.map(period => (
							<button
								key={period.label}
								type="button"
								className={s.quickPeriod}
								onClick={() => setEndDate(isoDateFromToday(period.days))}
							>
								{period.label}
							</button>
						))}
					</div>
				</div>

				<div className={s.actions}>
					<Button
						type="button"
						variant="outline"
						onClick={onClose}
					>
						{t('Болдырмау')}
					</Button>
					<Button
						type="submit"
						loading={isPending}
						disabled={!canSubmit}
					>
						{isEdit ? t('Сақтау') : t('Жазылым беру')}
					</Button>
				</div>
			</form>
		</Modal>
	)
}
