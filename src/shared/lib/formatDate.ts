/** ISO жолын 18.10.2026 пішіміне келтіреді */
export const formatDate = (iso: string | null | undefined): string => {
	if (!iso) return '—'

	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return '—'

	return date.toLocaleDateString('ru-RU', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric'
	})
}

/** Бүгіннен бастап N күнді ISO (YYYY-MM-DD) күніне айналдырады */
export const isoDateFromToday = (days: number): string => {
	const date = new Date()
	date.setDate(date.getDate() + days)
	return date.toISOString().slice(0, 10)
}
