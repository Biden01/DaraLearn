import { platformClient } from '@/shared/api/apiClient'
import { registerLangPersister, useLang, type Lang } from '@/shared/i18n'
import { useEffect } from 'react'
import { getCurrentUser } from '../api/userApi'
import { useAuthStore } from './store/useAuthStore'

/**
 * Сессия общая для всей платформы DaraUstaz: человек мог войти в кабинете (/app)
 * или выйти там же. При загрузке библиотеки сверяемся с сервером по cookie.
 */
export const useSessionBootstrap = () => {
	const setUser = useAuthStore(state => state.setUser)
	const setChecked = useAuthStore(state => state.setChecked)

	useEffect(() => {
		let cancelled = false
		// язык храним в профиле платформы — тот же, что в кабинете /app
		registerLangPersister(lang => platformClient.patch('/auth/me', { lang }))
		platformClient
			.get<{ lang?: Lang }>('/auth/me')
			.then(({ data }) => {
				if (!cancelled && (data.lang === 'kk' || data.lang === 'ru')) useLang.getState().setLang(data.lang)
			})
			.catch(() => undefined)
		getCurrentUser()
			.then(me => {
				if (!cancelled) {
					setUser({ id: me.id, iin: me.iin, name: me.name, phoneNumber: me.phone, role: me.role })
				}
			})
			.catch(error => {
				if (!cancelled && error?.response?.status === 401) setUser(null)
			})
			.finally(() => {
				if (!cancelled) setChecked()
			})
		return () => {
			cancelled = true
		}
	}, [setUser, setChecked])
}
