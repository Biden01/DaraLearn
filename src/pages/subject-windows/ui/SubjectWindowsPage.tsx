import { AlertTriangle, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useCardSections } from '@/entities/card/model/useCards'
import { useKmzhList } from '@/entities/kmzh'
import { useTests } from '@/entities/test/model/useTests'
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

import { t, tr } from '@/shared/i18n'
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

	// ҚМЖ (19) мен Тест (18) бөлімдері карточкаға негізделмейді, сондықтан
	// олардың мазмұны бар-жоғын бөлек сұраймыз. Бұрын олар саны нөл болса
	// да тізімде тұратын: мұғалім Балабақшадағы «ҚМЖ»-ны басып, бос бет
	// көретін.
	const QMJ_WINDOW_ID = 19
	const TEST_WINDOW_ID = 18

	const { data: qmjProbe } = useKmzhList(
		subject?.code ? { code: subject.code, limit: 1 } : undefined
	)
	const { data: testProbe } = useTests(
		{ subject: subject?.code, limit: 1 },
		Boolean(subject?.code)
	)

	const hasQmj = (qmjProbe?.length ?? 0) > 0
	const hasTests = (testProbe?.length ?? 0) > 0

	const filteredWindows = useMemo(() => {
		let filtered = windows

		// Деректер келгенше бәрін көрсетеміз, келген соң бос бөлімдерді жасырамыз
		if (sections) {
			filtered = filtered.filter(w => {
				if (w.id === QMJ_WINDOW_ID) return hasQmj
				if (w.id === TEST_WINDOW_ID) return hasTests
				return (countsByWindow.get(w.id) ?? 0) > 0
			})
		}

		if (search.trim()) {
			filtered = filtered.filter(w =>
				w.name.toLowerCase().includes(search.toLowerCase())
			)
		}

		// ҚМЖ мен Тест - бөлек мазмұн түрлері, карточка саны жоқ. Санмен
		// сұрыптасақ, олар әрқашан соңына ығысады: Математикада 12 карточка
		// бөлімі бар да, 7 438 жоспары бар ҚМЖ 13-орынға түсіп, «Көбірек
		// көрсету» түймесінің астында қалған. Сондықтан алдыға шығарамыз.
		const PRIORITY = [QMJ_WINDOW_ID, TEST_WINDOW_ID]
		return [...filtered].sort((a, b) => {
			const pa = PRIORITY.indexOf(a.id)
			const pb = PRIORITY.indexOf(b.id)
			if (pa !== -1 || pb !== -1) {
				return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb)
			}
			return (countsByWindow.get(b.id) ?? 0) - (countsByWindow.get(a.id) ?? 0)
		})
	}, [windows, search, activeFilter, sections, countsByWindow, hasQmj, hasTests])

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
				<h3 className={s.errorTitle}>{t('Жүктеу сәтсіз аяқталды')}</h3>
				<p className={s.errorDescription}>
					{t('Терезелерді жүктеу кезінде қате пайда болды. Қайта байқап көріңіз.')}
				</p>
				<button
					className={s.retryButton}
					onClick={handleRetry}
				>
					{t('Қайта жүктеу')}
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
						placeholder={t('Терезелер бойынша іздеу...')}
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
						<h3 className={s.errorTitle}>{t('Жүктеу сәтсіз аяқталды')}</h3>
						<p className={s.errorDescription}>
							{t('Терезелерді жүктеу кезінде қате пайда болды. Қайта байқап көріңіз.')}
						</p>
						<button
							className={s.retryButton}
							onClick={handleRetry}
						>
							{t('Қайта жүктеу')}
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
											path = `/tests?subject=${subjectCode}`
										}

										const count = countsByWindow.get(w.id)

										return (
											<SubjectCard
												key={w.id}
												id={w.id}
												title={w.name}
												description={
													count
														? tr(`${count.toLocaleString('kk-KZ')} материал`, `${count.toLocaleString('ru-RU')} материалов`)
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
											{t('Тағы көрсету')}
										</Button>
									</div>
								)}
							</>
						) : (
							<div className={s.emptyState}>
								<div className={s.emptyIcon}>
									<Search />
								</div>
								<h3 className={s.emptyTitle}>{t('Терезелер табылмады')}</h3>
								<p className={s.emptyDescription}>
									{search ? (
										<>
											&quot;{search}&quot; бойынша сәйкес келетін терезелер жоқ.
											{t('Басқа сөзбен іздеп көріңіз.')}
										</>
									) : (
										tr('Әзірше терезелер жоқ', 'Пока разделов нет')
									)}
								</p>
								{search && (
									<button
										className={s.clearSearchButton}
										onClick={handleClearSearch}
									>
										{t('Барлығын көрсету')}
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
