import { tr } from '@/shared/i18n'
import type { CardListItem } from '@/entities/card/api/cardApi'
import {
	useCardFilterCombos,
	useCardSections,
	useInfiniteCards
} from '@/entities/card/model/useCards'
import { useKmzhList } from '@/entities/kmzh'
import {
	useSubjectByCode,
	useWindow
} from '@/entities/subject/model/useSubjects'
import { useTests } from '@/entities/test'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'

const PAGE_SIZE = 50
const CARDS_PER_SECTION = 8

const SUBJECT_MAP: Record<string, string> = {
	'algebra,geometry': 'Математика'
}

/**
 * Бет ашылғанда жоғарыда тұратын бөлімдер. Қалғандары материал саны
 * бойынша осының астына тізіледі - бұрын тек осы төрт бөлім ғана
 * көрсетілетін де, каталогтың қалған бөлігі бетте мүлде көрінбейтін.
 */
const PRIORITY_WINDOW_IDS = [7, 11, 3, 17]

/** Ескі базадан көшкен «бос» тақырып атаулары - сүзгіде чип жасамайды */
const JUNK_TOPIC_NAMES = new Set(['none', 'null', '-', ''])

interface TopicNode {
	id: number
	topic: string
	parent_topic_id: number | null
	children: TopicNode[]
}

interface CategoryData {
	name: string
	cards: CardListItem[]
	windowId: number
	total: number
}

const isUsableTopic = (topic: string | null): boolean =>
	Boolean(topic && !JUNK_TOPIC_NAMES.has(topic.trim().toLowerCase()))

