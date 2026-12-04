import { apiClient } from '@/shared/api/apiClient'
import type { PresentSessionOwnerDTO, PresentSessionPublicDTO } from '../model/types'

export const presentSessionApi = {
	/** Teacher (JWT): start a classroom show of a ready presentation. */
	create: (presentationId: number) =>
		apiClient
			.post<PresentSessionOwnerDTO>('/present/sessions', {
				presentation_id: presentationId
			})
			.then(r => r.data),

	/** Public: check a show code typed on the classroom computer. */
	getPublic: (showCode: string) =>
		apiClient
			.get<PresentSessionPublicDTO>(
				`/present/sessions/${encodeURIComponent(showCode)}`
			)
			.then(r => r.data),

	/** Teacher (JWT): end the show; every screen and phone disconnects. */
	end: (showCode: string) =>
		apiClient.post(`/present/sessions/${encodeURIComponent(showCode)}/end`)
}

/** Same normalisation as the backend: "Aq Borik 27" -> "aq-borik-27". */
export const normalizeShowCode = (raw: string): string | null => {
	const code = raw
		.trim()
		.toLowerCase()
		.split(/[\s_.-]+/)
		.filter(Boolean)
		.join('-')
	return /^[a-z]+-[a-z]+-[1-9][0-9]$/.test(code) ? code : null
}

/** Paths of the open (no login) Present-mode pages. */
export const presentPaths = {
	join: () => '/present/join',
	show: (showCode: string) => `/present/show/${showCode}`,
	control: (showCode: string, pairingToken: string) =>
		`/present/control/${showCode}/${pairingToken}`
}
