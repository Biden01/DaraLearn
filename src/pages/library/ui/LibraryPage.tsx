import {
	LEVEL_TITLES,
	SUBJECT_TITLES,
	libraryApi,
	type LibraryCard,
	type LibraryFilters,
	type LibraryLevel
} from '@/entities/library'
import { useTr } from '@/shared/i18n'
import { CardCover } from '@/shared/ui/card-cover'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import s from './LibraryPage.module.scss'

const PAGE = 24
const LEVELS: LibraryLevel[] = ['preschool', 'primary', 'basic', 'senior']

// Тип материала (окно Ustaz) -> исходное казахское название для иконки обложки (CardCover ищет по нему)
const COVER_TYPE: Record<number, string> = {
	1: 'жасанды интеллект', 2: 'онлайн тақта', 3: 'квиз ойын', 4: 'дидактикалық ойын', 6: 'ойын платформа',
	7: 'презентация', 8: 'презентация', 9: 'презентация', 10: 'презентация', 11: 'жұмыс парағы',
	12: 'көрнекілік', 13: 'олимпиада', 14: 'мат. сауаттылық', 15: 'электронды оқулық', 16: 'desmos ойын',
	17: 'анимация', 18: 'тест', 19: 'қмж', 23: 'тақырыптық тапсырма', 24: 'олимпиада есеп'
}

const cleanImage = (url: string | null) => (url && url !== 'null' && url !== 'None' && url.trim() ? url : null)

/**
 * «Кітапхана / Библиотека» DaraUstaz: все 26 тыс. материалов с фасетами —
 * предмет платформы, ступень, тип материала. Состояние фильтров — в URL (ссылкой можно поделиться).
 */
