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
	title = 'Нәтиже табылмады',
	description,
	actionLabel = 'Сүзгілерді тазалау'
}: EmptyStateProps) => {
	const text =
		description ??
		(search
			? `«${search}» бойынша сәйкес нәрсе табылмады. Басқа сөзбен іздеп көріңіз немесе сүзгілерді тазалаңыз.`
			: 'Әзірше бұл бөлімде ештеңе жоқ.')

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
