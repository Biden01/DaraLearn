export type SlideType = 'title' | 'content' | 'two_column'

export interface DraftSlide {
	type: SlideType
	title: string
	subtitle?: string
	content?: string[]
	left_content?: string[]
	right_content?: string[]
}

export interface PresentationDraftDTO {
	presentation_id: number
	title: string
	template_id: number | null
	subject: string | null
	grade: string | null
	status: 'processing' | 'ready' | 'failed'
	slides: DraftSlide[]
}
