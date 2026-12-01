import { apiClient } from '@/shared/api/apiClient'

export type LibraryLevel = 'preschool' | 'primary' | 'basic' | 'senior'

export interface LibraryFilters {
	subject?: string // slug предмета платформы или 'all'
	level?: LibraryLevel
	window_id?: number
	q?: string
	sort?: 'new' | 'popular'
}

export interface LibraryCard {
	id: number
	name: string
	description: string | null
	grade: number | null
	level: LibraryLevel | null
	img1_url: string | null
	window_id: number | null
	window_name: string | null
	topic: string | null
	subject_code: string | null
	subjects: string[]
	for_all_subjects: boolean
}

export interface FacetCount {
	key: string
	count: number
	name?: string | null
}

export interface LibraryFacets {
	total: number
	subjects: FacetCount[]
	levels: FacetCount[]
	types: FacetCount[]
}

const params = (f: LibraryFilters) =>
	Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== '' && v !== null))

export const libraryApi = {
	cards: async (f: LibraryFilters, skip: number, limit = 24) =>
		(await apiClient.get<{ items: LibraryCard[]; total: number }>('/library/cards', { params: { ...params(f), skip, limit } })).data,
	facets: async (f: LibraryFilters) =>
		(await apiClient.get<LibraryFacets>('/library/facets', { params: params({ ...f, sort: undefined }) })).data
}

/** Предметы платформы DaraUstaz (slug как в public.subjects DaraLearn). */
export const SUBJECT_TITLES: Record<string, [string, string]> = {
	math: ['Математика', 'Математика'],
	phys: ['Физика', 'Физика'],
	chem: ['Химия', 'Химия'],
	bio: ['Биология', 'Биология'],
	geo: ['География', 'География'],
	it: ['Информатика', 'Информатика'],
	eng: ['Ағылшын тілі', 'Английский язык'],
	rus: ['Орыс тілі', 'Русский язык'],
	kaz: ['Қазақ тілі', 'Казахский язык'],
	kaz_lit: ['Қазақ әдебиеті', 'Казахская литература'],
	hist: ['Қазақстан тарихы', 'История Казахстана'],
	world_hist: ['Дүниежүзі тарихы', 'Всемирная история'],
	enbek: ['Еңбекке баулу', 'Труд'],
	dene: ['Дене шынықтыру', 'Физкультура'],
	all: ['Барлық пәндерге', 'Для всех предметов']
}

export const LEVEL_TITLES: Record<LibraryLevel, [string, string, string]> = {
	preschool: ['Балабақша', 'Детский сад', '0–6'],
	primary: ['Бастауыш сынып', 'Начальная школа', '1–4'],
	basic: ['Негізгі мектеп', 'Основная школа', '5–9'],
	senior: ['Жоғары сынып', 'Старшая школа', '10–11']
}
