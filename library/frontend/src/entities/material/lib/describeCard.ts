/**
 * Карточканың атауы астында не жазылатынын шешеді.
 *
 * Көшу кезінде `description` өрісі сипаттама ретінде толтырылмаған:
 * 2 000 карточканы санағанда 42,5%-ында тек сынып жазуы («6-сынып»),
 * 29,2%-ында мағынасыз қалдық («1»), 19,5%-ы бос, ал нағыз сипаттама
 * небәрі 7,2%-ында. Соны тікелей көрсеткендіктен каталогта «Көктем сәні»
 * деген карточканың астында жалғыз «1» тұратын.
 *
 * Сондықтан мәнді ажыратамыз: сынып - белгішеге, қоқыс - лақтырылады,
 * ал бос қалса тақырыпты аламыз (ол атауды қайталамаса).
 */

/** «6-сынып», «5-11 сынып», «7 класс» - бәрі сынып туралы */
const GRADE_ONLY = /^\s*(\d{1,2}(?:\s*[-–]\s*\d{1,2})?)\s*[-–]?\s*(?:сынып|класс|кл\.?)\s*$/i
/** «1-тоқсан» */
const QUARTER_ONLY = /^\s*(\d)\s*[-–]?\s*тоқсан\s*$/i
/** Мағына тасымалдамайтын қалдық: «1», «-», «None» */
const JUNK = /^\s*(?:[\d\s.,;:()\-–—]+|none|null|undefined)\s*$/i

export interface CardDescription {
	/** Атау астындағы жол. Көрсетуге тұрарлық ештеңе болмаса - undefined */
	text?: string
	/** Белгіше ретінде шығатын сынып жазуы */
	gradeLabel?: string
}

export const describeCard = (card: {
	name?: string | null
	description?: string | null
	grade?: number | null
	topic?: { topic?: string | null } | null
}): CardDescription => {
	const raw = (card.description ?? '').trim()
	const name = (card.name ?? '').trim()
	const topic = (card.topic?.topic ?? '').trim()

	let gradeLabel: string | undefined
	let text: string | undefined

	if (card.grade) {
		gradeLabel = `${card.grade}-сынып`
	}

	if (raw) {
		const grade = raw.match(GRADE_ONLY)
		const quarter = raw.match(QUARTER_ONLY)
		if (grade) {
			// Сынып `grade` өрісінде емес, сипаттама мәтінінде қалып қойған.
			// Аралық болса «5-11-сынып» деп қос сызықша шығады, сондықтан
			// аралықты «5–11 сынып» түрінде жазамыз.
			const value = grade[1].replace(/\s*[-–]\s*/, '–')
			gradeLabel =
				gradeLabel ?? (value.includes('–') ? `${value} сынып` : `${value}-сынып`)
		} else if (quarter) {
			gradeLabel = gradeLabel ?? `${quarter[1]}-тоқсан`
		} else if (!JUNK.test(raw) && raw !== name) {
			text = raw
		}
	}

	// Сипаттама жарамсыз болса, тақырып қосымша мағына берсе соны аламыз
	if (!text && topic && topic !== name && !JUNK.test(topic)) {
		text = topic
	}

	return { text, gradeLabel }
}
