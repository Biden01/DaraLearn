import { Loader } from '@/shared/ui/loader'
import { useAuthStore, selectIsAuthenticated } from '@/entities/user'
import { Navigate, useLocation } from 'react-router-dom'

interface PrivateRouteProps {
	children: React.ReactNode
}

export const PrivateRoute = ({ children }: PrivateRouteProps) => {
	const isAuthenticated = useAuthStore(selectIsAuthenticated)
	const location = useLocation()
	const checked = useAuthStore(state => state.checked)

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

	return <>{children}</>
}
