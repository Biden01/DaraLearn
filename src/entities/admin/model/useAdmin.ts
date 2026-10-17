import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
	AdminPasswordResetsParams,
	MaterialIssuesParams,
	AdminSubscriptionsParams,
	AdminUserUpdate,
	AdminUsersParams,
	SubscriptionCreate,
	SubscriptionUpdate
} from '../api/adminApi'
import { adminApi } from '../api/adminApi'

export const adminKeys = {
	all: ['admin'] as const,
	stats: (days: number) => [...adminKeys.all, 'stats', days] as const,
	users: (params: AdminUsersParams) =>
		[...adminKeys.all, 'users', params] as const,
	user: (id: number) => [...adminKeys.all, 'user', id] as const,
	subscriptions: (params: AdminSubscriptionsParams) =>
		[...adminKeys.all, 'subscriptions', params] as const,
	passwordResets: (params: AdminPasswordResetsParams) =>
		[...adminKeys.all, 'password-resets', params] as const,
	materialsStats: () => [...adminKeys.all, 'materials-stats'] as const,
	materialIssues: (params: MaterialIssuesParams) =>
		[...adminKeys.all, 'material-issues', params] as const
}

export const useAdminStats = (days = 30) =>
	useQuery({
		queryKey: adminKeys.stats(days),
		queryFn: () => adminApi.getStats(days),
		staleTime: 60 * 1000
	})

export const useAdminUsers = (
	params: AdminUsersParams = {},
	options?: { enabled?: boolean }
) =>
	useQuery({
		queryKey: adminKeys.users(params),
		queryFn: () => adminApi.getUsers(params),
		enabled: options?.enabled ?? true,
		staleTime: 30 * 1000
	})

export const useAdminUser = (userId: number | undefined) =>
	useQuery({
		queryKey: adminKeys.user(userId ?? 0),
		queryFn: () => adminApi.getUser(userId!),
		enabled: Boolean(userId)
	})

export const useUpdateAdminUser = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: ({
			userId,
			payload
		}: {
			userId: number
			payload: AdminUserUpdate
		}) => adminApi.updateUser(userId, payload),
		onSuccess: data => {
			queryClient.setQueryData(adminKeys.user(data.id), data)
			queryClient.invalidateQueries({ queryKey: adminKeys.all })
		}
	})
}

export const useAdminSubscriptions = (params: AdminSubscriptionsParams = {}) =>
	useQuery({
		queryKey: adminKeys.subscriptions(params),
		queryFn: () => adminApi.getSubscriptions(params),
		staleTime: 30 * 1000
	})

export const useCreateSubscription = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: (payload: SubscriptionCreate) =>
			adminApi.createSubscription(payload),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: adminKeys.all })
		}
	})
}

export const useUpdateSubscription = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: ({
			subscriptionId,
			payload
		}: {
			subscriptionId: number
			payload: SubscriptionUpdate
		}) => adminApi.updateSubscription(subscriptionId, payload),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: adminKeys.all })
		}
	})
}

export const useExtendSubscription = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: ({
			subscriptionId,
			months
		}: {
			subscriptionId: number
			months: number
		}) => adminApi.extendSubscription(subscriptionId, months),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: adminKeys.all })
		}
	})
}

export const useDeleteSubscription = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: (subscriptionId: number) =>
			adminApi.deleteSubscription(subscriptionId),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: adminKeys.all })
		}
	})
}

export const useAdminPasswordResets = (
	params: AdminPasswordResetsParams = {}
) =>
	useQuery({
		queryKey: adminKeys.passwordResets(params),
		queryFn: () => adminApi.getPasswordResets(params),
		// Кезекті бір адам қарап тұрғанда басқа әкімшінің шешімі көрінуі үшін
		refetchInterval: 60 * 1000,
		staleTime: 15 * 1000
	})

export const useApprovePasswordReset = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: (requestId: number) => adminApi.approvePasswordReset(requestId),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: adminKeys.all })
		}
	})
}

export const useRejectPasswordReset = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: ({
			requestId,
			reason
		}: {
			requestId: number
			reason?: string
		}) => adminApi.rejectPasswordReset(requestId, reason),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: adminKeys.all })
		}
	})
}

export const useMaterialsStats = () =>
	useQuery({
		queryKey: adminKeys.materialsStats(),
		queryFn: () => adminApi.getMaterialsStats(),
		staleTime: 60 * 1000
	})

export const useMaterialIssues = (params: MaterialIssuesParams = {}) =>
	useQuery({
		queryKey: adminKeys.materialIssues(params),
		queryFn: () => adminApi.getMaterialIssues(params),
		staleTime: 30 * 1000
	})

export const useRescanMaterials = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: () => adminApi.rescanMaterials(),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: adminKeys.all })
		}
	})
}

export const useRecheckMaterial = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: (cardId: number) => adminApi.recheckMaterial(cardId),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: adminKeys.all })
		}
	})
}
