import {
	usePresentationTemplates,
	type PresentationTemplateDTO
} from '@/entities/presentation-template'
import { Modal } from '@/shared/ui/modal'
import { clsx } from 'clsx'
import { Check, ImageOff, LayoutTemplate, Palette } from 'lucide-react'
import { useMemo, useState } from 'react'
import s from './TemplatePicker.module.scss'

import { t as tt, tr } from '@/shared/i18n'
const ALL = '__all__'

/** Subjects of a template: "Биология, Химия, Физика" -> three chips. */
const subjectsOf = (t: PresentationTemplateDTO) =>
	(t.subject ?? '')
		.split(',')
		.map(x => x.trim())
		.filter(Boolean)

interface Props {
	/** generate: null = AI picks automatically, 0 = plain design.
	 *  edit:     null = plain design (no automatic option). */
	value: number | null
	onChange: (id: number | null) => void
	disabled?: boolean
	/** Subject typed in the generator form: preselects the matching filter. */
	subjectHint?: string
	mode?: 'generate' | 'edit'
}

/**
 * Design template choice for the AI presentation generator: a compact field
 * in the form plus a gallery dialog. null = the standard (plain) design.
 */
export const TemplatePicker = ({ value, onChange, disabled, subjectHint, mode = 'generate' }: Props) => {
	const AUTO = mode === 'generate' ? null : undefined
	const PLAIN = mode === 'generate' ? 0 : null
	const { data: templates = [], isLoading, isError } = usePresentationTemplates()
	const [open, setOpen] = useState(false)
	const [filter, setFilter] = useState(ALL)

	const selected = templates.find(t => t.id === value) ?? null
	const isAuto = AUTO !== undefined && value === AUTO

	const subjects = useMemo(() => {
		const set = new Set<string>()
		templates.forEach(t => subjectsOf(t).forEach(x => set.add(x)))
		return [...set].sort((a, b) => a.localeCompare(b, 'ru'))
	}, [templates])

	const openGallery = () => {
		const hint = subjectHint?.trim().toLowerCase()
		const match = hint ? subjects.find(x => x.toLowerCase().includes(hint) || hint.includes(x.toLowerCase())) : undefined
		setFilter(match ?? ALL)
		setOpen(true)
	}

	const visible = filter === ALL ? templates : templates.filter(t => subjectsOf(t).includes(filter))

	const choose = (id: number | null) => {
		onChange(id)
		setOpen(false)
	}

	if (isError || (!isLoading && templates.length === 0)) {
		return null // nothing to choose from: keep the form as it was
	}

	return (
		<div className={s.field}>
			<span className={s.label}>{tt('Дизайн')}</span>
			<button
				type="button"
				className={s.current}
				onClick={openGallery}
				disabled={disabled || isLoading}
			>
				<span className={s.thumb}>
					{selected?.preview_url ? (
						<img src={selected.preview_url} alt="" />
					) : isAuto ? (
						<LayoutTemplate size={22} />
					) : (
						<Palette size={22} />
					)}
				</span>
				<span className={s.currentText}>
					<span className={s.currentName}>
						{isLoading
							? tr('Үлгілер жүктелуде…', 'Загрузка шаблонов…')
							: selected
								? selected.name
								: isAuto
									? tr('Үлгіні таңдаңыз', 'Выберите шаблон')
									: tr('Стандартты дизайн', 'Стандартный дизайн')}
					</span>
					<span className={s.currentHint}>
						{selected
							? tr('Үлгіні ауыстыру үшін басыңыз', 'Нажмите, чтобы сменить шаблон')
							: tr(`${templates.length} үлгінің ішінен таңдаңыз`, `Выберите из ${templates.length} шаблонов`)}
					</span>
				</span>
				<LayoutTemplate size={18} className={s.currentIcon} />
			</button>

			<Modal open={open} onClose={() => setOpen(false)} title={tt('Выберите шаблон')}>
				<div className={s.chips} role="tablist" aria-label={tt('Предмет')}>
					{[ALL, ...subjects].map(x => (
						<button
							key={x}
							type="button"
							role="tab"
							aria-selected={filter === x}
							className={clsx(s.chip, filter === x && s.chipActive)}
							onClick={() => setFilter(x)}
						>
							{x === ALL ? tr('Барлығы', 'Все') : x}
						</button>
					))}
				</div>

				<ul className={s.grid}>
					<li>
						<button
							type="button"
							className={clsx(s.card, value === PLAIN && s.cardActive)}
							onClick={() => choose(PLAIN)}
						>
							<span className={clsx(s.preview, s.previewPlain)}>
								<Palette size={28} />
								<span>{tt('Без шаблона')}</span>
							</span>
							<span className={s.cardName}>{tt('Стандартный дизайн')}</span>
							{value === PLAIN && <Check size={18} className={s.check} />}
						</button>
					</li>
					{visible.map(t => (
						<li key={t.id}>
							<button
								type="button"
								className={clsx(s.card, value === t.id && s.cardActive)}
								onClick={() => choose(t.id)}
								title={t.description ?? undefined}
							>
								<span className={s.preview}>
									{t.preview_url ? (
										<img src={t.preview_url} alt="" loading="lazy" />
									) : (
										<ImageOff size={26} />
									)}
								</span>
								<span className={s.cardName}>{t.name}</span>
								{t.subject && <span className={s.cardSubject}>{t.subject}</span>}
								{value === t.id && <Check size={18} className={s.check} />}
							</button>
						</li>
					))}
				</ul>
				{visible.length === 0 && <p className={s.empty}>{tt('Для этого предмета шаблонов пока нет.')}</p>}
			</Modal>
		</div>
	)
}
