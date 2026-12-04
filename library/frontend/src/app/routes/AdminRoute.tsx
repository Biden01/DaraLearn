import { useAuthStore, selectIsAuthenticated, useMe } from '@/entities/user'
import { Loader } from '@/shared/ui/loader'
import { Navigate, useLocation } from 'react-router-dom'

import { t } from '@/shared/i18n'
interface AdminRouteProps {
	children: React.ReactNode
}

/**
 * Әкімші құқығын серверден (/users/me) тексереді — localStorage-тағы
 * күйге сенбейміз. Құқығы жоқ болса, басты бетке қайтарады.
 */
export const AdminRoute = ({ children }: AdminRouteProps) => {
	const isAuthenticated = useAuthStore(selectIsAuthenticated)
	const location = useLocation()
	const checked = useAuthStore(state => state.checked)
	const { data: me, isLoading, isError } = useMe()

	// вошёл в кабинете (/app), а профиль здесь ещё не подгружен — ждём проверку сессии
	if (!isAuthenticated() && !checked) {
		return <Loader text="" />
	}

	if (!isAuthenticated()) {
		return (
			<Navigate
				to="/login"
				state={{ from: location }}
				replace
			/>
		)
	}

	if (isLoading) {
		return <Loader text={t('Құқықтар тексерілуде...')} />
	}

	if (isError || !me || !(me.is_admin || me.is_superuser)) {
		return (
			<Navigate
				to="/"
				replace
			/>
		)
	}

	return <>{children}</>
}
