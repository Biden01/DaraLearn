import logo from '@/shared/assets/images/logo.png'
import { BookOpen, LayoutDashboard, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { tr } from '@/shared/i18n'
import s from './AuthAside.module.scss'

const points = () => [
	{
		icon: BookOpen,
		title: tr('26 000+ дайын материал', '26 000+ готовых материалов'),
		text: tr('Презентациялар, жұмыс парақтары, ойындар, ҚМЖ және тесттер', 'Презентации, рабочие листы, игры, КСП и тесты')
	},
	{
		icon: Sparkles,
		title: tr('ИИ көмекшілері', 'ИИ-помощники'),
		text: tr('Сабақ жоспары, тест және презентация бірнеше минутта', 'План урока, тест и презентация за несколько минут')
	},
	{
		icon: LayoutDashboard,
		title: tr('Сынып кабинеті', 'Кабинет класса'),
		text: tr('Оқушылардың үлгерімі мен кестесі сол аккаунтта', 'Успеваемость и расписание учеников — в том же аккаунте')
	}
]

/** Левая панель страниц входа/регистрации: бренд DaraUstaz и что даёт один аккаунт. */
export const AuthAside = () => (
	<aside className={s.aside} aria-label={tr('DaraUstaz туралы', 'О DaraUstaz')}>
		<Link to="/" className={s.brand} aria-label={tr('DaraUstaz — басты бет', 'DaraUstaz — главная')}>
			<img src={logo} alt="" className={s.logo} />
			<span className={s.name}>
				Dara<span className={s.accent}>Ustaz</span>
			</span>
		</Link>

		<div className={s.body}>
			<h2 className={s.title}>{tr('Мұғалімге арналған бір платформа', 'Одна платформа для учителя')}</h2>
			<p className={s.lead}>
				{tr('Бір аккаунт — материалдар кітапханасы да, сынып кабинеті де.', 'Один аккаунт — и библиотека материалов, и кабинет класса.')}
			</p>

			<ul className={s.points}>
				{points().map(({ icon: Icon, title, text }) => (
					<li key={title} className={s.point}>
						<span className={s.iconWrap} aria-hidden="true">
							<Icon size={20} strokeWidth={2} />
						</span>
						<span>
							<strong className={s.pointTitle}>{title}</strong>
							<span className={s.pointText}>{text}</span>
						</span>
					</li>
				))}
			</ul>
		</div>

		<p className={s.footnote}>{tr('DaraLearn · Ustaz — енді бір жерде', 'DaraLearn · Ustaz — теперь в одном месте')}</p>
	</aside>
)
