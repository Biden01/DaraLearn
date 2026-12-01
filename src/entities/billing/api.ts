import { apiClient } from '@/shared/api/apiClient'

export interface BillingConfig {
	price_per_month: number
	currency: string
	options: { months: number; amount: number }[]
	provider: string
	kaspi_pay_link: string
	kaspi_phone: string
	kaspi_recipient: string
	enforcement: boolean
}

export interface SubscriptionStatus {
	is_active: boolean
	end_date: string | null
	days_left: number
}

export interface Payment {
	id: number
	months: number
	amount: number
	currency: string
	status: 'pending' | 'awaiting_confirmation' | 'paid' | 'rejected' | 'cancelled'
	provider: string
	reference: string
	note: string | null
	created_at: string
	claimed_at: string | null
	paid_at: string | null
}

export interface AdminPayment extends Payment {
	user_id: number
	user_name: string
	user_phone: string
}

export const billingApi = {
	config: () => apiClient.get<BillingConfig>('/billing/config').then(r => r.data),
	me: () => apiClient.get<SubscriptionStatus>('/billing/me').then(r => r.data),
	payments: () => apiClient.get<Payment[]>('/billing/payments').then(r => r.data),
	create: (months: number) =>
		apiClient.post<Payment>('/billing/payments', { months }).then(r => r.data),
	claim: (id: number, note?: string) =>
		apiClient
			.post<Payment>(`/billing/payments/${id}/claim`, { note })
			.then(r => r.data),
	cancel: (id: number) =>
		apiClient.post<Payment>(`/billing/payments/${id}/cancel`).then(r => r.data),
	adminList: (status?: string) =>
		apiClient
			.get<{ items: AdminPayment[]; total: number }>('/billing/admin/payments', {
				params: { status, limit: 100 }
			})
			.then(r => r.data),
	adminConfirm: (id: number) =>
		apiClient.post<Payment>(`/billing/admin/payments/${id}/confirm`).then(r => r.data),
	adminReject: (id: number, note?: string) =>
		apiClient
			.post<Payment>(`/billing/admin/payments/${id}/reject`, { note })
			.then(r => r.data)
}
