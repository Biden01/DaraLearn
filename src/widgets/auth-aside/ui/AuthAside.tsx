import logo from '@/shared/assets/images/logo.png'
import { BookOpen, LayoutDashboard, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import s from './AuthAside.module.scss'

const POINTS = [
	{ icon: BookOpen, title: '26 000+ дайын материал', text: 'Презентациялар, жұмыс парақтары, ойындар, ҚМЖ және тесттер' },
	{ icon: Sparkles, title: 'ИИ көмекшілері', text: 'Сабақ жоспары, тест және презентация бірнеше минутта' },
	{ icon: LayoutDashboard, title: 'Сынып кабинеті', text: 'Оқушылардың үлгерімі мен кестесі сол аккаунтта' }
]

/** Левая панель страниц входа/регистрации: бренд DaraUstaz и что даёт один аккаунт. */
export const AuthAside = () => (
	<aside className={s.aside} aria-label="DaraUstaz туралы">
		<Link to="/" className={s.brand} aria-label="DaraUstaz — басты бет">
			<img src={logo} alt="" className={s.logo} />
			<span className={s.name}>
				Dara<span className={s.accent}>Ustaz</span>
			</span>
		</Link>

		<div className={s.body}>
			<h2 className={s.title}>Мұғалімге арналған бір платформа</h2>
			<p className={s.lead}>Бір аккаунт — материалдар кітапханасы да, сынып кабинеті де.</p>

			<ul className={s.points}>
				{POINTS.map(({ icon: Icon, title, text }) => (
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

		<p className={s.footnote}>DaraLearn · Ustaz — енді бір жерде</p>
	</aside>
)
