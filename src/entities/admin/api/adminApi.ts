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

	password_resets_pending: number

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

export type PasswordResetStatus =
	| 'pending'
	| 'approved'
	| 'rejected'
	| 'completed'

export interface AdminPasswordResetItem {
	id: number
	user_id: number
	user_name: string | null
	user_phone: string | null
	iin: string
	status: PasswordResetStatus
	created_at: string
	review_due_at: string | null
	decided_at: string | null
	used_at: string | null
	is_overdue: boolean
	has_document: boolean
}

export interface AdminPasswordResetsParams {
	status?: PasswordResetStatus
	search?: string
	skip?: number
	limit?: number
}

export type MaterialIssueKind = 'file_missing' | 'no_content'

export interface MaterialIssueItem {
	card_id: number
	issue: MaterialIssueKind
	detail: string | null
	name: string
	window_id: number | null
	window_name: string | null
	grade: number | null
	subjects: string[]
	created_at: string
}

export interface MaterialWindowCount {
	window_id: number | null
	window_name: string | null
	count: number
}

export interface MaterialHealthStats {
	total_cards: number
	healthy: number
	broken: number
	file_missing: number
	no_content: number
	by_window: MaterialWindowCount[]
}

export interface MaterialRescanResult {
	checked: number
	healthy: number
	total_issues: number
	file_missing: number
	no_content: number
}

export interface MaterialIssuesParams {
	issue?: MaterialIssueKind
	window_id?: number
	subject_id?: number
	search?: string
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
	},

	getPasswordResets: async (
		params: AdminPasswordResetsParams = {}
	): Promise<Paginated<AdminPasswordResetItem>> => {
		const { data } = await apiClient.get<Paginated<AdminPasswordResetItem>>(
			'/admin/password-resets',
			{ params: clean(params) }
		)
		return data
	},

	approvePasswordReset: async (
		requestId: number
	): Promise<AdminPasswordResetItem> => {
		const { data } = await apiClient.post<AdminPasswordResetItem>(
			`/admin/password-resets/${requestId}/approve`
		)
		return data
	},

	rejectPasswordReset: async (
		requestId: number,
		reason?: string
	): Promise<AdminPasswordResetItem> => {
		const { data } = await apiClient.post<AdminPasswordResetItem>(
			`/admin/password-resets/${requestId}/reject`,
			{ reason: reason || null }
		)
		return data
	},

	getMaterialsStats: async (): Promise<MaterialHealthStats> => {
		const { data } = await apiClient.get<MaterialHealthStats>(
			'/admin/materials/stats'
		)
		return data
	},

	getMaterialIssues: async (
		params: MaterialIssuesParams = {}
	): Promise<Paginated<MaterialIssueItem>> => {
		const { data } = await apiClient.get<Paginated<MaterialIssueItem>>(
			'/admin/materials/issues',
			{ params: clean(params) }
		)
		return data
	},

	/** Барлық карточканың файлын қайта тексереді (ұзағырақ сұрау) */
	rescanMaterials: async (): Promise<MaterialRescanResult> => {
		const { data } = await apiClient.post<MaterialRescanResult>(
			'/admin/materials/rescan',
			undefined,
			{ timeout: 120_000 }
		)
		return data
	},

	recheckMaterial: async (
		cardId: number
	): Promise<{ card_id: number; healthy: boolean }> => {
		const { data } = await apiClient.post<{ card_id: number; healthy: boolean }>(
			`/admin/materials/issues/${cardId}/recheck`
		)
		return data
	},

	/**
	 * Құжат тек авторизациямен берілетіндіктен, жай сілтемемен ашылмайды:
	 * файлды blob ретінде алып, уақытша URL жасаймыз.
	 */
	openPasswordResetDocument: async (requestId: number): Promise<void> => {
		const { data } = await apiClient.get<Blob>(
			`/admin/password-resets/${requestId}/document`,
			{ responseType: 'blob' }
		)
		const url = URL.createObjectURL(data)
		window.open(url, '_blank', 'noopener')
		// Браузер файлды оқып үлгерсін, сосын сілтемені босатамыз
		setTimeout(() => URL.revokeObjectURL(url), 60_000)
	}
}
