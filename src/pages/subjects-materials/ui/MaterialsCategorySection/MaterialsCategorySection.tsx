import { describeCard } from '@/entities/material/lib/describeCard'
import type { CardListItem } from '@/entities/card/api/cardApi'
import {
	useDeleteCard,
	useToggleFavorite
} from '@/entities/card/model/useCards'
import { useFavoritesStore } from '@/entities/card/model/useFavoritesStore'
import { useAuthStore, selectIsAuthenticated } from '@/entities/user/model/store/useAuthStore'
import { MaterialCard } from '@/entities/material'
import ArrowIcon from '@/shared/assets/icons/arrowLeft.svg?react'
import { ConfirmModal } from '@/shared/ui/confirm-modal'
import { SectionTitle } from '@/shared/ui/section-title'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import s from '../SubjectsMaterialsPage.module.scss'

import { t, tr } from '@/shared/i18n'
interface MaterialsCategorySectionProps {
	name: string
	cards: CardListItem[]
	subjectCode: string
	windowId: number
	/** Бөлімдегі материалдың жалпы саны (серверден) */
	total?: number
}

const windowIdToBadge: Record<number, string> = {
	1: t('Жасанды интеллект'),
	2: t('Онлайн тақта'),
	3: t('Квиз ойын'),
	4: t('Дидактикалық ойын'),
	6: t('Ойын платформа'),
	7: t('Презентация'),
	8: t('Презентация'),
	9: t('Презентация'),
	10: t('Презентация'),
	11: t('Жұмыс парағы'),
	12: t('Көрнекілік'),
	13: t('Олимпиада'),
	14: t('Мат. сауаттылық'),
	15: t('Электронды оқулық'),
	16: t('Desmos ойын'),
	17: t('Анимация'),
	18: t('Тест'),
	19: t('ҚМЖ'),
	20: t('Электронды журнал'),
	21: 'Progress Arena',
	22: 'Python',
	23: t('Тақырыптық тапсырма'),
	24: t('Олимпиада есеп'),
	25: 'AI chat',
	26: 'AI animation'
}

export const MaterialsCategorySection = ({
	name,
	cards,
	subjectCode,
	windowId,
	total
}: MaterialsCategorySectionProps) => {
	const { mutate: toggleFavoriteApi } = useToggleFavorite()
	const { mutate: deleteCard, isPending: isDeleting } = useDeleteCard()
	const { isFavorite, toggleFavorite: toggleFavoriteLocal } =
		useFavoritesStore()
	const user = useAuthStore(state => state.user)
	const displayCards = cards.slice(0, 4)
	const sectionTotal = total ?? cards.length
	const hasMore = sectionTotal > displayCards.length

	const [deleteModalOpen, setDeleteModalOpen] = useState(false)
	const [cardToDelete, setCardToDelete] = useState<number | null>(null)

	const badgeName = windowIdToBadge[windowId] || t('Карточка')

	const navigate = useNavigate()
	const location = useLocation()
	const isAuthenticated = useAuthStore(selectIsAuthenticated)

	const handleFavoriteToggle = (id: number) => {
		// Таңдаулы - аккаунтқа байланатын әрекет. Қонақ басса, API 401
		// қайтарады да жұлдызша кері қайтады; оның орнына логинге шақырамыз.
		if (!isAuthenticated()) {
			toast(t('Таңдаулыға қосу үшін кіріңіз'))
			navigate('/login', { state: { from: location } })
			return
		}

		const isNowFavorite = toggleFavoriteLocal(id)

		toggleFavoriteApi(id, {
			onSuccess: () => {
				toast.success(
					isNowFavorite ? t('Таңдаулыға қосылды') : t('Таңдаулыдан алынды')
				)
			},
			onError: () => {
				toggleFavoriteLocal(id)
				toast.error(t('Қате орын алды'))
			}
		})
	}

	const handleDeleteClick = (id: number) => {
		setCardToDelete(id)
		setDeleteModalOpen(true)
	}

	const handleDeleteConfirm = () => {
		if (cardToDelete === null) return

		deleteCard(cardToDelete, {
			onSuccess: () => {
				toast.success(t('Карточка сәтті жойылды'))
				setDeleteModalOpen(false)
				setCardToDelete(null)
			},
			onError: () => {
				toast.error(t('Карточканы жою кезінде қате орын алды'))
			}
		})
	}

	const handleDeleteCancel = () => {
		setDeleteModalOpen(false)
		setCardToDelete(null)
	}

	return (
		<div className={s.windowSection}>
			<SectionTitle
				className={s.rowTitle}
				title={name}
				subtitle={tr(`${sectionTotal.toLocaleString('kk-KZ')} материал`, `${sectionTotal.toLocaleString('ru-RU')} материалов`)}
			/>
			<div className={s.container}>
				{displayCards.map(card => (
					<MaterialCard
						key={card.id}
						id={card.id}
						title={card.name}
						description={describeCard(card).text}
						gradeLabel={describeCard(card).gradeLabel}
						thumbnail={card.img1_url}
						path={`/subjects-materials/${subjectCode}/detail/${card.id}`}
						templateName={badgeName}
						isFavorite={isFavorite(card.id)}
						showDelete={Boolean(user?.id) && user?.id === card.author_id}
						onFavoriteToggle={handleFavoriteToggle}
						onDelete={handleDeleteClick}
					/>
				))}
			</div>
			{hasMore && (
				<div className={s.showMoreWrapper}>
					<Link
						to={`/subjects-materials/${subjectCode}?window=${windowId}`}
						className={s.showMoreLink}
					>
						{tr('Барлығын көру', 'Смотреть все')} ({sectionTotal.toLocaleString('kk-KZ')})
						<ArrowIcon className={s.arrowIcon} />
					</Link>
				</div>
			)}

			<ConfirmModal
				open={deleteModalOpen}
				onClose={handleDeleteCancel}
				onConfirm={handleDeleteConfirm}
				title={t('Карточканы жою')}
				message={t('Карточканы жоюға сенімдісіз бе? Бұл әрекетті қайтару мүмкін емес.')}
				confirmText={t('Жою')}
				cancelText={t('Бас тарту')}
				variant="danger"
				loading={isDeleting}
			/>
		</div>
	)
}
