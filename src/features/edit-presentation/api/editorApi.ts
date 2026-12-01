import type { PresentationDTO } from '@/entities/presentation'
import { apiClient } from '@/shared/api/apiClient'
import type { DraftSlide, PresentationDraftDTO } from '../model/types'

const base = (id: number) => `/present/presentations/${id}`

export const editorApi = {
	getDraft: (id: number) => apiClient.get<PresentationDraftDTO>(`${base(id)}/draft`).then(r => r.data),

	saveDraft: (id: number, body: { template_id: number | null; title?: string; slides: DraftSlide[] }) =>
		apiClient.put<PresentationDTO>(`${base(id)}/draft`, body, { timeout: 120_000 }).then(r => r.data),

	rewriteSlide: (id: number, slide: DraftSlide, instruction: string) =>
		apiClient
			.post<{ slide: DraftSlide }>(`${base(id)}/slides/rewrite`, { slide, instruction }, { timeout: 120_000 })
			.then(r => r.data.slide),

	download: async (id: number, title: string) => {
		const r = await apiClient.get<Blob>(`${base(id)}/file`, { responseType: 'blob', timeout: 120_000 })
		const url = URL.createObjectURL(r.data)
		const a = document.createElement('a')
		a.href = url
		a.download = `${title.replace(/[^\p{L}\p{N}\- ]/gu, '').trim().replace(/\s+/g, '_') || 'presentation'}.pptx`
		a.click()
		URL.revokeObjectURL(url)
	}
}
