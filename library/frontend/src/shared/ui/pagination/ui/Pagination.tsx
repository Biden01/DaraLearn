import { ChevronLeft, ChevronRight } from 'lucide-react'
import s from './Pagination.module.scss'

import { t } from '@/shared/i18n'
interface PaginationProps {
	skip: number
	limit: number
	total: number
	onChange: (skip: number) => void
}

export const Pagination = ({
	skip,
	limit,
	total,
	onChange
}: PaginationProps) => {
	if (total === 0) return null

	const page = Math.floor(skip / limit) + 1
	const pages = Math.max(1, Math.ceil(total / limit))
	const from = skip + 1
	const to = Math.min(skip + limit, total)

	return (
		<nav
			className={s.pagination}
			aria-label={t('Беттер')}
		>
			<span className={s.info}>
				{from}–{to} / {total.toLocaleString('kk-KZ')}
			</span>

			<div className={s.controls}>
				<button
					type="button"
					className={s.button}
					onClick={() => onChange(Math.max(0, skip - limit))}
					disabled={page <= 1}
					aria-label={t('Алдыңғы бет')}
				>
					<ChevronLeft size={16} />
				</button>

				<span className={s.page}>
					{page} / {pages}
				</span>

				<button
					type="button"
					className={s.button}
					onClick={() => onChange(skip + limit)}
					disabled={page >= pages}
					aria-label={t('Келесі бет')}
				>
					<ChevronRight size={16} />
				</button>
			</div>
		</nav>
	)
}
