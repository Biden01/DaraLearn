import { useAuthStore, selectIsAuthenticated } from '@/entities/user'
import { Button } from '@/shared/ui/button'
import clsx from 'clsx'
import { Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { TopicItem } from '../../../model/types'
import { CreateTopicModal } from '../../CreateTopicModal'
import s from './TopicFilter.module.scss'

import { t } from '@/shared/i18n'
interface TopicFilterProps {
	topics?: TopicItem[]
	selectedTopicId?: number | null
	onTopicSelect?: (topicId: number | null) => void
}

const levelLabels = () => [t('Сынып'), t('Тоқсан'), t('Тақырып'), t('Ішкі тақырып')]

/** Таңдалған тақырыпқа жететін ата-баба тізбегін табады */
const findPathTo = (
	nodes: TopicItem[],
	targetId: number,
	trail: number[] = []
): number[] | null => {
	for (const node of nodes) {
		if (node.id === targetId) return trail
		const children = node.children ?? []
		if (children.length > 0) {
			const found = findPathTo(children, targetId, [...trail, node.id])
			if (found) return found
		}
	}
	return null
}

const findNode = (nodes: TopicItem[], id: number): TopicItem | null => {
	for (const node of nodes) {
		if (node.id === id) return node
		const found = findNode(node.children ?? [], id)
		if (found) return found
	}
	return null
}

export const TopicFilter = ({
	topics = [],
	selectedTopicId = null,
	onTopicSelect
}: TopicFilterProps) => {
	// Тема құру - жазу әрекеті, қонаққа көрсетілмейді (сүзгінің өзі ашық).
	const canCreateTopic = useAuthStore(selectIsAuthenticated)()

	// Ашылған тармақтардың тізбегі: [сынып id, тоқсан id, ...]
	const [openPath, setOpenPath] = useState<number[]>([])
	const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
	const [parentTopic, setParentTopic] = useState<TopicItem | null>(null)

	// URL-ден келген тақырып бойынша тиісті деңгейлерді ашып қоямыз
	useEffect(() => {
		if (selectedTopicId === null || topics.length === 0) return
		const path = findPathTo(topics, selectedTopicId)
		if (!path) return
		// `findPathTo` тек ата-бабаларын қайтарады. Таңдалған түйіннің өзі
		// тармақ болса (сынып, тоқсан), оны да жолға қосу керек - әйтпесе
		// ішкі деңгейі жиналып қалады да, мұғалім сыныпты таңдағаннан
		// кейін тоқсанды көре алмайды.
		const node = findNode(topics, selectedTopicId)
		const isBranch = (node?.children ?? []).length > 0
		setOpenPath(isBranch ? [...path, selectedTopicId] : path)
	}, [selectedTopicId, topics])

	// Көрсетілетін деңгейлер: түбір + ашылған тармақтардың балалары
	const levels = useMemo(() => {
		const result: TopicItem[][] = [topics]
		let current = topics

		for (const id of openPath) {
			const node = current.find(item => item.id === id)
			const children = node?.children ?? []
			if (children.length === 0) break
			result.push(children)
			current = children
		}

		return result.filter(level => level.length > 0)
	}, [topics, openPath])

	const handleChipClick = (node: TopicItem, levelIndex: number) => {
		const hasChildren = (node.children ?? []).length > 0
		const alreadySelected = selectedTopicId === node.id

		if (hasChildren) {
			// Тармақ түйін бұрын тек ашылатын да, сүзгі қосылмайтын:
			// «2-сынып» басқан мұғалім астынан тоқсан тізімін көретін,
			// ал материалдар бұрынғыша барлық сыныптікі болып қалатын.
			// Енді әрі ашамыз, әрі сүземіз.
			setOpenPath(
				openPath[levelIndex] === node.id
					? openPath.slice(0, levelIndex)
					: [...openPath.slice(0, levelIndex), node.id]
			)
			onTopicSelect?.(alreadySelected ? null : node.id)
			return
		}

		// Жапырақ — нақты тақырып: сүзгіні қосамыз немесе алып тастаймыз
		onTopicSelect?.(alreadySelected ? null : node.id)
	}

	const handleReset = () => {
		setOpenPath([])
		onTopicSelect?.(null)
	}

	const openCreateModal = (parent: TopicItem | null) => {
		setParentTopic(parent)
		setIsCreateModalOpen(true)
	}

	const activeBranch =
		openPath.length > 0 ? findNode(topics, openPath[openPath.length - 1]) : null

	return (
		<section
			className={s.topicFilter}
			aria-label={t('Тақырып бойынша сүзгі')}
		>
			<header className={s.header}>
				<div className={s.headerText}>
					<h2 className={s.title}>{t('Тақырыптар')}</h2>
					<p className={s.hint}>
						{t('Сынып, тоқсан және тақырып бойынша материалдарды сүзіңіз')}
					</p>
				</div>

				{canCreateTopic && (
				<Button
					variant="outline"
					size="sm"
					onClick={() =>
						// Синтетикалық (сынып/тоқсан) түйіндер нақты тема емес,
						// сондықтан олар ата-тема ретінде жіберілмейді
						openCreateModal(
							activeBranch && activeBranch.id > 0 ? activeBranch : null
						)
					}
				>
					<Plus size={16} />
					{t('Тема құру')}
				</Button>
				)}
			</header>

			{topics.length === 0 ? (
				<p className={s.empty}>{t('Бұл пән бойынша тақырыптар әзірше жоқ.')}</p>
			) : (
				<div className={s.levels}>
					{levels.map((level, levelIndex) => (
						<div
							className={s.level}
							key={`level-${levelIndex}`}
						>
							<span className={s.levelLabel}>
								{levelLabels()[levelIndex] ?? t('Тақырып')}
							</span>

							<div className={s.chips}>
								{levelIndex === 0 && (
									<button
										type="button"
										className={clsx(
											s.chip,
											openPath.length === 0 &&
												selectedTopicId === null &&
												s.chipActive
										)}
										onClick={handleReset}
									>
										{t('Барлығы (сүзгі)')}
									</button>
								)}

								{level.map(node => {
									const hasChildren = (node.children ?? []).length > 0
									const isOpen = openPath[levelIndex] === node.id
									const isSelected = selectedTopicId === node.id

									return (
										<button
											type="button"
											key={node.id}
											className={clsx(
												s.chip,
												hasChildren && s.chipBranch,
												(isOpen || isSelected) && s.chipActive
											)}
											aria-pressed={isOpen || isSelected}
											onClick={() => handleChipClick(node, levelIndex)}
										>
											{node.topic}
										</button>
									)
								})}
							</div>
						</div>
					))}
				</div>
			)}

			<CreateTopicModal
				isOpen={isCreateModalOpen}
				onClose={() => {
					setIsCreateModalOpen(false)
					setParentTopic(null)
				}}
				parentTopicId={parentTopic?.id}
				parentTopicName={parentTopic?.topic}
			/>
		</section>
	)
}
