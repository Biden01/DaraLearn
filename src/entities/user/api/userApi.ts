import { apiClient } from '@/shared/api/apiClient'

export interface UserResponse {
	id: number
	iin: string | null
	name: string
	phone: string | null
	role?: string
	is_active: boolean
	is_verified: boolean
	is_admin: boolean
	is_superuser: boolean
	created_at: string
}

export const getCurrentUser = async (): Promise<UserResponse> => {
	const response = await apiClient.get<UserResponse>('/users/me')
	return response.data
}

interface UpdateUserData {
	name?: string
	phone?: string
}

export const updateUserProfile = async (
	data: UpdateUserData
): Promise<UserResponse> => {
	const response = await apiClient.put<UserResponse>('/users/me', data)
	return response.data
}
