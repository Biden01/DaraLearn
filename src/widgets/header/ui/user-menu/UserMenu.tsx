import { logoutUser } from '@/features/auth/api/loginApi'
import { useAuthStore, useIsAdmin } from '@/entities/user'
import defaultAvatar from '@/shared/assets/images/profile-image.jpg'
import { ChevronDown, LayoutDashboard, LogOut, Settings, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import s from './UserMenu.module.scss'

export const UserMenu = () => {
	const [isOpen, setIsOpen] = useState(false)
	const menuRef = useRef<HTMLDivElement>(null)
	const navigate = useNavigate()
	const { user, logout } = useAuthStore()
	const { isAdmin } = useIsAdmin()

	useEffect(() => {
		if (!isOpen) return

		const handleClickOutside = (event: MouseEvent) => {
			if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
				setIsOpen(false)
			}
		}

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') setIsOpen(false)
		}

		document.addEventListener('mousedown', handleClickOutside)
		document.addEventListener('keydown', handleKeyDown)

		return () => {
			document.removeEventListener('mousedown', handleClickOutside)
			document.removeEventListener('keydown', handleKeyDown)
		}
	}, [isOpen])

	const go = (path: string) => {
		setIsOpen(false)
		navigate(path)
	}

	const handleLogout = () => {
		setIsOpen(false)
		// выход из всей платформы: снимаем cookie и в кабинете /app тоже
		void logoutUser()
			.catch(() => undefined)
			.finally(() => {
				logout()
				navigate('/login')
			})
	}

	return (
		<div
			className={s.userMenu}
			ref={menuRef}
		>
			<button
				type="button"
				className={s.trigger}
				onClick={() => setIsOpen(prev => !prev)}
				aria-haspopup="menu"
				aria-expanded={isOpen}
				aria-label="Пайдаланушы мәзірі"
			>
				<img
					src={defaultAvatar}
					alt=""
					className={s.avatar}
				/>
				{user?.name && <span className={s.triggerName}>{user.name}</span>}
				<ChevronDown
					size={16}
					className={isOpen ? s.chevronOpen : s.chevron}
					aria-hidden="true"
				/>
			</button>

			{isOpen && (
				<div
					className={s.dropdown}
					role="menu"
				>
					<div className={s.userInfo}>
						<span className={s.userName}>{user?.name ?? 'Пайдаланушы'}</span>
						{user?.phoneNumber && (
							<span className={s.userPhone}>{user.phoneNumber}</span>
						)}
					</div>

					<div className={s.menuItems}>
						<button
							type="button"
							className={s.menuItem}
							role="menuitem"
							onClick={() => go('/profile')}
						>
							<User size={16} />
							Менің профилім
						</button>
						<button
							type="button"
							className={s.menuItem}
							role="menuitem"
							onClick={() => go('/profile-settings')}
						>
							<Settings size={16} />
							Баптаулар
						</button>
						{isAdmin && (
							<button
								type="button"
								className={s.menuItem}
								role="menuitem"
								onClick={() => go('/crm')}
							>
								<LayoutDashboard size={16} />
								Әкімші панелі
							</button>
						)}
						<button
							type="button"
							className={`${s.menuItem} ${s.danger}`}
							role="menuitem"
							onClick={handleLogout}
						>
							<LogOut size={16} />
							Шығу
						</button>
					</div>
				</div>
			)}
		</div>
	)
}
