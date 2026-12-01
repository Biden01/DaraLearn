export interface PresentSessionOwnerDTO {
	show_code: string
	pairing_token: string
	presentation_id: number
	title: string
	slide_count: number
	current_slide: number
	expires_at: string
}

export interface PresentSessionPublicDTO {
	show_code: string
	title: string
	slide_count: number
	slide_urls: string[]
	current_slide: number
	expires_at: string
}

export type PresentRole = 'screen' | 'controller'

/** First frame a client sends. Credentials travel here, not in the URL. */
export type PresentHello =
	| { role: 'screen' }
	| { role: 'controller'; pairing_token: string }
	| { role: 'controller'; controller_key: string }
	| { role: 'controller' } // владелец показа: узнаётся по cookie сессии

export interface LaserState {
	x: number
	y: number
	on: boolean
}

export interface RoomState {
	slide: number
	slide_count: number
	screens: number
	controllers: number
}

export type PresentServerMessage =
	| { type: 'welcome'; role: PresentRole; controller_key?: string }
	| ({
			type: 'init'
			show_code: string
			title: string
			slide_urls: string[]
			laser: LaserState
	  } & RoomState)
	| ({ type: 'state' } & RoomState)
	| ({ type: 'laser' } & LaserState)
	| { type: 'pairing'; pairing_token: string }
	| { type: 'paired' }
	| { type: 'ended' }
	| { type: 'error'; code: string }
	| { type: 'pong' }

export type PresentClientMessage =
	| { type: 'next' }
	| { type: 'prev' }
	| { type: 'goto'; slide: number }
	| ({ type: 'laser' } & LaserState)
	| { type: 'request_pairing' }
