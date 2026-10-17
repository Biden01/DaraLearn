import type { MaterialIssueItem, MaterialIssueKind } from '@/entities/admin'
import {
	useMaterialIssues,
	useMaterialsStats,
	useRecheckMaterial,
	useRescanMaterials
} from '@/entities/admin'
import { useSubjects } from '@/entities/subject/model/useSubjects'
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { ErrorState } from '@/shared/ui/error-state'
import { Loader } from '@/shared/ui/loader'
import { Pagination } from '@/shared/ui/pagination'
import { SearchInput } from '@/shared/ui/search-input'
import { StatCard } from '@/shared/ui/stat-card'
import { TableShell } from '@/shared/ui/table'
import { FileX2, FolderSearch, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import s from './AdminMaterialsPage.module.scss'

const PAGE_SIZE = 25

const ISSUE_LABELS: Record<MaterialIssueKind, string> = {
	file_missing: 'Файлы жоқ',
	no_content: 'Мазмұны жоқ'
}

export const AdminMaterialsPage = () => {
	const [search, setSearch] = useState('')
	const appliedSearch = useDebouncedValue(search.trim())
	const [issue, setIssue] = useState<MaterialIssueKind | ''>('')
	const [windowId, setWindowId] = useState<number | ''>('')
	const [subjectId, setSubjectId] = useState<number | ''>('')
	const [skip, setSkip] = useState(0)

	const { data: stats, isLoading: isLoadingStats } = useMaterialsStats()
	const { data: subjects } = useSubjects({ limit: 100 })

	const params = useMemo(
		() => ({
			issue: issue || undefined,
			window_id: windowId === '' ? undefined : Number(windowId),
			subject_id: subjectId === '' ? undefined : Number(subjectId),
			search: appliedSearch || undefined,
			skip,
			limit: PAGE_SIZE
		}),
		[issue, windowId, subjectId, appliedSearch, skip]
	)

	const { data, isLoading, isFetching, isError, refetch } =
		useMaterialIssues(params)
	const rescan = useRescanMaterials()
	const recheck = useRecheckMaterial()

	useEffect(() => {
		setSkip(0)
	}, [appliedSearch, issue, windowId, subjectId])

	const handleRescan = async () => {
		try {
			const result = await rescan.mutateAsync()
			toast.success(
				`${result.checked.toLocaleString('kk-KZ')} карточка тексерілді: ` +
					`${result.healthy.toLocaleString('kk-KZ')} жарамды, ` +
					`${result.total_issues.toLocaleString('kk-KZ')} ақаулы`
			)
		} catch {
			toast.error('Тексеру аяқталмады')
		}
	}

	const handleRecheck = async (item: MaterialIssueItem) => {
		try {
			const result = await recheck.mutateAsync(item.card_id)
			toast.success(
				result.healthy
					? 'Материал қалпына келді — каталогқа қайта шықты'
					: 'Файл әлі табылмады'
			)
		} catch {
			toast.error('Тексеру мүмкін болмады')
		}
	}

	const handleClearFilters = () => {
		setSearch('')
		setIssue('')
		setWindowId('')
		setSubjectId('')
		setSkip(0)
	}

	const healthyPercent =
		stats && stats.total_cards > 0
			? Math.round((stats.healthy / stats.total_cards) * 100)
			: 0

	return (
		<div className={s.page}>
			<header className={s.header}>
				<div>
					<h1 className={s.title}>Материалдардың қолжетімділігі</h1>
					<p className={s.subtitle}>
						Каталогтағы карточкалардың файлы серверде бар-жоғы тексеріледі.
						Файлы жоқтар каталогта көрсетілмейді — бірақ өшпейді, осында
						тұрады.
					</p>
				</div>

				<Button
					onClick={handleRescan}
					loading={rescan.isPending}
				>
					<RefreshCw size={16} />
					Қайта тексеру
				</Button>
			</header>

			{isLoadingStats ? (
				<Loader text="Жағдай есептелуде..." />
			) : stats ? (
				<>
					<section
						className={s.statsRow}
						aria-label="Жиынтық"
					>
						<StatCard
							hero
							label="Ашылатын материал"
							value={stats.healthy}
							hint={`Каталогтың ${healthyPercent}%-ы · барлығы ${stats.total_cards.toLocaleString('kk-KZ')}`}
						/>
						<div className={s.statsSide}>
							<StatCard
								label="Файлы жоқ"
								value={stats.file_missing}
								hint="Карточка бар, файл серверде жоқ"
								icon={<FileX2 />}
							/>
							<StatCard
								label="Мазмұны жоқ"
								value={stats.no_content}
								hint="Файл да, сілтеме де тіркелмеген"
								icon={<FolderSearch />}
							/>
						</div>
					</section>

					{stats.by_window.length > 0 && (
						<section className={s.windows}>
							<h2 className={s.sectionTitle}>Бөлім бойынша</h2>
							<div className={s.windowChips}>
								{stats.by_window.map(item => (
									<button
										key={item.window_id ?? 'none'}
										type="button"
										className={
											windowId === item.window_id
												? s.windowChipActive
												: s.windowChip
										}
										onClick={() =>
											setWindowId(
												windowId === item.window_id
													? ''
													: (item.window_id ?? '')
											)
										}
									>
										{item.window_name ?? 'Бөлімсіз'}
										<span className={s.windowCount}>
											{item.count.toLocaleString('kk-KZ')}
										</span>
									</button>
								))}
							</div>
						</section>
					)}
				</>
			) : null}

			<div className={s.filters}>
				<SearchInput
					className={s.search}
					placeholder="Материал атауы немесе файл жолы"
					value={search}
					onChange={event => setSearch(event.target.value)}
				/>

				<select
					className={s.select}
					value={issue}
					onChange={event =>
						setIssue(event.target.value as MaterialIssueKind | '')
					}
					aria-label="Ақау түрі"
				>
					<option value="">Барлық ақау</option>
					<option value="file_missing">Файлы жоқ</option>
					<option value="no_content">Мазмұны жоқ</option>
				</select>

				<select
					className={s.select}
					value={subjectId}
					onChange={event =>
						setSubjectId(
							event.target.value === '' ? '' : Number(event.target.value)
						)
					}
					aria-label="Пән"
				>
					<option value="">Барлық пән</option>
					{(subjects ?? []).map(subject => (
						<option
							key={subject.id}
							value={subject.id}
						>
							{subject.name}
						</option>
					))}
				</select>
			</div>

			{isLoading ? (
				<Loader text="Тізім жүктелуде..." />
			) : isError || !data ? (
				<ErrorState
					handleRetry={refetch}
					title="Тізімді жүктеу мүмкін болмады"
					description="Серверге сұрау сәтсіз аяқталды. Қайта байқап көріңіз."
				/>
			) : data.items.length === 0 ? (
				<EmptyState
					search={appliedSearch}
					handleClearSearch={handleClearFilters}
					title="Ақаулы материал табылмады"
					description="«Қайта тексеру» батырмасын басып, жағдайды жаңартуға болады."
				/>
			) : (
				<>
					<TableShell className={isFetching ? s.loadingTable : undefined}>
						<table>
							<thead>
								<tr>
									<th scope="col">Материал</th>
									<th scope="col">Бөлім</th>
									<th scope="col">Пән</th>
									<th scope="col">Ақау</th>
									<th scope="col">Жоқ файл</th>
									<th scope="col">
										<span className="visually-hidden">Әрекет</span>
									</th>
								</tr>
							</thead>
							<tbody>
								{data.items.map(item => (
									<tr key={item.card_id}>
										<td>
											<Link
												to={`/subjects-materials/all/detail/${item.card_id}`}
												className={s.cardLink}
											>
												{item.name}
											</Link>
											<span className={s.meta}>
												id {item.card_id}
												{item.grade ? ` · ${item.grade}-сынып` : ''}
											</span>
										</td>
										<td>{item.window_name ?? '—'}</td>
										<td>{item.subjects.join(', ') || '—'}</td>
										<td>
											<Badge
												tone={
													item.issue === 'file_missing' ? 'warning' : 'danger'
												}
											>
												{ISSUE_LABELS[item.issue]}
											</Badge>
										</td>
										<td>
											<code className={s.path}>{item.detail ?? '—'}</code>
										</td>
										<td>
											<button
												type="button"
												className={s.rowAction}
												onClick={() => handleRecheck(item)}
											>
												Қайта тексеру
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</TableShell>

					<Pagination
						skip={data.skip}
						limit={data.limit}
						total={data.total}
						onChange={setSkip}
					/>
				</>
			)}
		</div>
	)
}

export default AdminMaterialsPage
