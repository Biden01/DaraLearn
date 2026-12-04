import { apiClient } from '@/shared/api/apiClient'
import type {
	AdminPresentationTemplateDTO,
	PresentationTemplateDTO,
	PresentationTemplateUpdate
} from '../model/types'

const ADMIN = '/admin/presentation-templates'
// Rendering the preview runs LibreOffice: give uploads more than the default 10 s.
const UPLOAD_TIMEOUT = 120_000

export const presentationTemplateApi = {
	/** Active templates, for teachers (AI generator picker). */
	list: () =>
		apiClient
			.get<PresentationTemplateDTO[]>('/present/templates')
			.then(r => r.data),

	adminList: () =>
		apiClient.get<AdminPresentationTemplateDTO[]>(ADMIN).then(r => r.data),

	create: (payload: {
		file: File
		name: string
		subject?: string
		description?: string
	}) => {
		const form = new FormData()
		form.append('file', payload.file)
		form.append('name', payload.name)
		if (payload.subject) form.append('subject', payload.subject)
		if (payload.description) form.append('description', payload.description)
		return apiClient
			.post<AdminPresentationTemplateDTO>(ADMIN, form, {
				headers: { 'Content-Type': 'multipart/form-data' },
				timeout: UPLOAD_TIMEOUT
			})
			.then(r => r.data)
	},

	update: (id: number, payload: PresentationTemplateUpdate) =>
		apiClient
			.patch<AdminPresentationTemplateDTO>(`${ADMIN}/${id}`, payload)
			.then(r => r.data),

	replaceFile: (id: number, file: File) => {
		const form = new FormData()
		form.append('file', file)
		return apiClient
			.post<AdminPresentationTemplateDTO>(`${ADMIN}/${id}/file`, form, {
				headers: { 'Content-Type': 'multipart/form-data' },
				timeout: UPLOAD_TIMEOUT
			})
			.then(r => r.data)
	},

	rerenderPreview: (id: number) =>
		apiClient
			.post<AdminPresentationTemplateDTO>(`${ADMIN}/${id}/preview`, null, {
				timeout: UPLOAD_TIMEOUT
			})
			.then(r => r.data),

	/** Downloads the source .pptx through the authenticated client. */
	download: async (id: number, filename: string) => {
		const r = await apiClient.get<Blob>(`${ADMIN}/${id}/file`, {
			responseType: 'blob',
			timeout: UPLOAD_TIMEOUT
		})
		const url = URL.createObjectURL(r.data)
		const a = document.createElement('a')
		a.href = url
		a.download = filename
		a.click()
		URL.revokeObjectURL(url)
	},

	remove: (id: number) => apiClient.delete(`${ADMIN}/${id}`)
}