export const useSubjectMaterialsPage = () => {
	const { subjectCode } = useParams<{ subjectCode: string }>()
	const [searchParams, setSearchParams] = useSearchParams()

	// URL params
	const urlTopicId = searchParams.get('topic')
	const urlWindowId = searchParams.get('window')
	const windowId = urlWindowId ? parseInt(urlWindowId) : undefined

	/**
	 * Сүзгі ағашындағы сынып пен тоқсан түйіндері - жасанды: олар
	 * `card_topics` кестесінде жоқ, id-лары теріс сан болып құрастырылған
	 * (сынып үшін -1000-grade, тоқсан үшін -2000-(grade*10+quarter)).
	 * Сондықтан оларды `topic_id` деп жіберу мағынасыз - сервер ондай
	 * тақырыпты таппайды. Шын мәнінде бэкенд `grade` мен `quarter`
	 * параметрлерін қабылдайды, сондықтан теріс id-ді қайта шешеміз.
	 */
	const selection = useMemo(() => {
		const raw = urlTopicId ? parseInt(urlTopicId) : undefined
		if (raw === undefined || Number.isNaN(raw)) return {}
		if (raw > 0) return { topicId: raw }
		if (raw <= -2000) {
			const packed = -2000 - raw
			return { grade: Math.floor(packed / 10), quarter: packed % 10 }
		}
		return { grade: -1000 - raw }
	}, [urlTopicId])

	const { topicId, grade: gradeFilter, quarter: quarterFilter } = selection

	// Subject query
	const {
		data: subject,
		isLoading: isLoadingSubject,
		error: subjectError,
		refetch: refetchSubject
	} = useSubjectByCode(subjectCode || '', { enabled: !!subjectCode })

	// Window data for filtered view
	const { data: windowData } = useWindow(windowId || 0, !!windowId)

	// Infinite cards for filtered window view
	const {
		data: filteredWindowCardsData,
		isLoading: isLoadingFiltered,
		error: filteredError,
		refetch: refetchFiltered,
		fetchNextPage,
		hasNextPage,
		isFetchingNextPage
	} = useInfiniteCards(
		subject?.id && windowId
			? {
					subject_id: subject.id,
					window_id: windowId,
					topic_id: topicId,
					grade: gradeFilter,
					quarter: quarterFilter
				}
			: undefined,
		PAGE_SIZE
	)

	const filteredWindowCards = useMemo(
		() => filteredWindowCardsData?.pages.flat() || [],
		[filteredWindowCardsData]
	)

	// Бөлімдер: пәнде материалы бар барлық window бір сұраумен келеді
	const {
		data: sections,
		isLoading: isLoadingSections,
		error: sectionsError,
		refetch: refetchSections
	} = useCardSections(
		{
			subject_id: subject?.id ?? 0,
			per_section: CARDS_PER_SECTION,
			topic_id: topicId,
			grade: gradeFilter,
			quarter: quarterFilter
		},
		{ enabled: Boolean(subject?.id) && !windowId }
	)

	// Сүзгі ағашы пәндегі барлық материалдан есептеледі
	const { data: filterCombos } = useCardFilterCombos(subject?.id)

	const categories = useMemo((): CategoryData[] => {
		if (!sections) return []

		const withCards = sections.filter(
			section => section.window_id !== null && section.cards.length > 0
		)

		const priority = (windowIdValue: number) => {
			const index = PRIORITY_WINDOW_IDS.indexOf(windowIdValue)
			return index === -1 ? PRIORITY_WINDOW_IDS.length : index
		}

		return [...withCards]
			.sort((a, b) => {
				const byPriority = priority(a.window_id!) - priority(b.window_id!)
				if (byPriority !== 0) return byPriority
				return b.total - a.total
			})
			.map(section => ({
				name: section.window_name ?? `Бөлім #${section.window_id}`,
				cards: section.cards,
				windowId: section.window_id!,
				total: section.total
			}))
	}, [sections])

	// Тақырып ағашы: сынып -> тоқсан -> тақырып
	const topics = useMemo((): TopicNode[] => {
		if (!filterCombos || filterCombos.length === 0) return []

		const roots = new Map<string, TopicNode>()
		const nodes = new Map<string, TopicNode>()

		const ensure = (
			key: string,
			node: () => TopicNode,
			parentKey: string | null
		): TopicNode => {
			const existing = nodes.get(key)
			if (existing) return existing

			const created = node()
			nodes.set(key, created)

			if (parentKey === null) {
				roots.set(key, created)
			} else {
				nodes.get(parentKey)?.children.push(created)
			}
			return created
		}

		for (const combo of filterCombos) {
			const { grade, quarter, topic_id: comboTopicId, topic } = combo
			const hasTopic = comboTopicId !== null && isUsableTopic(topic)

			if (grade === null) {
				// Сыныбы белгісіз материалдың тақырыбы түбірде тұрады
				if (hasTopic) {
					ensure(
						`topic-${comboTopicId}`,
						() => ({
							id: comboTopicId!,
							topic: topic!,
							parent_topic_id: null,
							children: []
						}),
						null
					)
				}
				continue
			}

			const gradeKey = `grade-${grade}`
			ensure(
				gradeKey,
				() => ({
					id: -1000 - grade,
					topic: tr(`${grade}-сынып`, `${grade} класс`),
					parent_topic_id: null,
					children: []
				}),
				null
			)

			if (quarter === null) {
				if (hasTopic) {
					ensure(
						`${gradeKey}-topic-${comboTopicId}`,
						() => ({
							id: comboTopicId!,
							topic: topic!,
							parent_topic_id: -1000 - grade,
							children: []
						}),
						gradeKey
					)
				}
				continue
			}

			const quarterKey = `${gradeKey}-quarter-${quarter}`
			ensure(
				quarterKey,
				() => ({
					id: -2000 - (grade * 10 + quarter),
					topic: tr(`${quarter}-тоқсан`, `${quarter} четверть`),
					parent_topic_id: -1000 - grade,
					children: []
				}),
				gradeKey
			)

			if (hasTopic) {
				ensure(
					`${quarterKey}-topic-${comboTopicId}`,
					() => ({
						id: comboTopicId!,
						topic: topic!,
						parent_topic_id: -2000 - (grade * 10 + quarter),
						children: []
					}),
					quarterKey
				)
			}
		}

		const sortNodes = (list: TopicNode[]): TopicNode[] =>
			[...list]
				.sort((a, b) => {
					// Синтетикалық (сынып/тоқсан) түйіндер нөмірі бойынша
					if (a.id < 0 && b.id < 0) return b.id - a.id
					if (a.id < 0) return -1
					if (b.id < 0) return 1
					return a.topic.localeCompare(b.topic, 'kk')
				})
				.map(node => ({ ...node, children: sortNodes(node.children) }))

		return sortNodes([...roots.values()])
	}, [filterCombos])

	// Сүзгі қосылғанда тақырып тізімі жиырылмауы үшін толық ағашты сақтаймыз
	const fullTopicsRef = useRef<TopicNode[]>([])

	useEffect(() => {
		if (!topicId && topics.length > 0) {
			fullTopicsRef.current = topics
		}
	}, [topicId, topics])

	const topicTree = useMemo(() => {
		if (!topicId) return topics
		return fullTopicsRef.current.length > 0 ? fullTopicsRef.current : topics
	}, [topicId, topics])

	// Subject param for KMZH/Tests
	const subjectParam = subjectCode
		? (SUBJECT_MAP[subjectCode] ?? subjectCode)
		: undefined

	// KMZH data
	const {
		data: kmzhData,
		isLoading: isLoadingKmzh,
		error: kmzhError,
		refetch: refetchKmzh
	} = useKmzhList(!windowId ? { limit: PAGE_SIZE } : undefined, subjectCode)

	// Tests data
	const {
		data: testsData,
		isLoading: isLoadingTests,
		error: testsError,
		refetch: refetchTests
	} = useTests(
		{ subject: subjectParam, limit: PAGE_SIZE },
		!windowId && !!subjectCode
	)

	// Find selected topic
	const findTopicNode = (tree: TopicNode[], id: number): TopicNode | null => {
		for (const node of tree) {
			if (node.id === id) return node
			const found = findTopicNode(node.children, id)
			if (found) return found
		}
		return null
	}

	const selectedTopicId = urlTopicId ? parseInt(urlTopicId) : null
	const selectedTopic = useMemo(
		() =>
			selectedTopicId !== null
				? findTopicNode(topicTree, selectedTopicId)
				: null,
		[topicTree, selectedTopicId]
	)

	// Loading state
	const isLoading = windowId
		? isLoadingSubject || isLoadingFiltered
		: isLoadingSubject || isLoadingSections || isLoadingKmzh || isLoadingTests

	// Error state
	const hasError = windowId
		? subjectError || filteredError
		: subjectError || sectionsError || kmzhError || testsError

	// Handlers
	const handleRetry = useCallback(() => {
		if (subjectError) refetchSubject()
		if (windowId) {
			if (filteredError) refetchFiltered()
		} else {
			if (sectionsError) refetchSections()
			if (kmzhError) refetchKmzh()
			if (testsError) refetchTests()
		}
	}, [
		subjectError,
		filteredError,
		sectionsError,
		kmzhError,
		testsError,
		windowId,
		refetchSubject,
		refetchFiltered,
		refetchSections,
		refetchKmzh,
		refetchTests
	])

	const handleClearFilters = useCallback(() => {
		searchParams.delete('topic')
		searchParams.delete('window')
		setSearchParams(searchParams)
	}, [searchParams, setSearchParams])

	const handleTopicSelect = useCallback(
		(topicIdValue: number | null) => {
			if (topicIdValue === null) {
				searchParams.delete('topic')
			} else {
				searchParams.set('topic', topicIdValue.toString())
			}
			setSearchParams(searchParams)
		},
		[searchParams, setSearchParams]
	)

	const handleClearWindow = useCallback(() => {
		searchParams.delete('window')
		setSearchParams(searchParams)
	}, [searchParams, setSearchParams])

	const handleLoadMore = useCallback(() => {
		if (hasNextPage && !isFetchingNextPage) {
			fetchNextPage()
		}
	}, [hasNextPage, isFetchingNextPage, fetchNextPage])

	// Материал саны: бөлім секцияларының жалпы саны (тек көрсетілгені емес)
	const materialsTotal = useMemo(
		() => (sections ?? []).reduce((sum, section) => sum + section.total, 0),
		[sections]
	)

	const totalCards = windowId
		? filteredWindowCards.length
		: materialsTotal + (kmzhData?.length || 0) + (testsData?.length || 0)

	return {
		// Subject
		subjectCode,
		subject,

		// Filters
		windowId,
		windowData,
		selectedTopicId,
		selectedTopic,

		// Data
		topics: topicTree,
		categories,
		filteredWindowCards,
		kmzhData,
		testsData,
		materialsTotal,

		// State
		isLoading,
		hasError,
		hasNextPage,
		isFetchingNextPage,
		totalCards,

		// Handlers
		handleRetry,
		handleClearFilters,
		handleTopicSelect,
		handleClearWindow,
		handleLoadMore
	}
}
