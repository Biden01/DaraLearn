import type { DailyPoint } from '@/entities/admin/api/adminApi'
import { useState } from 'react'
import s from './RegistrationsChart.module.scss'

import { t, tr, useLang } from '@/shared/i18n'
interface RegistrationsChartProps {
	data: DailyPoint[]
}

const MONTHS_KK = [
	'қаң',
	'ақп',
	'нау',
	'сәу',
	'мам',
	'мау',
	'шіл',
	'там',
	'қыр',
	'қаз',
	'қар',
	'жел'
]

const MONTHS_RU = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

const formatDay = (iso: string): string => {
	const date = new Date(iso)
	const months = useLang.getState().lang === 'ru' ? MONTHS_RU : MONTHS_KK
	return `${date.getDate()} ${months[date.getMonth()]}`
}

// Пішім: бір серия — бағаналы диаграмма. Бар қалыңдығы 24px-пен шектелген,
// бағаналар арасы 2px бет түсімен бөлінеді, тек төрт тік белгі ғана
// қолтаңбаланады (әр бағанаға сан жазылмайды).
const VIEW_W = 720
const VIEW_H = 200
const PAD_LEFT = 36
const PAD_RIGHT = 8
const PAD_TOP = 12
const PAD_BOTTOM = 26
const BAR_MAX = 24
const BAR_GAP = 2

const niceMax = (value: number): number => {
	if (value <= 5) return 5
	const magnitude = 10 ** Math.floor(Math.log10(value))
	const step = magnitude / 2
	return Math.ceil(value / step) * step
}

export const RegistrationsChart = ({ data }: RegistrationsChartProps) => {
	const [hovered, setHovered] = useState<number | null>(null)

	const plotW = VIEW_W - PAD_LEFT - PAD_RIGHT
	const plotH = VIEW_H - PAD_TOP - PAD_BOTTOM
	const band = data.length > 0 ? plotW / data.length : plotW
	const barWidth = Math.max(2, Math.min(BAR_MAX, band - BAR_GAP))

	const peak = Math.max(...data.map(point => point.count), 0)
	const max = niceMax(peak)
	const ticks = [0, max / 2, max]
	const total = data.reduce((sum, point) => sum + point.count, 0)

	const x = (index: number) => PAD_LEFT + band * index + (band - barWidth) / 2
	const y = (value: number) => PAD_TOP + plotH - (value / max) * plotH

	const active = hovered !== null ? data[hovered] : null

	return (
		<figure className={s.figure}>
			<figcaption className={s.caption}>
				<span className={s.title}>{tr(`Тіркелулер — соңғы ${data.length} күн`, `Регистрации за ${data.length} дн.`)}</span>
				<span className={s.subtitle}>
					{tr(`Барлығы ${total.toLocaleString('kk-KZ')} жаңа пайдаланушы`, `Всего новых пользователей: ${total.toLocaleString('ru-RU')}`)}
				</span>
			</figcaption>

			<div className={s.plot}>
				<svg
					viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
					className={s.svg}
					role="img"
					aria-label={tr(`Соңғы ${data.length} күндегі тіркелулер. Барлығы ${total}, ең көп көрсеткіш ${peak}.`, `Регистрации за ${data.length} дн. Всего ${total}, максимум ${peak}.`)}
				>
					{ticks.map(tick => (
						<g key={tick}>
							<line
								x1={PAD_LEFT}
								x2={VIEW_W - PAD_RIGHT}
								y1={y(tick)}
								y2={y(tick)}
								className={s.grid}
							/>
							<text
								x={PAD_LEFT - 8}
								y={y(tick) + 4}
								textAnchor="end"
								className={s.tick}
							>
								{tick}
							</text>
						</g>
					))}

					{data.map((point, index) => {
						const height = point.count === 0 ? 0 : Math.max(2, plotH * (point.count / max))

						return (
							<g key={point.day}>
								{/* Көрсеткішті ұстау аймағы бағанадан кең — тінтуірмен дәл тигізу үшін */}
								<rect
									x={PAD_LEFT + band * index}
									y={PAD_TOP}
									width={band}
									height={plotH}
									fill="transparent"
									onMouseEnter={() => setHovered(index)}
									onMouseLeave={() => setHovered(null)}
								/>
								{height > 0 && (
									<rect
										x={x(index)}
										y={y(point.count)}
										width={barWidth}
										height={height}
										rx={4}
										className={
											hovered === index ? s.barActive : s.bar
										}
										pointerEvents="none"
									/>
								)}
							</g>
						)
					})}

					{data.map((point, index) => {
						const isLabelled =
							index === 0 ||
							index === data.length - 1 ||
							index === Math.floor(data.length / 3) ||
							index === Math.floor((data.length * 2) / 3)

						if (!isLabelled) return null

						return (
							<text
								key={`label-${point.day}`}
								x={x(index) + barWidth / 2}
								y={VIEW_H - 8}
								textAnchor="middle"
								className={s.tick}
							>
								{formatDay(point.day)}
							</text>
						)
					})}
				</svg>

				{active && (
					<div
						className={s.tooltip}
						style={{
							left: `${((PAD_LEFT + band * (hovered ?? 0) + band / 2) / VIEW_W) * 100}%`
						}}
					>
						<span className={s.tooltipDay}>{formatDay(active.day)}</span>
						<span className={s.tooltipValue}>{tr(`${active.count} тіркелу`, `регистраций: ${active.count}`)}</span>
					</div>
				)}
			</div>

			<details className={s.table}>
				<summary>{t('Деректерді кестеде көру')}</summary>
				<div className={s.tableScroll}>
					<table>
						<thead>
							<tr>
								<th scope="col">{t('Күн')}</th>
								<th scope="col">{t('Тіркелу')}</th>
							</tr>
						</thead>
						<tbody>
							{data.map(point => (
								<tr key={`row-${point.day}`}>
									<td>{formatDay(point.day)}</td>
									<td>{point.count}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</details>
		</figure>
	)
}
