import { useAuthStore } from '@/entities/user/model/store/useAuthStore'
import axios from 'axios'

export const apiClient = axios.create({
	baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1',
	headers: {
		'Content-Type': 'application/json'
	},
	timeout: 10000
})

let isRefreshing = false
let failedQueue: Array<{
	resolve: (value?: any) => void
	reject: (reason?: any) => void
}> = []

const processQueue = (error: any, token: string | null = null) => {
	failedQueue.forEach(prom => {
		if (error) {
			prom.reject(error)
		} else {
			prom.resolve(token)
		}
	})
	failedQueue = []
}

apiClient.interceptors.request.use(
	config => {
		const token = useAuthStore.getState().accessToken
		if (token) {
			config.headers.Authorization = `Bearer ${token}`
		}
		return config
	},
	error => {
		return Promise.reject(error)
	}
)

apiClient.interceptors.response.use(
	response => response,
	async error => {
		const originalRequest = error.config

		// 402: материал жазылымды талап етеді - төлем бетіне жібереміз.
		if (
			error.response?.status === 402 &&
			error.response?.data?.detail === 'subscription_required' &&
			!window.location.pathname.startsWith('/billing')
		) {
			window.location.assign('/billing?reason=subscription')
			return new Promise(() => {})
		}

		// A 401 from these endpoints just means "wrong credentials" or
		// "not logged in yet" - it's not an expired session, so it must
		// never trigger the refresh-token flow or the redirect below.
		// Letting it through here used to hard-navigate to /login via
		// window.location.href on every failed login attempt, wiping the
		// page (and the toast that was about to show the real error)
		// before the caller's .catch() could run.
		const isAuthEntryPoint =
			originalRequest.url?.includes('/auth/login') ||
			originalRequest.url?.includes('/auth/register')

		// Токені жоқ адам үшін 401 - қалыпты жағдай, сессия бітті деген
		// сөз емес. Бұрын мұндайда да /login-ге қатаң бағыттайтын, ал
		// каталог API-ы жабылған соң бұл ашық беттерді (басты бет,
		// құқықтық құжаттар) логинге лақтырып тастады.
		const hadSession = Boolean(useAuthStore.getState().accessToken)

		if (
			error.response?.status === 401 &&
			!originalRequest._retry &&
			!isAuthEntryPoint &&
			hadSession
		) {
			if (originalRequest.url?.includes('/auth/refresh')) {
				useAuthStore.getState().logout()
				window.location.href = '/login'
				return Promise.reject(error)
			}

			if (isRefreshing) {
				return new Promise((resolve, reject) => {
					failedQueue.push({ resolve, reject })
				})
					.then(token => {
						originalRequest.headers.Authorization = `Bearer ${token}`
						return apiClient(originalRequest)
					})
					.catch(err => {
						return Promise.reject(err)
					})
			}

			originalRequest._retry = true
			isRefreshing = true

			const refreshToken = useAuthStore.getState().refreshToken

			if (!refreshToken) {
				useAuthStore.getState().logout()
				window.location.href = '/login'
				return Promise.reject(error)
			}

			try {
				const response = await axios.post(
					`${apiClient.defaults.baseURL}/auth/refresh`,
					{ refresh_token: refreshToken },
					{
						headers: { 'Content-Type': 'application/json' }
					}
				)

				const { access_token, refresh_token } = response.data

				useAuthStore.getState().setTokens(access_token, refresh_token)

				originalRequest.headers.Authorization = `Bearer ${access_token}`
				processQueue(null, access_token)

				return apiClient(originalRequest)
			} catch (refreshError) {
				processQueue(refreshError, null)
				useAuthStore.getState().logout()
				window.location.href = '/login'
				return Promise.reject(refreshError)
			} finally {
				isRefreshing = false
			}
		}

		return Promise.reject(error)
	}
)
