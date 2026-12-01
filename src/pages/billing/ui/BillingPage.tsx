import { STATUS_LABEL, billingApi, formatKzt } from '@/entities/billing'
import { Button } from '@/shared/ui/button'
import { Container } from '@/shared/ui/container'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { CheckCircle2, Copy } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import s from './BillingPage.module.scss'

import { t, tr } from '@/shared/i18n'
const fmtDate = (d: string) => new Date(d).toLocaleDateString('ru-RU')

export const BillingPage = () => {
	const qc = useQueryClient()
	const [months, setMonths] = useState(1)
	const [params] = useSearchParams()
	const needsSub = params.get('reason') === 'subscription'

	const { data: cfg } = useQuery({ queryKey: ['billing', 'config'], queryFn: billingApi.config })
	const { data: sub } = useQuery({ queryKey: ['billing', 'me'], queryFn: billingApi.me })
	const { data: payments = [] } = useQuery({
		queryKey: ['billing', 'payments'],
		queryFn: billingApi.payments
	})

	const refresh = () => qc.invalidateQueries({ queryKey: ['billing'] })
	const onError = (e: any) =>
		toast.error(e?.response?.data?.detail ?? t('Қате орын алды'))

	const create = useMutation({ mutationFn: billingApi.create, onSuccess: refresh, onError })
	const claim = useMutation({
		mutationFn: (id: number) => billingApi.claim(id),
		onSuccess: () => {
			toast.success(t('Рахмет! Төлемді тексеріп, жазылымды қосамыз'))
			refresh()
		},
		onError
	})
	const cancel = useMutation({ mutationFn: billingApi.cancel, onSuccess: refresh, onError })

	const open = payments.find(
		p => p.status === 'pending' || p.status === 'awaiting_confirmation'
	)
	const amount = cfg?.options.find(o => o.months === months)?.amount ?? 0
	const hasPayLink = Boolean(cfg?.kaspi_pay_link || cfg?.kaspi_phone)

	const copy = (text: string) => {
		navigator.clipboard?.writeText(text)
		toast.success(t('Көшірілді'))
	}

	return (
		<Container>
			<div className={s.page}>
				<h1 className={s.title}>{t('Жазылым')}</h1>
				<p className={s.subtitle}>
					{t('Барлық материалдар мен ИИ құралдарына толық қолжетімділік')}
				</p>

				{needsSub && !sub?.is_active && (
					<div className={s.waiting}>
						{t('Материалдарды ашу үшін жазылым қажет. Төменнен мерзімді таңдаңыз.')}
					</div>
				)}

				<div className={clsx(s.status, sub?.is_active && s.statusActive)}>
					{sub?.is_active ? (
						<>
							<CheckCircle2 size={22} />
							<div>
								<b>{t('Жазылым белсенді')}</b>
								<span>
									{tr(`${fmtDate(sub.end_date!)} дейін · ${sub.days_left} күн қалды`, `до ${fmtDate(sub.end_date!)} · осталось ${sub.days_left} дн.`)}
								</span>
							</div>
						</>
					) : (
						<div>
							<b>{t('Белсенді жазылым жоқ')}</b>
							<span>{t('Төменнен мерзімді таңдап, Kaspi арқылы төлеңіз')}</span>
						</div>
					)}
				</div>

				{!open && cfg && (
					<section className={s.card}>
						<h2>{t('Мерзімді таңдаңыз')}</h2>
						<p className={s.price}>
							<b>{formatKzt(cfg.price_per_month)}</b> {t('/ ай')}
						</p>
						<div className={s.options}>
							{cfg.options.map(o => (
								<button
									key={o.months}
									type="button"
									className={clsx(s.option, o.months === months && s.optionActive)}
									onClick={() => setMonths(o.months)}
								>
									<span>{o.months} {t('ай')}</span>
									<b>{formatKzt(o.amount)}</b>
								</button>
							))}
						</div>
						<Button
							size="lg"
							fullWidth
							loading={create.isPending}
							onClick={() => create.mutate(months)}
						>
							{t('Төлемге өту ·')} {formatKzt(amount)}
						</Button>
					</section>
				)}

				{open && cfg && (
					<section className={s.card}>
						<h2>{t('Kaspi арқылы төлеңіз')}</h2>
						<p className={s.muted}>
							{t('Сома:')} <b>{formatKzt(open.amount)}</b> · {open.months} {t('ай')}
						</p>

						<ol className={s.steps}>
							<li>
								{cfg.kaspi_pay_link ? (
									<>
										{t('Төлем сілтемесін ашыңыз:')}{' '}
										<a href={cfg.kaspi_pay_link} target="_blank" rel="noreferrer">
											Kaspi Pay
										</a>
									</>
								) : cfg.kaspi_phone ? (
									<>
										{t('Kaspi-мен')} <b>{cfg.kaspi_phone}</b> {t('нөміріне аударыңыз')}
										{cfg.kaspi_recipient && ` (${cfg.kaspi_recipient})`}
									</>
								) : (
									tr('Төлем деректері жақын арада қосылады. Қолдауға жазыңыз.', 'Платёжные данные скоро появятся. Напишите в поддержку.')
								)}
							</li>
							<li>
								{t('Түсініктеме жолына осы кодты жазыңыз:')}{' '}
								<button
									type="button"
									className={s.code}
									onClick={() => copy(open.reference)}
								>
									{open.reference} <Copy size={14} />
								</button>
							</li>
							<li>{t('Төлегеннен кейін төмендегі түймені басыңыз.')}</li>
						</ol>

						{open.status === 'awaiting_confirmation' ? (
							<div className={s.waiting}>
								{t('Төлем тексерілуде. Әдетте бұл бірнеше сағатқа дейін созылады.')}
							</div>
						) : (
							<div className={s.actions}>
								<Button
									size="lg"
									disabled={!hasPayLink}
									loading={claim.isPending}
									onClick={() => claim.mutate(open.id)}
								>
									{t('Мен төледім')}
								</Button>
								<Button
									variant="outline"
									size="lg"
									loading={cancel.isPending}
									onClick={() => cancel.mutate(open.id)}
								>
									{t('Бас тарту')}
								</Button>
							</div>
						)}
					</section>
				)}

				{payments.length > 0 && (
					<section className={s.card}>
						<h2>{t('Төлемдер тарихы')}</h2>
						<ul className={s.history}>
							{payments.map(p => (
								<li key={p.id}>
									<div>
										<b>{p.months} {t('ай ·')} {formatKzt(p.amount)}</b>
										<span>{fmtDate(p.created_at)} · {p.reference}</span>
									</div>
									<span className={clsx(s.badge, s[`badge_${p.status}`])}>
										{STATUS_LABEL[p.status]}
									</span>
								</li>
							))}
						</ul>
					</section>
				)}
			</div>
		</Container>
	)
}

export default BillingPage
