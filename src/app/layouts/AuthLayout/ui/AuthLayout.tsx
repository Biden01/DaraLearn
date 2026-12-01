import logo from '@/shared/assets/images/logo.png'
import { Link, Outlet } from 'react-router-dom'
import s from './AuthLayout.module.scss'

import { t } from '@/shared/i18n'
export const AuthLayout = () => {
	return (
		<div className={s.authWrapper}>
			<header className={s.topBar}>
				<Link
					to="/"
					className={s.logoLink}
					aria-label={t('DaraUstaz — басты бет')}
				>
					<img
						src={logo}
						alt="DaraUstaz"
						className={s.logo}
					/>
				</Link>
			</header>

			<main className={s.content}>
				<Outlet />
			</main>
		</div>
	)
}
