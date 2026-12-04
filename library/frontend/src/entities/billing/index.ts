export * from './api'
export const STATUS_LABEL: Record<string, string> = {
	pending: 'Төлем күтілуде',
	awaiting_confirmation: 'Растау күтілуде',
	paid: 'Төленді',
	rejected: 'Қабылданбады',
	cancelled: 'Бас тартылды'
}
export const formatKzt = (n: number) =>
	`${n.toLocaleString('ru-RU').replace(/ /g, ' ')} ₸`
