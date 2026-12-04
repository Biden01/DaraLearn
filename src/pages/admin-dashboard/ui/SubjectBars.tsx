import type { NamedCount } from '@/entities/admin/api/adminApi'
import s from './SubjectBars.module.scss'

import { t } from '@/shared/i18n'
interface SubjectBarsProps {
	data: NamedCount[]
}

// Пішім: категориялар арасындағы шамаларды салыстыру — көлденең бағаналар.
// Бір серия, сан бағананың ұшында тікелей жазылады, сондықтан легенда керек емес.
export const SubjectBars = ({ data }: SubjectBarsProps) => {
	const max = Math.max(...data.map(item => item.count), 1)

	return (
		<figure className={s.figure}>
			<figcaption className={s.caption}>
				<span className={s.title}>{t('Белсенді жазылымдар — пән бойынша')}</span>
				<span className={s.subtitle}>{t('Ең көп сұранысқа ие 10 пән')}</span>
			</figcaption>

			{data.length === 0 ? (
				<p className={s.empty}>{t('Белсенді жазылым жоқ.')}</p>
			) : (
				<ul className={s.list}>
					{data.map(item => (
						<li
							className={s.row}
							key={`${item.id}-${item.name}`}
						>
							<span className={s.name}>{item.name}</span>

							<span className={s.track}>
								<span
									className={s.bar}
									style={{ width: `${(item.count / max) * 100}%` }}
								/>
							</span>

							<span className={s.value}>
								{item.count.toLocaleString('kk-KZ')}
							</span>
						</li>
					))}
				</ul>
			)}
		</figure>
	)
}
