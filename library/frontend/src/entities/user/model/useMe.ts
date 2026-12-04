import { useQuery } from '@tanstack/react-query'
import { getCurrentUser } from '../api/userApi'
import { selectIsAuthenticated, useAuthStore } from './store/useAuthStore'

export const meKeys = {
	me: ['me'] as const
}

/**
 * Серверден нақты профильді алады. Әкімші құқығын тек осы деректен
 * тексереміз: localStorage-тағы persist күйі ескірген болуы мүмкін.
 */
export const useMe = () => {
	const isAuthenticated = useAuthStore(selectIsAuthenticated)

	return useQuery({
		queryKey: meKeys.me,
		queryFn: getCurrentUser,
		enabled: isAuthenticated(),
		staleTime: 5 * 60 * 1000,
		retry: false
	})
}

export const useIsAdmin = () => {
	const { data, isLoading, isError } = useMe()

	return {
		isAdmin: Boolean(data?.is_admin || data?.is_superuser),
		isSuperuser: Boolean(data?.is_superuser),
		isLoading,
		isError
	}
}
