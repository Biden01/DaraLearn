import {
	presentPaths,
	usePresentSocket,
	type PresentHello,
	type PresentServerMessage
} from '@/entities/present-session'
import { clsx } from 'clsx'
import { ChevronLeft, ChevronRight, MonitorSmartphone, Presentation } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import s from './PresentControlPage.module.scss'

import { t, tr } from '@/shared/i18n'
const CLOSE_TEXT: Record<string, string> = {
	forbidden:
		tr('Бұл QR-код ескірген. Тақтадағы экранда «Q» басып, жаңа кодты сканерлеңіз.', 'Этот QR-код устарел. Нажмите «Q» на экране в классе и отсканируйте новый код.'),
	not_found: t('Көрсетілім табылмады немесе оның уақыты бітті.'),
	ended: t('Көрсетілім аяқталды.'),
	rate_limited: t('Тым көп әрекет. Біраздан кейін қайталаңыз.'),
	bad_request: t('Байланыс қатесі. Бетті жаңартып көріңіз.')
}

// How far the dot travels for a finger moving across the whole touchpad,
// as a fraction of the slide. >1 so one swipe can cross the slide.
const LASER_SPEED = 1.6
// Max laser frames sent per second; the screen animates between them.
const LASER_FPS = 30

const keyStorage = (showCode: string) => `present-controller:${showCode}`

const readKey = (showCode: string) => {
	try {
		return localStorage.getItem(keyStorage(showCode))
	} catch {
		return null
	}
}

const writeKey = (showCode: string, key: string | null) => {
	try {
		if (key) localStorage.setItem(keyStorage(showCode), key)
		else localStorage.removeItem(keyStorage(showCode))
	} catch {
		// Private mode: the phone just needs a new QR after a reload.
	}
}

type Mode = 'slides' | 'laser'

/**
 * The teacher's phone remote: open (no login), reached by scanning the QR on
 * the classroom screen. The one-time pairing token in the URL is traded for a
 * controller key kept in localStorage, so a reload or a locked screen
 * reconnects without scanning again.
 */
