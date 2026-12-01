import { useAuthStore } from '@/entities/user/model/store/useAuthStore'
import axios from 'axios'

/**
 * API библиотеки DaraUstaz (/api/v1). Авторизация — cookie платформы dl_session,
 * браузер отправляет её сам (тот же домен), поэтому заголовков и refresh-токенов нет.
 */
export const apiClient = axios.create({
	baseURL: import.meta.env.VITE_API_URL || '/api/v1',
	headers: {
		'Content-Type': 'application/json'
	},
	withCredentials: true,
	timeout: 10000
})

/** API платформы (DaraLearn): вход, регистрация, выход — /api/auth/*. */
export const platformClient = axios.create({
	baseURL: import.meta.env.VITE_PLATFORM_API_URL || '/api',
	headers: {
		'Content-Type': 'application/json'
	},
	withCredentials: true,
	timeout: 10000
})

apiClient.interceptors.response.use(
	response => response,
	async error => {
		// 402: материал жазылымды талап етеді - төлем бетіне жібереміз.
		if (
			error.response?.status === 402 &&
			error.response?.data?.detail === 'subscription_required' &&
			!window.location.pathname.startsWith('/billing')
		) {
			window.location.assign('/billing?reason=subscription')
			return new Promise(() => {})
		}

		// 401 при «запомненном» пользователе = сессия кончилась (или вышли в кабинете /app).
		// Гостю 401 — норма: открытые страницы (каталог, документы) не выбрасываем на логин.
		const hadSession = Boolean(useAuthStore.getState().user)
		const isMeCheck = error.config?.url?.includes('/users/me')
		if (error.response?.status === 401 && hadSession) {
			useAuthStore.getState().logout()
			if (!isMeCheck && !window.location.pathname.startsWith('/login')) {
				const from = window.location.pathname + window.location.search
				window.location.assign(`/login?from=${encodeURIComponent(from)}`)
				return new Promise(() => {})
			}
		}

		return Promise.reject(error)
	}
)
