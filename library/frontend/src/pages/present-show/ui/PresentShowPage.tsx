import {
	presentPaths,
	usePresentSocket,
	type LaserState,
	type PresentServerMessage
} from '@/entities/present-session'
import { clsx } from 'clsx'
import { Maximize, Minimize, QrCode, Smartphone } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import s from './PresentShowPage.module.scss'

import { t, tr } from '@/shared/i18n'
const CLOSE_TEXT: Record<string, string> = {
	not_found: t('Мұндай көрсетілім табылмады немесе оның уақыты бітті.'),
	ended: t('Көрсетілім аяқталды.'),
	rate_limited: t('Тым көп қате код енгізілді. Біраздан кейін қайталаңыз.'),
	bad_request: t('Байланыс қатесі. Бетті жаңартып көріңіз.'),
	forbidden: t('Қолжетімділік жоқ.')
}

const CONTROLS_HIDE_MS = 2500

/**
 * The classroom screen: open (no login), joined by show code. Renders the
 * current slide fullscreen, the teacher's laser dot, and a pairing QR code
 * until a phone takes control.
 */
export const PresentShowPage = () => {
	const { showCode = '' } = useParams()
	const [title, setTitle] = useState('')
	const [slides, setSlides] = useState<string[]>([])
	const [slide, setSlide] = useState(0)
	const [controllers, setControllers] = useState(0)
	const [laser, setLaser] = useState<LaserState>({ x: 0.5, y: 0.5, on: false })
	const [pairingToken, setPairingToken] = useState<string | null>(null)
	const [showQr, setShowQr] = useState(false)
	const [controlsVisible, setControlsVisible] = useState(true)
	const [isFullscreen, setIsFullscreen] = useState(false)
	const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

	const onMessage = useCallback((m: PresentServerMessage) => {
		switch (m.type) {
			case 'init':
				setTitle(m.title)
				setSlides(m.slide_urls)
				setSlide(m.slide)
				setControllers(m.controllers)
				setLaser(m.laser)
				break
			case 'state':
				setSlide(m.slide)
				setControllers(m.controllers)
				break
			case 'laser':
				setLaser({ x: m.x, y: m.y, on: m.on })
				break
			case 'pairing':
				setPairingToken(m.pairing_token)
				setShowQr(true)
				break
			case 'paired':
				setShowQr(false)
				setPairingToken(null)
				break
		}
	}, [])

	const { status, closeReason, send } = usePresentSocket({
		showCode,
		getHello: () => ({ role: 'screen' }),
		onMessage
	})

	const toggleFullscreen = useCallback(() => {
		if (document.fullscreenElement) {
			void document.exitFullscreen()
		} else {
			void document.documentElement.requestFullscreen?.().catch(() => {})
		}
	}, [])

	const requestQr = useCallback(() => {
		if (showQr) {
			setShowQr(false)
		} else {
			send({ type: 'request_pairing' })
		}
	}, [send, showQr])

	// The classroom computer's own keyboard / presenter clicker works too.
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.altKey || e.ctrlKey || e.metaKey) return
			switch (e.key) {
				case 'ArrowRight':
				case 'ArrowDown':
				case 'PageDown':
				case ' ':
				case 'Enter':
					e.preventDefault()
					send({ type: 'next' })
					break
				case 'ArrowLeft':
				case 'ArrowUp':
				case 'PageUp':
				case 'Backspace':
					e.preventDefault()
					send({ type: 'prev' })
					break
				case 'Home':
					send({ type: 'goto', slide: 0 })
					break
				case 'End':
					send({ type: 'goto', slide: Math.max(0, slides.length - 1) })
					break
				case 'f':
				case 'F':
					toggleFullscreen()
					break
				case 'q':
				case 'Q':
					requestQr()
					break
			}
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [send, slides.length, toggleFullscreen, requestQr])

	useEffect(() => {
		const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
		document.addEventListener('fullscreenchange', onChange)
		return () => document.removeEventListener('fullscreenchange', onChange)
	}, [])

	// Controls fade out so nothing but the slide is on the projector.
	const pokeControls = useCallback(() => {
		setControlsVisible(true)
		clearTimeout(hideTimer.current)
		hideTimer.current = setTimeout(() => setControlsVisible(false), CONTROLS_HIDE_MS)
	}, [])
	useEffect(() => {
		pokeControls()
		return () => clearTimeout(hideTimer.current)
	}, [pokeControls])

	// Preload the neighbours so a slide change never shows a blank frame.
	useEffect(() => {
		for (const i of [slide + 1, slide + 2, slide - 1]) {
			if (slides[i]) {
				const img = new Image()
				img.src = slides[i]
			}
		}
	}, [slide, slides])

	useEffect(() => {
		document.title = title ? `${title} — DaraUstaz` : t('Көрсетілім — DaraUstaz')
	}, [title])

	if (status === 'closed') {
		return (
			<div className={s.message}>
				<p>{CLOSE_TEXT[closeReason ?? 'bad_request']}</p>
				<Link
					className={s.messageLink}
					to={presentPaths.join()}
				>
					{t('Басқа код енгізу')}
				</Link>
			</div>
		)
	}

	const controlUrl = pairingToken
		? `${window.location.origin}${presentPaths.control(showCode, pairingToken)}`
		: null
	const current = slides[slide]

	return (
		<div
			className={clsx(s.page, !controlsVisible && s.idle)}
			onMouseMove={pokeControls}
		>
			{current ? (
				<div className={s.stage}>
					<img
						key={current}
						className={s.slide}
						src={current}
						alt={tr(`${slide + 1}-слайд`, `Слайд ${slide + 1}`)}
						draggable={false}
					/>
					{laser.on && (
						<span
							className={s.laser}
							style={{ left: `${laser.x * 100}%`, top: `${laser.y * 100}%` }}
						/>
					)}
				</div>
			) : (
				<div className={s.message}>
					<p>{status === 'open' ? t('Слайдтар жүктелуде…') : t('Қосылуда…')}</p>
				</div>
			)}

			{showQr && controlUrl && (
				<div className={s.pairing}>
					<div className={s.qr}>
						<QRCodeSVG
							value={controlUrl}
							size={240}
							marginSize={2}
						/>
					</div>
					<div className={s.pairingText}>
						<strong>{t('Телефонмен басқару')}</strong>
						<span>{t('QR-кодты телефон камерасымен сканерлеңіз')}</span>
						<span className={s.code}>{showCode}</span>
						<button
							type="button"
							className={s.pairingClose}
							onClick={() => setShowQr(false)}
						>
							{tr('Жасыру (Q)', 'Скрыть (Q)')}
						</button>
					</div>
				</div>
			)}

			<div className={s.bar}>
				<span className={s.counter}>
					{slides.length ? `${slide + 1} / ${slides.length}` : ''}
				</span>
				<span
					className={clsx(s.phone, controllers > 0 && s.phoneOn)}
					title={controllers > 0 ? t('Телефон қосулы') : t('Телефон қосылмаған')}
				>
					<Smartphone size={18} />
					{controllers > 0 ? t('Қосулы') : t('Қосылмаған')}
				</span>
				{status === 'reconnecting' && (
					<span className={s.reconnecting}>{t('Байланыс қалпына келтірілуде…')}</span>
				)}
				<span className={s.spacer} />
				<button
					type="button"
					className={s.barButton}
					onClick={requestQr}
					title={t('Телефонды қосу (Q)')}
				>
					<QrCode size={18} />
				</button>
				<button
					type="button"
					className={s.barButton}
					onClick={toggleFullscreen}
					title={t('Толық экран (F)')}
				>
					{isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
				</button>
			</div>
		</div>
	)
}

export default PresentShowPage
