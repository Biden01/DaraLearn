import {
	BookOpen,
	Clapperboard,
	ClipboardCheck,
	Code2,
	FileText,
	Gamepad2,
	Image as ImageIcon,
	LayoutDashboard,
	type LucideIcon,
	Presentation,
	Sparkles,
	Trophy
} from 'lucide-react'
import s from './CardCover.module.scss'

interface CardCoverProps {
	/** Материал түрі - карточкадағы белгіше жазуы */
	type?: string | null
	/** Бір түрдегі карточкалар бірдей болып кетпеуі үшін */
	variantSeed?: number
	className?: string
}

type CoverStyle = { icon: LucideIcon; tone: string }

/**
 * Материал түрі -> белгіше мен түс. Нақты атаулар `windowIdToBadge`
 * картасынан алынған, олар 26 терезенің бәрін қамтиды.
 */
const BY_TYPE: Record<string, CoverStyle> = {
	презентация: { icon: Presentation, tone: 'violet' },
	'электронды оқулық': { icon: BookOpen, tone: 'violet' },

	'жұмыс парағы': { icon: FileText, tone: 'blue' },
	'тақырыптық тапсырма': { icon: FileText, tone: 'blue' },
	'мат. сауаттылық': { icon: FileText, tone: 'blue' },

	'квиз ойын': { icon: Gamepad2, tone: 'amber' },
	'дидактикалық ойын': { icon: Gamepad2, tone: 'amber' },
	'ойын платформа': { icon: Gamepad2, tone: 'amber' },
	'desmos ойын': { icon: Gamepad2, tone: 'amber' },

	тест: { icon: ClipboardCheck, tone: 'rose' },
	қмж: { icon: ClipboardCheck, tone: 'green' },

	көрнекілік: { icon: ImageIcon, tone: 'teal' },

	анимация: { icon: Clapperboard, tone: 'plum' },
	'ai animation': { icon: Clapperboard, tone: 'plum' },

	'жасанды интеллект': { icon: Sparkles, tone: 'indigo' },
	'ai chat': { icon: Sparkles, tone: 'indigo' },

	олимпиада: { icon: Trophy, tone: 'amber' },
	'олимпиада есеп': { icon: Trophy, tone: 'amber' },

	python: { icon: Code2, tone: 'slate' },

	'онлайн тақта': { icon: LayoutDashboard, tone: 'slate' },
	'progress arena': { icon: LayoutDashboard, tone: 'slate' },
	'электронды журнал': { icon: LayoutDashboard, tone: 'slate' }
}

const FALLBACK: CoverStyle = { icon: BookOpen, tone: 'green' }

/**
 * Нобайы жоқ карточкаға арналған мұқаба.
 *
 * Материалдардың 99,9%-ында сурет жоқ: ескі Django жүйесінен көшкенде
 * нобай файлдары тасылмай қалған (деректер базасында 23 736 жол бар, ал
 * дискіде небәрі 61-і). Бәріне бірдей сұр сурет қойылғандықтан каталог
 * бұзылған сияқты көрінетін - төрт карточка қатар тұрғанда төртеуі де
 * бірдей болатын.
 *
 * Сондықтан жалған сурет ойлап таппай, материал түрін көрсететін мұқаба
 * саламыз: түсі мен белгішесі түрге байланады, ал өрнегі id-ге қарай
 * өзгереді - сонда тізім біркелкі боз болып қалмайды. Түс мағынаны жалғыз
 * тасымалдамайды: карточкада түр жазуы әрқашан қатар тұрады.
 */
export const CardCover = ({ type, variantSeed = 0, className }: CardCoverProps) => {
	const { icon: Icon, tone } = BY_TYPE[(type || '').trim().toLowerCase()] ?? FALLBACK
	const pattern = Math.abs(variantSeed) % 3

	return (
		<div
			className={[s.cover, className].filter(Boolean).join(' ')}
			data-tone={tone}
			data-pattern={pattern}
			aria-hidden="true"
		>
			<Icon
				className={s.icon}
				strokeWidth={1.25}
			/>
		</div>
	)
}
