import { apiClient } from '@/shared/api/apiClient'

// ---------------------------------------------------------------- types
export interface DailyPoint {
	day: string
	count: number
}

export interface NamedCount {
	id: number | null
	name: string
	count: number
}

export interface AdminStats {
	users_total: number
	users_active: number
	users_verified: number
	users_admins: number
	users_new_today: number
	users_new_7d: number
	users_new_30d: number

	subscriptions_total: number
	subscriptions_active: number
	subscriptions_expiring_7d: number
	subscriptions_expired: number
	users_with_active_subscription: number

	content: {
		cards: number
		qmj: number
		tests: number
	}
	registrations_daily: DailyPoint[]
	subscriptions_by_subject: NamedCount[]
}

export interface AdminUserListItem {
	id: number
	iin: string
	name: string
	phone: string
	is_active: boolean
	is_verified: boolean
	is_admin: boolean
	is_superuser: boolean
	created_at: string
	subscriptions_total: number
	subscriptions_active: number
	subscription_end_date: string | null
}

export interface AdminSubscriptionItem {
	id: number
	user_id: number
	user_name: string | null
	user_phone: string | null
	user_iin: string | null
	subject_id: number
	subject_name: string | null
	institution_type_id: number
	institution_type_name: string | null
	end_date: string
	is_active: boolean
	days_left: number
	created_at: string | null
}

export interface AdminUserActivity {
	cards: number
	qmj: number
	tests: number
	materials: number
	chats: number
}

export interface AdminUserDetail extends AdminUserListItem {
	updated_at: string | null
	terms_accepted_at: string | null
	terms_version: string | null
	activity: AdminUserActivity
	subscriptions: AdminSubscriptionItem[]
}

export interface Paginated<T> {
	items: T[]
	total: number
	skip: number
	limit: number
}

export type UserStatusFilter =
	| 'active'
	| 'blocked'
	| 'verified'
	| 'unverified'
	| 'admin'

export type UserSubscriptionFilter = 'active' | 'expired' | 'none'

export type UserSort =
	| 'created_desc'
	| 'created_asc'
	| 'name_asc'
	| 'name_desc'

export interface AdminUsersParams {
	search?: string
	status?: UserStatusFilter
	subscription?: UserSubscriptionFilter
	sort?: UserSort
	skip?: number
	limit?: number
}

export type SubscriptionStatusFilter = 'active' | 'expiring' | 'expired'

export interface AdminSubscriptionsParams {
	search?: string
	status?: SubscriptionStatusFilter
	subject_id?: number
	user_id?: number
	skip?: number
	limit?: number
}

export interface AdminUserUpdate {
	is_active?: boolean
	is_verified?: boolean
	is_admin?: boolean
}

export interface SubscriptionCreate {
	user_id: number
	subject_id: number
	institution_type_id: number
	end_date: string
}

export interface SubscriptionUpdate {
	end_date?: string
	subject_id?: number
	institution_type_id?: number
}

// ---------------------------------------------------------------- requests
const clean = <T extends object>(params: T): Record<string, unknown> =>
	Object.fromEntries(
		Object.entries(params).filter(
			([, value]) => value !== undefined && value !== '' && value !== null
		)
	)

export const adminApi = {
	getStats: async (days = 30): Promise<AdminStats> => {
		const { data } = await apiClient.get<AdminStats>('/admin/stats', {
			params: { days }
		})
		return data
	},

	getUsers: async (
		params: AdminUsersParams = {}
	): Promise<Paginated<AdminUserListItem>> => {
		const { data } = await apiClient.get<Paginated<AdminUserListItem>>(
			'/admin/users',
			{ params: clean(params) }
		)
		return data
	},

	getUser: async (userId: number): Promise<AdminUserDetail> => {
		const { data } = await apiClient.get<AdminUserDetail>(
			`/admin/users/${userId}`
		)
		return data
	},

	updateUser: async (
		userId: number,
		payload: AdminUserUpdate
	): Promise<AdminUserDetail> => {
		const { data } = await apiClient.patch<AdminUserDetail>(
			`/admin/users/${userId}`,
			payload
		)
		return data
	},

	getSubscriptions: async (
		params: AdminSubscriptionsParams = {}
	): Promise<Paginated<AdminSubscriptionItem>> => {
		const { data } = await apiClient.get<Paginated<AdminSubscriptionItem>>(
			'/admin/subscriptions',
			{ params: clean(params) }
		)
		return data
	},

	createSubscription: async (
		payload: SubscriptionCreate
	): Promise<AdminSubscriptionItem> => {
		const { data } = await apiClient.post<AdminSubscriptionItem>(
			'/admin/subscriptions',
			payload
		)
		return data
	},

	updateSubscription: async (
		subscriptionId: number,
		payload: SubscriptionUpdate
	): Promise<AdminSubscriptionItem> => {
		const { data } = await apiClient.patch<AdminSubscriptionItem>(
			`/admin/subscriptions/${subscriptionId}`,
			payload
		)
		return data
	},

	extendSubscription: async (
		subscriptionId: number,
		months: number
	): Promise<AdminSubscriptionItem> => {
		const { data } = await apiClient.post<AdminSubscriptionItem>(
			`/admin/subscriptions/${subscriptionId}/extend`,
			{ months }
		)
		return data
	},

	deleteSubscription: async (subscriptionId: number): Promise<void> => {
		await apiClient.delete(`/admin/subscriptions/${subscriptionId}`)
	}
}
