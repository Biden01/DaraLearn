import { useKmzhDetail } from '@/entities/kmzh'
import { LessonPlanFile } from '@/shared/ui/lesson-plan-file'
import { Loader } from '@/shared/ui/loader'
import { Modal } from '@/shared/ui/modal'
import s from './LessonPlanFilesModal.module.scss'

import { t, tr } from '@/shared/i18n'
type Props = {
	open: boolean
	onClose: () => void
	planId: number | null
	lessonTitle?: string
}

/**
 * ҚМЖ файлының жолы дерекқорда екі түрлі пішінде сақталған:
 *   - `uploads/documents/<uuid>.pdf` - жаңа бэкендте жүктелгендер, /uploads
 *     монтажы арқылы беріледі;
 *   - `files/qmj/<аты>.docx` - ескі Django кезіндегілер, /media астында.
 * Екеуін де дұрыс мекенжайға салмасақ, жүктеу түймесі 404 береді.
 */
const toFileUrl = (path: string): string => {
	if (/^https?:\/\//i.test(path)) return path
	const clean = path.replace(/^\/+/, '')
	if (clean.startsWith('uploads/')) return `/${clean}`
	if (clean.startsWith('media/')) return `/${clean}`
	return `/media/${clean}`
}

const UUID_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Жаңа жүктемелер дискіде UUID атымен жатыр. Мұғалімге
 * «b7b73f15-...-b4fc53242cd8.ppt» дегеннің мәні жоқ, сондықтан мұндайда
 * жоспардың тақырыбын аламыз да, кеңейтімін сақтаймыз.
 */
const fileNameOf = (path: string, fallbackTitle?: string): string => {
	const base = decodeURIComponent(path.split('/').pop() || path)
	const dot = base.lastIndexOf('.')
	const stem = dot > 0 ? base.slice(0, dot) : base
	const ext = dot > 0 ? base.slice(dot) : ''

	if (UUID_NAME.test(stem) && fallbackTitle?.trim()) {
		const safe = fallbackTitle.trim().replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80)
		return `${safe}${ext}`
	}
	return base
}

export const LessonPlanFilesModal = ({
	open,
	onClose,
	planId,
	lessonTitle
}: Props) => {
	// Бұған дейін модал файлдарды files_count санына қарап ОЙДАН ШЫҒАРАТЫН
	// («Файл 1.pdf», сілтемесіз), сервердегі нақты тізімді ешқашан сұрамайтын.
	// Енді жоспардың өзін аламыз: оқу мақсаттары мен шын файлдар.
	const { data: plan, isLoading } = useKmzhDetail(planId ?? 0, open && !!planId)

	const files = [
		...(plan?.file ? [{ id: 'main', path: plan.file }] : []),
		...(plan?.files ?? []).map(f => ({ id: String(f.id), path: f.file }))
	].filter(f => f.path && f.path !== 'None')

	const objectives = (plan?.text ?? '').trim()
	// Көп жазбада text тақырыптың көшірмесі - оны екі рет көрсетудің мәні жоқ
	const hasObjectives = Boolean(objectives) && objectives !== (plan?.title ?? '').trim()

	return (
		<Modal
			open={open}
			onClose={onClose}
			title={lessonTitle || t('Қысқа мерзімді жоспар')}
		>
			{isLoading ? (
				<Loader />
			) : (
				<div className={s.content}>
					{plan && (
						<div className={s.meta}>
							{plan.grade ? <span>{tr(`${plan.grade}-сынып`, `${plan.grade} класс`)}</span> : null}
							{plan.quarter ? <span>{tr(`${plan.quarter}-тоқсан`, `${plan.quarter} четверть`)}</span> : null}
							{plan.hour ? <span>{tr(`${plan.hour} сағат`, `${plan.hour} ч`)}</span> : null}
						</div>
					)}

					{hasObjectives && (
						<section className={s.block}>
							<h4 className={s.blockTitle}>{t('Оқу мақсаттары')}</h4>
							<p className={s.objectives}>{objectives}</p>
						</section>
					)}

					<section className={s.block}>
						<h4 className={s.blockTitle}>{t('Файлдар')}</h4>
						{files.length === 0 ? (
							<div className={s.empty}>
								{t('Бұл жоспарға тіркелген файл жоқ.')}
								{hasObjectives
									? t(' Мазмұны жоғарыда — оқу мақсаттары бөлімінде.')
									: ''}
							</div>
						) : (
							<ul className={s.list}>
								{files.map(f => (
									<LessonPlanFile
										key={f.id}
										file={{
											id: f.id,
											name: fileNameOf(f.path, plan?.title),
											url: toFileUrl(f.path)
										}}
									/>
								))}
							</ul>
						)}
					</section>
				</div>
			)}
		</Modal>
	)
}
