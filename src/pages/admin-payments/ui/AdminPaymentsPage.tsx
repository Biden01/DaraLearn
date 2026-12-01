import { STATUS_LABEL, billingApi, formatKzt } from '@/entities/billing'
import { Button } from '@/shared/ui/button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import toast from 'react-hot-toast'
import s from './AdminPaymentsPage.module.scss'

const FILTERS: [string, string][] = [
	['awaiting_confirmation', 'Растауды күтуде'],
	['pending', 'Төлем күтуде'],
	['paid', 'Төленген'],
	['rejected', 'Қабылданбаған']
]

export default function AdminPaymentsPage() {
	const qc = useQueryClient()
	const [status, setStatus] = useState('awaiting_confirmation')
	const { data } = useQuery({
		queryKey: ['billing', 'admin', status],
		queryFn: () => billingApi.adminList(status)
	})
	const done = () => qc.invalidateQueries({ queryKey: ['billing'] })
	const onError = (e: any) => toast.error(e?.response?.data?.detail ?? 'Қате')
	const confirm = useMutation({
		mutationFn: billingApi.adminConfirm,
		onSuccess: () => { toast.success('Жазылым қосылды'); done() },
		onError
	})
	const reject = useMutation({
		mutationFn: (id: number) => billingApi.adminReject(id),
		onSuccess: done,
		onError
	})

	return (
		<div className={s.page}>
			<h1>Төлемдер</h1>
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
							<th>Код</th><th>Пайдаланушы</th><th>Сома</th><th>Мерзім</th>
							<th>Күні</th><th>Күйі</th><th />
						</tr>
					</thead>
					<tbody>
						{data?.items.map(p => (
							<tr key={p.id}>
								<td><b>{p.reference}</b></td>
								<td>{p.user_name}<br /><small>{p.user_phone}</small></td>
								<td>{formatKzt(p.amount)}</td>
								<td>{p.months} ай</td>
								<td>{new Date(p.created_at).toLocaleString('ru-RU')}</td>
								<td>{STATUS_LABEL[p.status]}</td>
								<td className={s.actions}>
									{(p.status === 'awaiting_confirmation' || p.status === 'pending') && (
										<>
											<Button size="sm" loading={confirm.isPending} onClick={() => confirm.mutate(p.id)}>Растау</Button>
											<Button size="sm" variant="outline" onClick={() => reject.mutate(p.id)}>Қабылдамау</Button>
										</>
									)}
								</td>
							</tr>
						))}
						{data && data.items.length === 0 && (
							<tr><td colSpan={7} className={s.empty}>Төлемдер жоқ</td></tr>
						)}
					</tbody>
				</table>
			</div>
		</div>
	)
}