export const PresentControlPage = () => {
	const { showCode = '', pairingToken = '' } = useParams()
	const [title, setTitle] = useState('')
	const [slides, setSlides] = useState<string[]>([])
	const [slide, setSlide] = useState(0)
	const [screens, setScreens] = useState(0)
	const [mode, setMode] = useState<Mode>('slides')
	const [laserOn, setLaserOn] = useState(false)

	// Which credential the next (re)connect uses. A stored key wins; if the
	// server rejects it, we fall back once to the URL's pairing token.
	const usedTokenRef = useRef(false)
	const [attemptKey, setAttemptKey] = useState(0)

	const getHello = useCallback((): PresentHello | null => {
		const key = readKey(showCode)
		if (key) return { role: 'controller', controller_key: key }
		if (pairingToken && !usedTokenRef.current) {
			usedTokenRef.current = true
			return { role: 'controller', pairing_token: pairingToken }
		}
		return null
	}, [showCode, pairingToken])

	const onMessage = useCallback(
		(m: PresentServerMessage) => {
			switch (m.type) {
				case 'welcome':
					if (m.controller_key) writeKey(showCode, m.controller_key)
					break
				case 'init':
					setTitle(m.title)
					setSlides(m.slide_urls)
					setSlide(m.slide)
					setScreens(m.screens)
					break
				case 'state':
					setSlide(prev => {
						if (prev !== m.slide) navigator.vibrate?.(8)
						return m.slide
					})
					setScreens(m.screens)
					break
				case 'ended':
					writeKey(showCode, null)
					break
			}
		},
		[showCode]
	)

	const { status, closeReason, send } = usePresentSocket({
		showCode,
		getHello,
		onMessage,
		retryKey: attemptKey
	})

	// A stale stored key (show restarted on another phone, storage restored
	// from a backup...) gets "forbidden": drop it and try the QR token once.
	useEffect(() => {
		if (
			status === 'closed' &&
			closeReason === 'forbidden' &&
			readKey(showCode) &&
			pairingToken &&
			!usedTokenRef.current
		) {
			writeKey(showCode, null)
			setAttemptKey(k => k + 1)
		}
	}, [status, closeReason, showCode, pairingToken])

	// Keep the phone awake during the lesson: a locked phone drops its socket.
	useEffect(() => {
		let lock: WakeLockSentinel | null = null
		const acquire = async () => {
			try {
				lock = (await navigator.wakeLock?.request('screen')) ?? null
			} catch {
				lock = null
			}
		}
		const onVisible = () => {
			if (document.visibilityState === 'visible') void acquire()
		}
		void acquire()
		document.addEventListener('visibilitychange', onVisible)
		return () => {
			document.removeEventListener('visibilitychange', onVisible)
			void lock?.release()
		}
	}, [])

	useEffect(() => {
		document.title = tr('Пульт — DaraUstaz', 'Пульт — DaraUstaz')
	}, [])

	// ---------------- touchpad laser ----------------
	const padRef = useRef<HTMLDivElement>(null)
	const pos = useRef({ x: 0.5, y: 0.5 })
	const last = useRef<{ id: number; x: number; y: number } | null>(null)
	const pending = useRef<{ on: boolean } | null>(null)
	const lastSent = useRef(0)
	const frame = useRef<number | undefined>(undefined)

	const flushLaser = useCallback(() => {
		frame.current = undefined
		if (!pending.current) return
		const now = performance.now()
		if (now - lastSent.current < 1000 / LASER_FPS) {
			frame.current = requestAnimationFrame(flushLaser)
			return
		}
		lastSent.current = now
		send({ type: 'laser', ...pos.current, on: pending.current.on })
		pending.current = null
	}, [send])

	const queueLaser = useCallback(
		(on: boolean, immediate = false) => {
			pending.current = { on }
			if (immediate) {
				if (frame.current) cancelAnimationFrame(frame.current)
				lastSent.current = 0
				flushLaser()
			} else if (!frame.current) {
				frame.current = requestAnimationFrame(flushLaser)
			}
		},
		[flushLaser]
	)

	useEffect(
		() => () => {
			if (frame.current) cancelAnimationFrame(frame.current)
		},
		[]
	)

	const onPadDown = (e: React.PointerEvent<HTMLDivElement>) => {
		if (last.current) return // one finger drives the dot
		e.currentTarget.setPointerCapture(e.pointerId)
		last.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
		setLaserOn(true)
		queueLaser(true, true)
	}

	const onPadMove = (e: React.PointerEvent<HTMLDivElement>) => {
		const prev = last.current
		const pad = padRef.current
		if (!prev || prev.id !== e.pointerId || !pad) return
		const rect = pad.getBoundingClientRect()
		const dx = ((e.clientX - prev.x) / rect.width) * LASER_SPEED
		const dy = ((e.clientY - prev.y) / rect.height) * LASER_SPEED
		last.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
		pos.current = {
			x: Math.min(1, Math.max(0, pos.current.x + dx)),
			y: Math.min(1, Math.max(0, pos.current.y + dy))
		}
		queueLaser(true)
	}

	const onPadUp = (e: React.PointerEvent<HTMLDivElement>) => {
		if (last.current?.id !== e.pointerId) return
		last.current = null
		setLaserOn(false)
		queueLaser(false, true)
	}

	const switchMode = (next: Mode) => {
		if (next === mode) return
		if (laserOn) {
			last.current = null
			setLaserOn(false)
			queueLaser(false, true)
		}
		setMode(next)
	}

	// ---------------- render ----------------
	if (status === 'closed') {
		return (
			<div className={s.message}>
				<Presentation size={40} />
				<p>{CLOSE_TEXT[closeReason ?? 'bad_request']}</p>
			</div>
		)
	}

	const connected = status === 'open'
	const count = slides.length
	const current = slides[slide]

	return (
		<div className={s.page}>
			<header className={s.header}>
				<span className={s.title}>{title || t('Пульт')}</span>
				<span className={clsx(s.dot, connected ? s.dotOn : s.dotOff)} />
			</header>

			{connected && screens === 0 && (
				<div className={s.hint}>
					<MonitorSmartphone size={20} />
					<span>
						{t('Сынып компьютерінде')} <b>{window.location.host}{presentPaths.join()}</b>{' '}
						{t('ашып, кодты енгізіңіз:')} <b className={s.hintCode}>{showCode}</b>
					</span>
				</div>
			)}

			{!connected && <div className={s.reconnecting}>{t('Қосылуда…')}</div>}

			<div className={s.tabs}>
				<button
					type="button"
					className={clsx(s.tab, mode === 'slides' && s.tabActive)}
					onClick={() => switchMode('slides')}
				>
					{t('Слайдтар')}
				</button>
				<button
					type="button"
					className={clsx(s.tab, mode === 'laser' && s.tabActive)}
					onClick={() => switchMode('laser')}
				>
					{t('Лазер')}
				</button>
			</div>

			{mode === 'slides' ? (
				<div className={s.preview}>
					{current ? (
						<img
							src={current}
							alt={tr(`${slide + 1}-слайд`, `Слайд ${slide + 1}`)}
							draggable={false}
						/>
					) : (
						<span className={s.previewEmpty}>…</span>
					)}
				</div>
			) : (
				<div
					ref={padRef}
					className={clsx(s.pad, laserOn && s.padActive)}
					onPointerDown={onPadDown}
					onPointerMove={onPadMove}
					onPointerUp={onPadUp}
					onPointerCancel={onPadUp}
				>
					<span className={s.padHint}>
						{laserOn
							? t('Саусақты жылжытыңыз')
							: t('Лазерді көрсету үшін осында басып тұрыңыз')}
					</span>
				</div>
			)}

			<div className={s.counter}>{count ? `${slide + 1} / ${count}` : ''}</div>

			<div className={s.nav}>
				<button
					type="button"
					className={s.navButton}
					disabled={!connected || slide <= 0}
					onClick={() => send({ type: 'prev' })}
					aria-label={t('Алдыңғы слайд')}
				>
					<ChevronLeft size={40} />
				</button>
				<button
					type="button"
					className={clsx(s.navButton, s.navNext)}
					disabled={!connected || slide >= count - 1}
					onClick={() => send({ type: 'next' })}
					aria-label={t('Келесі слайд')}
				>
					<ChevronRight size={40} />
				</button>
			</div>
		</div>
	)
}

export default PresentControlPage
