import { tr } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { Search } from 'lucide-react'
import s from './EmptyState.module.scss'

interface EmptyStateProps {
	search?: string
	handleClearSearch: () => void
	title?: string
	description?: string
	actionLabel?: string
}

export const EmptyState = ({
	search,
	handleClearSearch,
	title = tr('Нәтиже табылмады', 'Ничего не найдено'),
	description,
	actionLabel = tr('Сүзгілерді тазалау', 'Сбросить фильтры')
}: EmptyStateProps) => {
	const text =
		description ??
		(search
			? tr(`«${search}» бойынша сәйкес нәрсе табылмады. Басқа сөзбен іздеп көріңіз немесе сүзгілерді тазалаңыз.`, `По запросу «${search}» ничего не найдено. Попробуйте другие слова или сбросьте фильтры.`)
			: tr('Әзірше бұл бөлімде ештеңе жоқ.', 'В этом разделе пока пусто.'))

	return (
		<div className={s.emptyState}>
			<div
				className={s.emptyIcon}
				aria-hidden="true"
			>
				<Search />
			</div>
			<h3 className={s.emptyTitle}>{title}</h3>
			<p className={s.emptyDescription}>{text}</p>
			<Button
				variant="outline"
				onClick={handleClearSearch}
			>
				{actionLabel}
			</Button>
		</div>
	)
}
