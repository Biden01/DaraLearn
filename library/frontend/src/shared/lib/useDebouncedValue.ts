import { useEffect, useState } from 'react'

/** Мәнді кідіріспен қайтарады — іздеу өрісін әр таңбада сұрау жібермеу үшін */
export const useDebouncedValue = <T,>(value: T, delay = 400): T => {
	const [debounced, setDebounced] = useState(value)

	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value), delay)
		return () => clearTimeout(timer)
	}, [value, delay])

	return debounced
}
