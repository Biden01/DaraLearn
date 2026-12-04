import { create } from 'zustand'
import { KK } from './kk'
import { RU } from './ru'

/**
 * Язык DaraUstaz — общий с кабинетом платформы (/app):
 *   - localStorage `dl_lang` (тот же домен — тот же ключ),
 *   - профиль пользователя на платформе (PATCH /api/auth/me {lang}) — источник истины после входа.
 *
 * Перевод — инлайн: `tr('Қазақша', 'По-русски')`. Казахский текст остаётся там, где был,
 * русский стоит рядом — так переводятся и старые страницы, по одной.
 */
export type Lang = 'kk' | 'ru'

const KEY = 'dl_lang'

const initialLang = (): Lang => {
	try {
		const saved = localStorage.getItem(KEY)
		if (saved === 'kk' || saved === 'ru') return saved
	} catch {
		/* localStorage недоступен */
	}
	return navigator.language?.startsWith('ru') ? 'ru' : 'kk'
}

interface LangState {
	lang: Lang
	/**
	 * Сменить язык. persist — сохранить в профиле платформы (если вошёл);
	 * reload — перезагрузить страницу, чтобы перевелись и константы модулей.
	 */
	setLang: (lang: Lang, opts?: { persist?: boolean; reload?: boolean }) => void
}

type Persist = (lang: Lang) => Promise<unknown>
let persistToProfile: Persist | null = null
/** Подключается из слоя, который знает про API (без циклических импортов в shared). */
export const registerLangPersister = (fn: Persist) => {
	persistToProfile = fn
}

const apply = (lang: Lang) => {
	try {
		localStorage.setItem(KEY, lang)
	} catch {
		/* ignore */
	}
	document.documentElement.lang = lang
}

export const useLang = create<LangState>()(set => ({
	lang: initialLang(),
	setLang: (lang, opts) => {
		apply(lang)
		set({ lang })
		const saved = opts?.persist && persistToProfile ? persistToProfile(lang).catch(() => undefined) : Promise.resolve()
		if (opts?.reload) void saved.finally(() => window.location.reload())
	}
}))

apply(useLang.getState().lang)

export const translate = (lang: Lang, kk: string, ru: string) => (lang === 'ru' ? ru : kk)

/** const tr = useTr(); tr('Пәндер каталогы', 'Каталог предметов') */
export const useTr = () => {
	const lang = useLang(state => state.lang)
	return (kk: string, ru: string) => translate(lang, kk, ru)
}

/** Вне React (toast в обработчиках, document.title). */
export const tr = (kk: string, ru: string) => translate(useLang.getState().lang, kk, ru)

// ---------------------------------------------------------------- словарный перевод
// Казахский — исходный язык интерфейса (строки в коде), русский берётся из словаря ru.ts.
// Нет перевода — показываем казахский (видно сразу, что слово пропущено).
/** Ключ — строка из кода (обычно казахская; у ИИ-инструментов исторически русская). */
export const t = (key: string): string =>
	useLang.getState().lang === 'ru' ? (RU[key] ?? key) : (KK[key] ?? key)

/** Хук: компонент перерисуется при смене языка. */
export const useT = () => {
	useLang(state => state.lang)
	return t
}
