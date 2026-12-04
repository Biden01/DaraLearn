import { apiClient } from '@/shared/api/apiClient'
import { useCallback, useEffect, useRef, useState } from 'react'
import type {
	PresentClientMessage,
	PresentHello,
	PresentServerMessage
} from '../model/types'

export type PresentSocketStatus =
	| 'connecting'
	| 'open'
	| 'reconnecting'
	/** Closed for good: see `closeReason`. No more reconnects. */
	| 'closed'

export type PresentCloseReason =
	| 'not_found'
	| 'forbidden'
	| 'ended'
	| 'rate_limited'
	| 'bad_request'

// Close codes the server uses when retrying can't help.
const TERMINAL_CLOSE: Record<number, PresentCloseReason> = {
	4400: 'bad_request',
	4403: 'forbidden',
	4404: 'not_found',
	4410: 'ended',
	4429: 'rate_limited'
}

const PING_INTERVAL_MS = 25_000
const MAX_BACKOFF_MS = 10_000

/** ws(s)://host/api/v1/present/ws/{code}, derived from the REST base URL so it
 * follows whatever VITE_API_URL the build used (relative "/api/v1" in prod). */
const socketUrl = (showCode: string) => {
	const base = new URL(
		apiClient.defaults.baseURL || '/api/v1',
		window.location.href
	)
	base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
	base.pathname = `${base.pathname.replace(/\/$/, '')}/present/ws/${encodeURIComponent(showCode)}`
	return base.toString()
}

interface Options {
	showCode: string | undefined
	/** Called on every (re)connect, so a phone can switch from its one-time
	 * pairing token to the controller key it received. null = don't connect. */
	getHello: () => PresentHello | null
	onMessage: (message: PresentServerMessage) => void
	enabled?: boolean
	/** Change it to drop a closed socket and start over. */
	retryKey?: number
}

/**
 * One WebSocket to a classroom show, kept alive across screen locks and
 * network blips: reconnects with backoff, immediately when the tab becomes
 * visible again or the device comes back online.
 */
export const usePresentSocket = ({
	showCode,
	getHello,
	onMessage,
	enabled = true,
	retryKey = 0
}: Options) => {
	const [status, setStatus] = useState<PresentSocketStatus>('connecting')
	const [closeReason, setCloseReason] = useState<PresentCloseReason | null>(
		null
	)
	const wsRef = useRef<WebSocket | null>(null)
	const helloRef = useRef(getHello)
	const messageRef = useRef(onMessage)
	helloRef.current = getHello
	messageRef.current = onMessage

	useEffect(() => {
		if (!enabled || !showCode) return

		let stopped = false
		let attempt = 0
		let retryTimer: ReturnType<typeof setTimeout> | undefined
		let pingTimer: ReturnType<typeof setInterval> | undefined

		const scheduleReconnect = () => {
			if (stopped) return
			setStatus('reconnecting')
			const delay = Math.min(MAX_BACKOFF_MS, 500 * 2 ** attempt)
			attempt += 1
			clearTimeout(retryTimer)
			retryTimer = setTimeout(connect, delay)
		}

		const connect = () => {
			if (stopped) return
			const hello = helloRef.current()
			if (!hello) {
				setStatus('closed')
				setCloseReason('forbidden')
				return
			}
			clearTimeout(retryTimer)
			const ws = new WebSocket(socketUrl(showCode))
			wsRef.current = ws

			ws.onopen = () => {
				ws.send(JSON.stringify({ type: 'hello', ...hello }))
			}
			ws.onmessage = event => {
				let message: PresentServerMessage
				try {
					message = JSON.parse(event.data)
				} catch {
					return
				}
				if (message.type === 'welcome') {
					attempt = 0
					setStatus('open')
					clearInterval(pingTimer)
					pingTimer = setInterval(() => {
						if (ws.readyState === WebSocket.OPEN) {
							ws.send(JSON.stringify({ type: 'ping' }))
						}
					}, PING_INTERVAL_MS)
				}
				messageRef.current(message)
			}
			ws.onclose = event => {
				clearInterval(pingTimer)
				if (wsRef.current === ws) wsRef.current = null
				if (stopped) return
				const terminal = TERMINAL_CLOSE[event.code]
				if (terminal) {
					stopped = true
					setStatus('closed')
					setCloseReason(terminal)
					return
				}
				scheduleReconnect()
			}
		}

		// A locked phone or a sleeping laptop silently loses its socket; don't
		// make the teacher wait out the backoff when they come back.
		const reconnectNow = () => {
			if (stopped) return
			const ws = wsRef.current
			if (!ws || ws.readyState === WebSocket.CLOSED) {
				attempt = 0
				connect()
			}
		}
		const onVisibility = () => {
			if (document.visibilityState === 'visible') reconnectNow()
		}

		setStatus('connecting')
		setCloseReason(null)
		connect()
		window.addEventListener('online', reconnectNow)
		document.addEventListener('visibilitychange', onVisibility)

		return () => {
			stopped = true
			clearTimeout(retryTimer)
			clearInterval(pingTimer)
			window.removeEventListener('online', reconnectNow)
			document.removeEventListener('visibilitychange', onVisibility)
			const ws = wsRef.current
			wsRef.current = null
			ws?.close(1000)
		}
	}, [showCode, enabled, retryKey])

	const send = useCallback((message: PresentClientMessage) => {
		const ws = wsRef.current
		if (ws && ws.readyState === WebSocket.OPEN) {
			ws.send(JSON.stringify(message))
			return true
		}
		return false
	}, [])

	return { status, closeReason, send }
}
