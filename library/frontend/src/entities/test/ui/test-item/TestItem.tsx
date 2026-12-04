import {
	BarChart,
	Check,
	Clock,
	Copy,
	QrCode,
	Share2
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import s from './TestItem.module.scss'

import { QRCodeSVG } from 'qrcode.react'

import { useNavigate } from 'react-router-dom'
import { QRCodeModal } from '../../ui/qrcode-modal'

import { t, tr } from '@/shared/i18n'
interface TestItemProps {
	id: string
	title: string
	description: string
	questionsCount: number
	timeLimit: number
	difficulty: 'easy' | 'medium' | 'hard'
	category: string
}

export const TestItem = ({
	id,
	title,
	description,
	questionsCount,
	timeLimit,
	difficulty,
	category
}: TestItemProps) => {
	const [, /* isHovered */ setIsHovered] = useState(false)
	const [showShareOptions, setShowShareOptions] = useState(false)
	const [showQRCode, setShowQRCode] = useState(false)
	const [copied, setCopied] = useState(false)

	const navigate = useNavigate()

	const shareButtonRef = useRef<HTMLButtonElement | null>(null)
	const shareDropdownRef = useRef<HTMLDivElement | null>(null)

	const testUrl = `${window.location.origin}/take-test/${id}`

	const handleShare = async () => {
		if (navigator.share) {
			try {
				await navigator.share({
					title: title,
					text: description,
					url: testUrl
				})
			} catch (error) {
				console.log('Ошибка при шаринге:', error)
			}
		} else {
			setShowShareOptions(!showShareOptions)
			setShowQRCode(false)
		}
	}

	const handleStartTest = () => {
		return navigate(`/take-test/${id}`)
	}

	useEffect(() => {
		if (!showQRCode) return

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				setShowQRCode(false)
			}
		}

		document.addEventListener('keydown', handleKeyDown)

		return () => {
			document.removeEventListener('keydown', handleKeyDown)
		}
	}, [showQRCode])

	useEffect(() => {
		if (!showShareOptions) return

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				setShowShareOptions(false)
			}
		}

		const handleClickOutside = (e: MouseEvent) => {
			const target = e.target as Node

			if (
				shareDropdownRef.current &&
				!shareDropdownRef.current.contains(target) &&
				shareButtonRef.current &&
				!shareButtonRef.current.contains(target)
			) {
				setShowShareOptions(false)
			}
		}

		document.addEventListener('keydown', handleKeyDown)
		document.addEventListener('mousedown', handleClickOutside)

		return () => {
			document.removeEventListener('keydown', handleKeyDown)
			document.removeEventListener('mousedown', handleClickOutside)
		}
	}, [showShareOptions])

	useEffect(() => {
		if (!showQRCode) return

		document.body.style.overflow = 'hidden'

		return () => {
			document.body.style.overflow = ''
		}
	}, [showQRCode])

	const copyLink = () => {
		navigator.clipboard.writeText(testUrl)
		setCopied(true)
		setTimeout(() => setCopied(false), 2000)
		setShowShareOptions(false)
	}

	const toggleQRCode = () => {
		setShowQRCode(!showQRCode)
		setShowShareOptions(false)
	}

	return (
		<div
			className={s.testCard}
			onMouseEnter={() => setIsHovered(true)}
			onMouseLeave={() => {
				// setIsHovered(false);
				// setShowShareOptions(false);
				// setShowQRCode(false);
			}}
			onClick={() => console.log('Начать тест:', title)}
		>
			<div className={s.cardHeader}>
				<div className={s.categoryBadge}>{category}</div>
				<div className={s.headerActions}>
					<div className={s.actionButtons}>
						{/* {onEdit && (
							<button
								className={s.actionButton}
								onClick={e => {
									e.stopPropagation()
									onEdit()
								}}
								title={t('Өңдеу')}
							>
								<Edit2 size={18} />
							</button>
						)} */}
						<button
							ref={shareButtonRef}
							className={s.actionButton}
							onClick={e => {
								e.stopPropagation()
								handleShare()
							}}
							title={t('Поделиться')}
						>
							<Share2 size={18} />
						</button>
						<button
							className={s.actionButton}
							onClick={e => {
								e.stopPropagation()
								toggleQRCode()
							}}
							title={t('QR код')}
						>
							<QrCode size={18} />
						</button>
					</div>
					<div className={`${s.difficultyBadge} ${s[difficulty]}`}>
						{difficulty === 'easy' && tr('Оңай', 'Лёгкий')}
						{difficulty === 'medium' && tr('Орташа', 'Средний')}
						{difficulty === 'hard' && tr('Қиын', 'Сложный')}
					</div>
				</div>
			</div>

			<h3 className={s.title}>{title}</h3>
			<p className={s.description}>{description}</p>

			<div className={s.stats}>
				<div className={s.statItem}>
					<BarChart size={20} />
					<div>
						<div className={s.statValue}>{questionsCount}</div>
						<div className={s.statLabel}>{t('сұрақ')}</div>
					</div>
				</div>

				<div className={s.statItem}>
					<Clock size={20} />
					<div>
						<div className={s.statValue}>{timeLimit}</div>
						<div className={s.statLabel}>{t('минут')}</div>
					</div>
				</div>

				{/* <div className={s.statItem}>
					<Users size={20} />
					<div>
						<div className={s.statValue}>{participants}</div>
						<div className={s.statLabel}>{t('адам')}</div>
					</div>
				</div> */}
			</div>

			<QRCodeModal
				isOpen={showQRCode}
				onClose={() => setShowQRCode(false)}
			>
				<h4>{t('QR код теста')}</h4>

				<div className={s.qrCodePlaceholder}>
					<QRCodeSVG
						value={testUrl}
						size={240}
						level="H"
						includeMargin
						bgColor="#ffffff"
						fgColor="#2563eb"
					/>
				</div>

				<p className={s.testLink}>{testUrl}</p>

				<button
					className={s.copyButton}
					onClick={copyLink}
				>
					{copied ? <Check size={16} /> : <Copy size={16} />}
					{copied ? t('Көшірілді!') : t('Сілтемені көшіру')}
				</button>

				<button
					className={s.closeButton}
					onClick={() => setShowQRCode(false)}
				>
					{t('Жабу')}
				</button>
			</QRCodeModal>

			{showShareOptions && (
				<div
					ref={shareDropdownRef}
					className={s.shareDropdown}
				>
					<button
						className={s.shareOption}
						onClick={copyLink}
					>
						{copied ? <Check size={16} /> : <Copy size={16} />}
						<span>{copied ? t('Көшірілді') : t('Сілтемені көшіру')}</span>
					</button>

					<button
						className={s.shareOption}
						onClick={toggleQRCode}
					>
						<QrCode size={16} />
						<span>{t('QR код алу')}</span>
					</button>
				</div>
			)}

			<div className={s.footer}>
				<button
					onClick={() => handleStartTest()}
					className={s.startButton}
				>
					<span>{t('Тестті бастау')}</span>
					<div className={s.arrow}>→</div>
				</button>
			</div>
		</div>
	)
}
