import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * DaraUstaz: сессия — httpOnly-cookie платформы (dl_session), её ставит /api/auth/login.
 * Токенов во фронтенде больше нет. Здесь хранится только профиль — как подсказка,
 * чтобы не мигал интерфейс; истину даёт /users/me (см. useSessionBootstrap).
 */
interface AuthUser {
	id: number
	iin: string | null
	name: string
	phoneNumber: string | null
	role?: string
}

interface AuthState {
	user: AuthUser | null
	setUser: (user: AuthUser | null) => void
	logout: () => void
	isAuthenticated: () => boolean
}

// Старое хранилище Ustaz с bearer-токенами: после переноса id пользователей другие.
try {
	localStorage.removeItem('auth-storage')
} catch {
	/* localStorage недоступен — нечего чистить */
}

export const useAuthStore = create<AuthState>()(
	persist(
		(set, get) => ({
			user: null,

			setUser: user => {
				set({ user })
			},

			logout: () => {
				set({ user: null })
			},

			isAuthenticated: () => {
				return !!get().user
			}
		}),
		{
			name: 'daraustaz-auth'
		}
	)
)
