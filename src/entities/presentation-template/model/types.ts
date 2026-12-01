export interface PresentationTemplateDTO {
	id: number
	name: string
	subject: string | null
	description: string | null
	/** Public /media/... PNG of a sample title slide; null if rendering failed */
	preview_url: string | null
}

export interface AdminPresentationTemplateDTO extends PresentationTemplateDTO {
	original_filename: string | null
	layout_count: number
	is_active: boolean
	sort_order: number
	created_at: string
}

export interface PresentationTemplateUpdate {
	name?: string
	subject?: string | null
	description?: string | null
	is_active?: boolean
	sort_order?: number
}
