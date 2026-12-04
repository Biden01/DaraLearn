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

import { t, tr } from '@/shared/i18n'
const PAGE_SIZE = 25

const ISSUE_LABELS: Record<MaterialIssueKind, string> = {
	file_missing: t('Файлы жоқ'),
	no_content: t('Мазмұны жоқ')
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
				tr(`${result.checked.toLocaleString('kk-KZ')} карточка тексерілді: ${result.healthy.toLocaleString('kk-KZ')} жарамды, ${result.total_issues.toLocaleString('kk-KZ')} ақаулы`, `Проверено карточек: ${result.checked.toLocaleString('ru-RU')}; в порядке ${result.healthy.toLocaleString('ru-RU')}, с проблемами ${result.total_issues.toLocaleString('ru-RU')}`)
			)
		} catch {
			toast.error(t('Тексеру аяқталмады'))
		}
	}

	const handleRecheck = async (item: MaterialIssueItem) => {
		try {
			const result = await recheck.mutateAsync(item.card_id)
			toast.success(
				result.healthy
					? tr('Материал қалпына келді — каталогқа қайта шықты', 'Материал восстановлен и снова в каталоге')
					: tr('Файл әлі табылмады', 'Файл всё ещё не найден')
			)
		} catch {
			toast.error(t('Тексеру мүмкін болмады'))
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
					<h1 className={s.title}>{t('Материалдардың қолжетімділігі')}</h1>
					<p className={s.subtitle}>
						{tr('Каталогтағы карточкалардың файлы серверде бар-жоғы тексеріледі.', 'Проверяем, есть ли на сервере файлы карточек каталога.')}
						{tr('Файлы жоқтар каталогта көрсетілмейді — бірақ өшпейді, осында тұрады.', 'Карточки без файлов скрыты из каталога, но не удаляются — они здесь.')}
						
					</p>
				</div>

				<Button
					onClick={handleRescan}
					loading={rescan.isPending}
				>
					<RefreshCw size={16} />
					{t('Қайта тексеру')}
				</Button>
			</header>

			{isLoadingStats ? (
				<Loader text={t('Жағдай есептелуде...')} />
			) : stats ? (
				<>
					<section
						className={s.statsRow}
						aria-label={t('Жиынтық')}
					>
						<StatCard
							hero
							label={t('Ашылатын материал')}
							value={stats.healthy}
							hint={tr(`Каталогтың ${healthyPercent}%-ы · барлығы ${stats.total_cards.toLocaleString('kk-KZ')}`, `${healthyPercent}% каталога · всего ${stats.total_cards.toLocaleString('ru-RU')}`)}
						/>
						<div className={s.statsSide}>
							<StatCard
								label={t('Файлы жоқ')}
								value={stats.file_missing}
								hint={t('Карточка бар, файл серверде жоқ')}
								icon={<FileX2 />}
							/>
							<StatCard
								label={t('Мазмұны жоқ')}
								value={stats.no_content}
								hint={t('Файл да, сілтеме де тіркелмеген')}
								icon={<FolderSearch />}
							/>
						</div>
					</section>

					{stats.by_window.length > 0 && (
						<section className={s.windows}>
							<h2 className={s.sectionTitle}>{t('Бөлім бойынша')}</h2>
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
										{item.window_name ?? tr('Бөлімсіз', 'Без раздела')}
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
					placeholder={t('Материал атауы немесе файл жолы')}
					value={search}
					onChange={event => setSearch(event.target.value)}
				/>

				<select
					className={s.select}
					value={issue}
					onChange={event =>
						setIssue(event.target.value as MaterialIssueKind | '')
					}
					aria-label={t('Ақау түрі')}
				>
					<option value="">{t('Барлық ақау')}</option>
					<option value="file_missing">{t('Файлы жоқ')}</option>
					<option value="no_content">{t('Мазмұны жоқ')}</option>
				</select>

				<select
					className={s.select}
					value={subjectId}
					onChange={event =>
						setSubjectId(
							event.target.value === '' ? '' : Number(event.target.value)
						)
					}
					aria-label={t('Пән')}
				>
					<option value="">{t('Барлық пән')}</option>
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
				<Loader text={t('Тізім жүктелуде...')} />
			) : isError || !data ? (
				<ErrorState
					handleRetry={refetch}
					title={t('Тізімді жүктеу мүмкін болмады')}
					description={t('Серверге сұрау сәтсіз аяқталды. Қайта байқап көріңіз.')}
				/>
			) : data.items.length === 0 ? (
				<EmptyState
					search={appliedSearch}
					handleClearSearch={handleClearFilters}
					title={t('Ақаулы материал табылмады')}
					description={t('«Қайта тексеру» батырмасын басып, жағдайды жаңартуға болады.')}
				/>
			) : (
				<>
					<TableShell className={isFetching ? s.loadingTable : undefined}>
						<table>
							<thead>
								<tr>
									<th scope="col">{t('Материал')}</th>
									<th scope="col">{t('Бөлім')}</th>
									<th scope="col">{t('Пән')}</th>
									<th scope="col">{t('Ақау')}</th>
									<th scope="col">{t('Жоқ файл')}</th>
									<th scope="col">
										<span className="visually-hidden">{t('Әрекет')}</span>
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
												{item.grade ? ` · ${tr(`${item.grade}-сынып`, `${item.grade} класс`)}` : ''}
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
												{t('Қайта тексеру')}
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
