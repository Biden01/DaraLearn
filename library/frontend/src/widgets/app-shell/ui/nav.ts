import {
	BookOpen,
	ClipboardCheck,
	CreditCard,
	FileText,
	Home,
	LayoutDashboard,
	Library,
	ListChecks,
	MonitorPlay,
	Presentation,
	Settings,
	ShieldCheck,
	Sparkles,
	User,
	type LucideIcon
} from 'lucide-react'

export interface NavItem {
	to: string
	kk: string
	ru: string
	icon: LucideIcon
	/** ссылка вне SPA библиотеки (кабинет платформы /app) */
	external?: boolean
	adminOnly?: boolean
	end?: boolean
}

export interface NavGroup {
	kk?: string
	ru?: string
	items: NavItem[]
}

/** Меню DaraUstaz для учителя: библиотека + переход в кабинет платформы. */
export const NAV_GROUPS: NavGroup[] = [
	{
		items: [
			{ to: '/', kk: 'Басты бет', ru: 'Главная', icon: Home, end: true },
			{ to: '/app/', kk: 'Сынып кабинеті', ru: 'Кабинет класса', icon: LayoutDashboard, external: true }
		]
	},
	{
		kk: 'Кітапхана',
		ru: 'Библиотека',
		items: [
			{ to: '/library', kk: 'Материалдар', ru: 'Материалы', icon: Library },
			{ to: '/subjects', kk: 'Пәндер каталогы', ru: 'Каталог предметов', icon: BookOpen },
			{ to: '/lesson-plans-list', kk: 'Сабақ жоспарлары', ru: 'Планы уроков (КСП)', icon: FileText },
			{ to: '/tests', kk: 'Тесттер', ru: 'Тесты', icon: ListChecks }
		]
	},
	{
		kk: 'ИИ көмекші',
		ru: 'ИИ-помощник',
		items: [
			{ to: '/ai-chat', kk: 'ИИ чат', ru: 'ИИ-чат', icon: Sparkles },
			{ to: '/ai-preza', kk: 'ИИ презентация', ru: 'ИИ-презентация', icon: Presentation },
			{ to: '/ai-test', kk: 'ИИ тест', ru: 'ИИ-тест', icon: ClipboardCheck }
		]
	},
	{
		kk: 'Сабақта',
		ru: 'На уроке',
		items: [{ to: '/presentations', kk: 'Сабақта көрсету', ru: 'Показ на уроке', icon: MonitorPlay }]
	}
]

export const NAV_BOTTOM: NavItem[] = [
	{ to: '/billing', kk: 'Жазылым', ru: 'Подписка', icon: CreditCard },
	{ to: '/profile', kk: 'Жеке кабинет', ru: 'Профиль', icon: User },
	{ to: '/profile-settings', kk: 'Баптаулар', ru: 'Настройки', icon: Settings },
	{ to: '/crm', kk: 'Әкімші панелі', ru: 'Админ-панель', icon: ShieldCheck, adminOnly: true }
]

export const ROLE_LABEL: Record<string, [string, string]> = {
	teacher: ['Мұғалім', 'Учитель'],
	curator: ['Куратор', 'Куратор'],
	admin: ['Әкімші', 'Администратор'],
	student: ['Оқушы', 'Ученик'],
	parent: ['Ата-ана', 'Родитель']
}
