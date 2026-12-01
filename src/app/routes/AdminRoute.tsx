import { useAuthStore, selectIsAuthenticated, useMe } from '@/entities/user'
import { Loader } from '@/shared/ui/loader'
import { Navigate, useLocation } from 'react-router-dom'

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
	const { data: me, isLoading, isError } = useMe()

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
		return <Loader text="Құқықтар тексерілуде..." />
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