export const LibraryPage = () => {
	const tr = useTr()
	const [params, setParams] = useSearchParams()
	const [view, setView] = useState<'grid' | 'list'>(() => (localStorage.getItem('du_library_view') === 'list' ? 'list' : 'grid'))
	const [filtersOpen, setFiltersOpen] = useState(false)

	const filters: LibraryFilters = useMemo(
		() => ({
			subject: params.get('subject') || undefined,
			level: (params.get('level') as LibraryLevel) || undefined,
			window_id: params.get('type') ? Number(params.get('type')) : undefined,
			q: params.get('q') || undefined,
			sort: params.get('sort') === 'popular' ? 'popular' : 'new'
		}),
		[params]
	)
	const [query, setQuery] = useState(filters.q ?? '')
	useEffect(() => setQuery(filters.q ?? ''), [filters.q])
	useEffect(() => localStorage.setItem('du_library_view', view), [view])

	const set = (key: string, value: string | undefined) => {
		const next = new URLSearchParams(params)
		if (value) next.set(key, value)
		else next.delete(key)
		setParams(next, { replace: true })
	}
	const toggle = (key: string, value: string) => set(key, params.get(key) === value ? undefined : value)

	const facets = useQuery({
		queryKey: ['library-facets', { ...filters, sort: undefined }],
		queryFn: () => libraryApi.facets(filters),
		placeholderData: prev => prev,
		staleTime: 60_000
	})
	const cards = useInfiniteQuery({
		queryKey: ['library-cards', filters],
		queryFn: ({ pageParam }) => libraryApi.cards(filters, pageParam, PAGE),
		initialPageParam: 0,
		getNextPageParam: (last, all) => {
			const loaded = all.reduce((n, p) => n + p.items.length, 0)
			return loaded < last.total ? loaded : undefined
		},
		placeholderData: prev => prev,
		staleTime: 60_000
	})
	const items = cards.data?.pages.flatMap(p => p.items) ?? []
	const total = cards.data?.pages[0]?.total ?? facets.data?.total ?? 0

	const onSearch = (e: FormEvent) => {
		e.preventDefault()
		set('q', query.trim() || undefined)
	}

	const subjectName = (slug: string) => {
		const t = SUBJECT_TITLES[slug]
		return t ? tr(t[0], t[1]) : slug
	}
	const activeChips = [
		filters.subject && { key: 'subject', label: subjectName(filters.subject) },
		filters.level && { key: 'level', label: tr(LEVEL_TITLES[filters.level][0], LEVEL_TITLES[filters.level][1]) },
		filters.window_id && {
			key: 'type',
			label: facets.data?.types.find(x => Number(x.key) === filters.window_id)?.name ?? tr('Түрі', 'Тип')
		},
		filters.q && { key: 'q', label: `«${filters.q}»` }
	].filter(Boolean) as { key: string; label: string }[]

	const sidebar = (
		<aside className={clsx(s.filters, filtersOpen && s.filtersOpen)} aria-label={tr('Сүзгілер', 'Фильтры')}>
			<div className={s.filtersHead}>
				<span>{tr('Сүзгілер', 'Фильтры')}</span>
				<button type="button" className={s.iconBtn} onClick={() => setFiltersOpen(false)} aria-label={tr('Жабу', 'Закрыть')}>
					<X size={18} />
				</button>
			</div>

			<fieldset className={s.group}>
				<legend>{tr('Сатысы', 'Ступень')}</legend>
				{LEVELS.map(l => {
					const n = facets.data?.levels.find(x => x.key === l)?.count ?? 0
					const on = filters.level === l
					return (
						<button key={l} type="button" className={clsx(s.option, on && s.optionOn)} aria-pressed={on}
							disabled={!n && !on} onClick={() => toggle('level', l)}>
							<span className={s.optionLabel}>
								{tr(LEVEL_TITLES[l][0], LEVEL_TITLES[l][1])}
								<small>{LEVEL_TITLES[l][2]}</small>
							</span>
							<span className={s.count}>{n.toLocaleString('ru-RU')}</span>
						</button>
					)
				})}
			</fieldset>

			<fieldset className={s.group}>
				<legend>{tr('Материал түрі', 'Тип материала')}</legend>
				{(facets.data?.types ?? []).map(x => {
					const on = String(filters.window_id) === x.key
					return (
						<button key={x.key} type="button" className={clsx(s.option, on && s.optionOn)} aria-pressed={on}
							onClick={() => toggle('type', x.key)}>
							<span className={s.optionLabel}>{x.name}</span>
							<span className={s.count}>{x.count.toLocaleString('ru-RU')}</span>
						</button>
					)
				})}
			</fieldset>
		</aside>
	)

	return (
		<div className={s.page}>
			<header className={s.hero}>
				<div>
					<h1 className={s.title}>{tr('Кітапхана', 'Библиотека')}</h1>
					<p className={s.subtitle}>
						{tr(
							'Презентациялар, ойындар, жұмыс парақтары мен тесттер — пән, саты және түр бойынша',
							'Презентации, игры, рабочие листы и тесты — по предмету, ступени и типу'
						)}
					</p>
				</div>
				<form className={s.search} role="search" onSubmit={onSearch}>
					<Search size={20} aria-hidden="true" />
					<input
						value={query}
						onChange={e => setQuery(e.target.value)}
						placeholder={tr('Тақырып, атау немесе сипаттама бойынша іздеу', 'Поиск по теме, названию или описанию')}
						aria-label={tr('Материалдарды іздеу', 'Поиск материалов')}
					/>
					<button type="submit" className={s.searchBtn}>{tr('Іздеу', 'Найти')}</button>
				</form>
			</header>

			<nav className={s.subjects} aria-label={tr('Пәндер', 'Предметы')}>
				<button type="button" className={clsx(s.chip, !filters.subject && s.chipOn)} aria-pressed={!filters.subject}
					onClick={() => set('subject', undefined)}>
					{tr('Барлығы', 'Все')}
				</button>
				{(facets.data?.subjects ?? []).map(x => (
					<button key={x.key} type="button" className={clsx(s.chip, filters.subject === x.key && s.chipOn)}
						aria-pressed={filters.subject === x.key} onClick={() => toggle('subject', x.key)}>
						{subjectName(x.key)}
						<span className={s.chipCount}>{x.count.toLocaleString('ru-RU')}</span>
					</button>
				))}
			</nav>

			<div className={s.body}>
				{sidebar}
				{filtersOpen && <div className={s.overlay} onClick={() => setFiltersOpen(false)} aria-hidden="true" />}

				<section className={s.results} aria-live="polite" aria-busy={cards.isFetching}>
					<div className={s.toolbar}>
						<button type="button" className={s.filtersBtn} onClick={() => setFiltersOpen(true)}>
							<SlidersHorizontal size={16} /> {tr('Сүзгілер', 'Фильтры')}
						</button>
						<p className={s.total}>
							{tr(`${total.toLocaleString('ru-RU')} материал`, `${total.toLocaleString('ru-RU')} материалов`)}
						</p>
						<select className={s.sort} value={filters.sort} onChange={e => set('sort', e.target.value === 'popular' ? 'popular' : undefined)}
							aria-label={tr('Сұрыптау', 'Сортировка')}>
							<option value="new">{tr('Алдымен жаңалары', 'Сначала новые')}</option>
							<option value="popular">{tr('Танымал', 'Популярные')}</option>
						</select>
						<div className={s.viewToggle} role="group" aria-label={tr('Көрініс', 'Вид')}>
							<button type="button" aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label={tr('Тор', 'Сетка')}>
								<LayoutGrid size={16} />
							</button>
							<button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')} aria-label={tr('Тізім', 'Список')}>
								<List size={16} />
							</button>
						</div>
					</div>

					{activeChips.length > 0 && (
						<div className={s.active}>
							{activeChips.map(c => (
								<button key={c.key} type="button" className={s.activeChip} onClick={() => set(c.key, undefined)}>
									{c.label} <X size={14} aria-label={tr('Алып тастау', 'Убрать')} />
								</button>
							))}
							<button type="button" className={s.reset} onClick={() => setParams(new URLSearchParams(), { replace: true })}>
								{tr('Бәрін тазалау', 'Сбросить всё')}
							</button>
						</div>
					)}

					{cards.isError ? (
						<div className={s.empty}>
							<p>{tr('Материалдарды жүктеу мүмкін болмады.', 'Не удалось загрузить материалы.')}</p>
							<button type="button" className={s.more} onClick={() => cards.refetch()}>{tr('Қайталау', 'Повторить')}</button>
						</div>
					) : cards.isLoading ? (
						<div className={clsx(s.grid, view === 'list' && s.list)}>
							{Array.from({ length: 8 }, (_, i) => <div key={i} className={s.skeleton} />)}
						</div>
					) : items.length === 0 ? (
						<div className={s.empty}>
							<p className={s.emptyTitle}>{tr('Ештеңе табылмады', 'Ничего не найдено')}</p>
							<p>{tr('Басқа сөзбен іздеп көріңіз немесе сүзгілерді азайтыңыз.', 'Попробуйте другие слова или уберите часть фильтров.')}</p>
						</div>
					) : (
						<ul className={clsx(s.grid, view === 'list' && s.list)}>
							{items.map(card => <Item key={card.id} card={card} subjectName={subjectName} />)}
						</ul>
					)}

					{cards.hasNextPage && (
						<div className={s.moreWrap}>
							<button type="button" className={s.more} disabled={cards.isFetchingNextPage} onClick={() => cards.fetchNextPage()}>
								{cards.isFetchingNextPage ? tr('Жүктелуде…', 'Загрузка…') : tr('Тағы көрсету', 'Показать ещё')}
							</button>
							<span className={s.progress}>
								{items.length.toLocaleString('ru-RU')} / {total.toLocaleString('ru-RU')}
							</span>
						</div>
					)}
				</section>
			</div>
		</div>
	)
}

