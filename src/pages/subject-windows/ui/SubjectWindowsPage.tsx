import { AlertTriangle, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useCardSections } from '@/entities/card/model/useCards'
import { SubjectCard } from '@/entities/subject'
import {
	useSubjectByCode,
	useWindows
} from '@/entities/subject/model/useSubjects'

import { Button } from '@/shared/ui/button'
import { Container } from '@/shared/ui/container'
import { SearchInput } from '@/shared/ui/search-input'
import { SectionTitle } from '@/shared/ui/section-title'

import { LoaderPage } from '@/pages/loader-page'
import { Loader } from '@/shared/ui/loader'
import { useParams } from 'react-router'
import s from './SubjectWindowsPage.module.scss'

const PAGE_SIZE = 12

export const SubjectWindowsPage = () => {
	const { subjectCode } = useParams<{ subjectCode: string }>()

	const { data: subject, isLoading: isLoadingSubject } = useSubjectByCode(
		subjectCode || '',
		{ enabled: !!subjectCode }
	)

	const { data: windows = [], isLoading, isError, refetch } = useWindows()

	// Пәнде материалы бар бөлімдерді және олардың санын аламыз: бұған дейін
	// бет 23 бөлімнің бәрін көрсететін де, материалы жоқ бөлім бос бет ашатын.
	const { data: sections } = useCardSections(
		{ subject_id: subject?.id ?? 0, per_section: 1 },
		{ enabled: Boolean(subject?.id) }
	)

	const countsByWindow = useMemo(() => {
		const map = new Map<number, number>()
		for (const section of sections ?? []) {
			if (section.window_id !== null) {
				map.set(section.window_id, section.total)
			}
		}
		return map
	}, [sections])

	const [search, setSearch] = useState('')
	const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
	const [activeFilter, setActiveFilter] = useState<string | null>(null)

	// ҚМЖ (19) мен Тест (18) бөлімдері карточкаға негізделмейді - олар жеке
	// бетке апарады, сондықтан саны нөл болса да тізімде қалады.
	const ALWAYS_VISIBLE_WINDOW_IDS = [18, 19]

	const filteredWindows = useMemo(() => {
		let filtered = windows

		// Деректер келгенше бәрін көрсетеміз, келген соң бос бөлімдерді жасырамыз
		if (sections) {
			filtered = filtered.filter(
				w =>
					ALWAYS_VISIBLE_WINDOW_IDS.includes(w.id) ||
					(countsByWindow.get(w.id) ?? 0) > 0
			)
		}

		if (search.trim()) {
			filtered = filtered.filter(w =>
				w.name.toLowerCase().includes(search.toLowerCase())
			)
		}

		// Материалы көп бөлім жоғарыда
		return [...filtered].sort(
			(a, b) => (countsByWindow.get(b.id) ?? 0) - (countsByWindow.get(a.id) ?? 0)
		)
	}, [windows, search, activeFilter, sections, countsByWindow])

	const visibleWindows = filteredWindows.slice(0, visibleCount)
	const hasMore = visibleCount < filteredWindows.length

	const handleLoadMore = () => setVisibleCount(prev => prev + PAGE_SIZE)

	const handleSearch = (value: string) => {
		setSearch(value)
		setVisibleCount(PAGE_SIZE)
	}

	const handleRetry = () => refetch()

	const handleClearSearch = () => {
		setSearch('')
		setActiveFilter(null)
		setVisibleCount(PAGE_SIZE)
	}

	if (isLoadingSubject) {
		return <LoaderPage />
	}

	if (!subject) {
		return (
			<div className={s.errorState}>
				<div className={s.errorIcon}>
					<AlertTriangle />
				</div>
				<h3 className={s.errorTitle}>Жүктеу сәтсіз аяқталды</h3>
				<p className={s.errorDescription}>
					Терезелерді жүктеу кезінде қате пайда болды. Қайта байқап көріңіз.
				</p>
				<button
					className={s.retryButton}
					onClick={handleRetry}
				>
					Қайта жүктеу
				</button>
			</div>
		)
	}

	return (
		<div className={s.subjectWindowsPage}>
			<Container className={s.container}>
				<SectionTitle
					className={s.title}
					title={subject.name}
				/>

				<div className={s.searchContainer}>
					<SearchInput
						className={s.searchInput}
						placeholder="Терезелер бойынша іздеу..."
						value={search}
						onChange={e => handleSearch(e.target.value)}
						onSubmit={() => {}}
					/>
				</div>

				{isLoading && <Loader />}

				{isError && (
					<div className={s.errorState}>
						<div className={s.errorIcon}>
							<AlertTriangle />
						</div>
						<h3 className={s.errorTitle}>Жүктеу сәтсіз аяқталды</h3>
						<p className={s.errorDescription}>
							Терезелерді жүктеу кезінде қате пайда болды. Қайта байқап көріңіз.
						</p>
						<button
							className={s.retryButton}
							onClick={handleRetry}
						>
							Қайта жүктеу
						</button>
					</div>
				)}

				{!isLoading && !isError && (
					<>
						{visibleWindows.length > 0 ? (
							<>
								<div className={s.windowsList}>
									{visibleWindows.map(w => {
										let path = `/subjects-materials/${subjectCode}?window=${w.id}`
										if (w.id === 19) {
											path = `/lesson-plans/${subjectCode}`
										} else if (w.id === 18) {
											path = `/tests?code=${subjectCode}`
										}

										const count = countsByWindow.get(w.id)

										return (
											<SubjectCard
												key={w.id}
												id={w.id}
												title={w.name}
												description={
													count
														? `${count.toLocaleString('kk-KZ')} материал`
														: undefined
												}
												path={path}
											/>
										)
									})}
								</div>

								{hasMore && (
									<div className={s.loadMoreContainer}>
										<Button
											className={s.loadMoreButton}
											onClick={handleLoadMore}
										>
											Тағы көрсету
										</Button>
									</div>
								)}
							</>
						) : (
							<div className={s.emptyState}>
								<div className={s.emptyIcon}>
									<Search />
								</div>
								<h3 className={s.emptyTitle}>Терезелер табылмады</h3>
								<p className={s.emptyDescription}>
									{search ? (
										<>
											&quot;{search}&quot; бойынша сәйкес келетін терезелер жоқ.
											Басқа сөзбен іздеп көріңіз.
										</>
									) : (
										'Пока терезелер жоқ'
									)}
								</p>
								{search && (
									<button
										className={s.clearSearchButton}
										onClick={handleClearSearch}
									>
										Барлығын көрсету
									</button>
								)}
							</div>
						)}
					</>
				)}
			</Container>
		</div>
	)
}

export default SubjectWindowsPage
