import { useEffect } from 'react'
import { getCurrentUser } from '../api/userApi'
import { useAuthStore } from './store/useAuthStore'

/**
 * Сессия общая для всей платформы DaraUstaz: человек мог войти в кабинете (/app)
 * или выйти там же. При загрузке библиотеки сверяемся с сервером по cookie.
 */
export const useSessionBootstrap = () => {
	const setUser = useAuthStore(state => state.setUser)

	useEffect(() => {
		let cancelled = false
		getCurrentUser()
			.then(me => {
				if (!cancelled) {
					setUser({ id: me.id, iin: me.iin, name: me.name, phoneNumber: me.phone, role: me.role })
				}
			})
			.catch(error => {
				if (!cancelled && error?.response?.status === 401) setUser(null)
			})
		return () => {
			cancelled = true
		}
	}, [setUser])
}
