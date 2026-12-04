import { STATUS_LABEL, billingApi, formatKzt } from '@/entities/billing'
import { Button } from '@/shared/ui/button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import toast from 'react-hot-toast'
import s from './AdminPaymentsPage.module.scss'

import { t, tr } from '@/shared/i18n'
const FILTERS: [string, string][] = [
	['awaiting_confirmation', tr('Растауды күтуде', 'Ждёт подтверждения')],
	['pending', tr('Төлем күтуде', 'Ожидает оплаты')],
	['paid', tr('Төленген', 'Оплачен')],
	['rejected', tr('Қабылданбаған', 'Отклонён')]
]

export default function AdminPaymentsPage() {
	const qc = useQueryClient()
	const [status, setStatus] = useState('awaiting_confirmation')
	const { data } = useQuery({
		queryKey: ['billing', 'admin', status],
		queryFn: () => billingApi.adminList(status)
	})
	const done = () => qc.invalidateQueries({ queryKey: ['billing'] })
	const onError = (e: any) => toast.error(e?.response?.data?.detail ?? t('Қате'))
	const confirm = useMutation({
		mutationFn: billingApi.adminConfirm,
		onSuccess: () => { toast.success(t('Жазылым қосылды')); done() },
		onError
	})
	const reject = useMutation({
		mutationFn: (id: number) => billingApi.adminReject(id),
		onSuccess: done,
		onError
	})

	return (
		<div className={s.page}>
			<h1>{t('Төлемдер')}</h1>
			<div className={s.filters}>
				{FILTERS.map(([key, label]) => (
					<button
						key={key}
						type="button"
						className={key === status ? s.active : ''}
						onClick={() => setStatus(key)}
					>
						{label}
					</button>
				))}
			</div>

			<div className={s.tableWrap}>
				<table>
					<thead>
						<tr>
							<th>{t('Код')}</th><th>{t('Пайдаланушы')}</th><th>{t('Сома')}</th><th>{t('Мерзім')}</th>
							<th>{t('Күні')}</th><th>{t('Күйі')}</th><th />
						</tr>
					</thead>
					<tbody>
						{data?.items.map(p => (
							<tr key={p.id}>
								<td><b>{p.reference}</b></td>
								<td>{p.user_name}<br /><small>{p.user_phone}</small></td>
								<td>{formatKzt(p.amount)}</td>
								<td>{p.months} {t('ай')}</td>
								<td>{new Date(p.created_at).toLocaleString('ru-RU')}</td>
								<td>{STATUS_LABEL[p.status]}</td>
								<td className={s.actions}>
									{(p.status === 'awaiting_confirmation' || p.status === 'pending') && (
										<>
											<Button size="sm" loading={confirm.isPending} onClick={() => confirm.mutate(p.id)}>{t('Растау')}</Button>
											<Button size="sm" variant="outline" onClick={() => reject.mutate(p.id)}>{t('Қабылдамау')}</Button>
										</>
									)}
								</td>
							</tr>
						))}
						{data && data.items.length === 0 && (
							<tr><td colSpan={7} className={s.empty}>{t('Төлемдер жоқ')}</td></tr>
						)}
					</tbody>
				</table>
			</div>
		</div>
	)
}