const Item = ({ card, subjectName }: { card: LibraryCard; subjectName: (slug: string) => string }) => {
	const tr = useTr()
	const img = cleanImage(card.img1_url)
	const href = card.subject_code ? `/subjects-materials/${card.subject_code}/detail/${card.id}` : undefined
	const meta = [
		card.for_all_subjects ? tr('Барлық пәндерге', 'Для всех предметов') : card.subjects.map(subjectName).join(', '),
		card.grade ? tr(`${card.grade}-сынып`, `${card.grade} класс`) : card.level ? tr(LEVEL_TITLES[card.level][0], LEVEL_TITLES[card.level][1]) : null
	].filter(Boolean).join(' · ')
	const body = (
		<>
			<div className={s.thumb}>
				{img ? <img src={img} alt="" loading="lazy" /> : <CardCover type={card.window_id ? COVER_TYPE[card.window_id] : null} variantSeed={card.id} />}
				{card.window_name && <span className={s.type}>{card.window_name}</span>}
			</div>
			<div className={s.info}>
				<h3 className={s.name}>{card.name}</h3>
				{card.topic && <p className={s.topic}>{card.topic}</p>}
				{meta && <p className={s.meta}>{meta}</p>}
			</div>
		</>
	)
	return <li className={s.item}>{href ? <Link to={href} className={s.link}>{body}</Link> : <div className={s.link}>{body}</div>}</li>
}

export default LibraryPage
