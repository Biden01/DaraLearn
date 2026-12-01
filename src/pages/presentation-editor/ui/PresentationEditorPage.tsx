import { presentationKeys, usePresentation } from '@/entities/presentation'
import { editorApi, type DraftSlide, type SlideType } from '@/features/edit-presentation'
import { TemplatePicker } from '@/features/select-presentation-template'
import { Button } from '@/shared/ui/button'
import { Loader } from '@/shared/ui/loader'
import { useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { clsx } from 'clsx'
import {
	ArrowDown,
	ArrowLeft,
	ArrowUp,
	Copy,
	Download,
	Loader2,
	MonitorPlay,
	Plus,
	Save,
	Sparkles,
	Trash2
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useNavigate, useParams } from 'react-router-dom'
import s from './PresentationEditorPage.module.scss'

import { t as tt, tr } from '@/shared/i18n'
/** A slide in the editor: the draft slide plus where its rendered image is. */
interface EditSlide extends DraftSlide {
	key: string
	/** index in the last rendered slide images; null for new / changed slides */
	image: number | null
}

const TYPE_LABEL: Record<SlideType, string> = {
	title: tt('Титул'),
	content: tt('Мәтін'),
	two_column: tt('Екі баған')
}

const lines = (v?: string[]) => (v ?? []).join('\n')
const toLines = (v: string) =>
	v
		.split('\n')
		.map(x => x.trim())
		.filter(Boolean)

let keySeq = 0
const nextKey = () => `s${++keySeq}`

const errorText = (err: unknown, fallback: string) => {
	if (isAxiosError(err)) {
		const d = err.response?.data?.detail
		if (d === 'not_editable') return tr('Бұл презентацияны өңдеу мүмкін емес (жүктелген файл).', 'Эту презентацию нельзя редактировать (загруженный файл).')
		if (d === 'still_processing') return tr('Слайдтар әлі өңделуде, сәл күтіңіз.', 'Слайды ещё обрабатываются, подождите немного.')
		if (d === 'ai_failed') return tr('ЖИ жауап бере алмады. Қайталап көріңіз.', 'ИИ не смог ответить. Попробуйте ещё раз.')
		if (typeof d === 'string') return d
	}
	return fallback
}

export const PresentationEditorPage = () => {
	const { id: idParam } = useParams()
	const id = Number(idParam)
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const { data: presentation } = usePresentation(Number.isFinite(id) ? id : undefined, {
		pollWhileProcessing: true
	})

	const [loadError, setLoadError] = useState<string | null>(null)
	const [title, setTitle] = useState('')
	const [templateId, setTemplateId] = useState<number | null>(null)
	const [slides, setSlides] = useState<EditSlide[]>([])
	const [current, setCurrent] = useState(0)
	const [dirty, setDirty] = useState(false)
	const [saving, setSaving] = useState(false)
	const [waiting, setWaiting] = useState(false)
	const [instruction, setInstruction] = useState('')
	const [rewriting, setRewriting] = useState(false)
	const loaded = useRef(false)

	const load = useCallback(async () => {
		try {
			const d = await editorApi.getDraft(id)
			setTitle(d.title)
			setTemplateId(d.template_id)
			setSlides(d.slides.map((sl, i) => ({ ...sl, key: nextKey(), image: i })))
			setCurrent(c => Math.min(c, Math.max(0, d.slides.length - 1)))
			setDirty(false)
			loaded.current = true
		} catch (err) {
			setLoadError(errorText(err, tr('Презентацияны ашу мүмкін болмады.', 'Не удалось открыть презентацию.')))
		}
	}, [id])

	useEffect(() => {
		void load()
	}, [load])

	// After saving, wait for the new slide images, then reload the draft.
	useEffect(() => {
		if (waiting && presentation && presentation.status !== 'processing') {
			setWaiting(false)
			if (presentation.status === 'ready') {
				toast.success(tt('Сақталды. Слайдтар жаңартылды'))
				void load()
			} else {
				toast.error(presentation.error_message || tt('Слайдтарды өңдеу кезінде қате шықты'))
			}
		}
	}, [waiting, presentation, load])

	// Don't lose edits by closing the tab.
	useEffect(() => {
		if (!dirty) return
		const h = (e: BeforeUnloadEvent) => {
			e.preventDefault()
		}
		window.addEventListener('beforeunload', h)
		return () => window.removeEventListener('beforeunload', h)
	}, [dirty])

	const imageUrls = presentation?.slide_urls ?? []
	const slide = slides[current]

	const update = (patch: Partial<DraftSlide>) => {
		setSlides(list => list.map((sl, i) => (i === current ? { ...sl, ...patch, image: null } : sl)))
		setDirty(true)
	}

	const move = (from: number, to: number) => {
		if (to < 0 || to >= slides.length) return
		setSlides(list => {
			const copy = [...list]
			const [it] = copy.splice(from, 1)
			copy.splice(to, 0, it)
			return copy
		})
		setCurrent(to)
		setDirty(true)
	}

	const remove = (i: number) => {
		if (slides.length <= 1) return toast.error(tt('Кемінде бір слайд қалуы керек'))
		setSlides(list => list.filter((_, k) => k !== i))
		setCurrent(c => Math.max(0, Math.min(c, slides.length - 2)))
		setDirty(true)
	}

	const add = (after: number, from?: EditSlide) => {
		const fresh: EditSlide = from
			? { ...from, key: nextKey(), image: null }
			: { type: 'content', title: tt('Жаңа слайд'), content: [tr('Мәтін', 'Текст')], key: nextKey(), image: null }
		setSlides(list => [...list.slice(0, after + 1), fresh, ...list.slice(after + 1)])
		setCurrent(after + 1)
		setDirty(true)
	}

	const changeType = (type: SlideType) => {
		if (!slide || slide.type === type) return
		const body = [...(slide.content ?? []), ...(slide.left_content ?? []), ...(slide.right_content ?? [])]
		if (type === 'title') update({ type, subtitle: slide.subtitle ?? body[0] ?? '' })
		else if (type === 'two_column') {
			const half = Math.ceil(body.length / 2)
			update({ type, left_content: body.slice(0, half), right_content: body.slice(half) })
		} else update({ type, content: body.length ? body : slide.subtitle ? [slide.subtitle] : [] })
	}

	const rewrite = async () => {
		if (!slide || instruction.trim().length < 2) return
		setRewriting(true)
		try {
			const { key: _k, image: _i, ...plain } = slide
			const next = await editorApi.rewriteSlide(id, plain, instruction.trim())
			update(next)
			setInstruction('')
			toast.success(tt('Слайд қайта жазылды. Тексеріп, «Сақтау» басыңыз'))
		} catch (err) {
			toast.error(errorText(err, tr('ЖИ жауап бере алмады', 'ИИ не смог ответить')))
		} finally {
			setRewriting(false)
		}
	}

	const save = async () => {
		setSaving(true)
		try {
			await editorApi.saveDraft(id, {
				template_id: templateId,
				title,
				slides: slides.map(({ key: _k, image: _i, ...plain }) => plain)
			})
			setDirty(false)
			setWaiting(true)
			await queryClient.invalidateQueries({ queryKey: presentationKeys.detail(id) })
			await queryClient.invalidateQueries({ queryKey: presentationKeys.lists() })
		} catch (err) {
			toast.error(errorText(err, tr('Сақтау мүмкін болмады', 'Не удалось сохранить')))
		} finally {
			setSaving(false)
		}
	}

	const download = async () => {
		if (dirty) return toast(tt('Алдымен өзгерістерді сақтаңыз'), { icon: '💾' })
		try {
			await editorApi.download(id, title)
		} catch (err) {
			toast.error(errorText(err, tr('Жүктеп алу мүмкін болмады', 'Не удалось скачать')))
		}
	}

	const busy = saving || waiting || presentation?.status === 'processing'
	const thumb = useMemo(
		() => (sl: EditSlide) => (sl.image !== null && imageUrls[sl.image] ? imageUrls[sl.image] : null),
		[imageUrls]
	)

	if (loadError) {
		return (
			<div className={s.message}>
				<p>{loadError}</p>
				<Link to="/presentations">{tt('← Менің презентацияларым')}</Link>
			</div>
		)
	}
	if (!loaded.current) return <Loader text={tt('Презентация ашылуда…')} />

	return (
		<div className={s.page}>
			<header className={s.header}>
				<button type="button" className={s.back} onClick={() => navigate('/presentations')}>
					<ArrowLeft size={18} />
				</button>
				<input
					className={s.titleInput}
					value={title}
					onChange={e => {
						setTitle(e.target.value)
						setDirty(true)
					}}
					maxLength={300}
					aria-label={tt('Презентация атауы')}
				/>
				<div className={s.picker}>
					<TemplatePicker
						mode="edit"
						value={templateId}
						onChange={v => {
							setTemplateId(v)
							setSlides(list => list.map(sl => ({ ...sl, image: null })))
							setDirty(true)
						}}
						disabled={busy}
					/>
				</div>
				<div className={s.headerActions}>
					<Button variant="outline" size="sm" onClick={download} disabled={busy}>
						<Download size={16} /> PPTX
					</Button>
					<Button size="sm" onClick={save} loading={saving} disabled={busy || !dirty}>
						<Save size={16} /> {tt('Сақтау')}
					</Button>
				</div>
			</header>

			{(waiting || presentation?.status === 'processing') && (
				<div className={s.banner}>
					<Loader2 size={16} className={s.spin} /> {tt('Слайдтар жаңартылуда… Бұл бірнеше секунд алады.')}
				</div>
			)}
			{dirty && !busy && <div className={clsx(s.banner, s.bannerWarn)}>{tt('Сақталмаған өзгерістер бар')}</div>}

			<div className={s.body}>
				<aside className={s.list} aria-label={tt('Слайдтар')}>
					{slides.map((sl, i) => {
						const t = thumb(sl)
						return (
							<div
								key={sl.key}
								className={clsx(s.item, i === current && s.itemActive)}
								onClick={() => setCurrent(i)}
								role="button"
								tabIndex={0}
								onKeyDown={e => e.key === 'Enter' && setCurrent(i)}
							>
								<span className={s.num}>{i + 1}</span>
								<span className={s.itemThumb}>
									{t ? <img src={t} alt="" /> : <span className={s.itemTitle}>{sl.title || '—'}</span>}
									{sl.image === null && <span className={s.changed}>{tt('өзгертілді')}</span>}
								</span>
								<span className={s.itemTools}>
									<button type="button" title={tt('Жоғары')} onClick={e => (e.stopPropagation(), move(i, i - 1))}>
										<ArrowUp size={14} />
									</button>
									<button type="button" title={tt('Төмен')} onClick={e => (e.stopPropagation(), move(i, i + 1))}>
										<ArrowDown size={14} />
									</button>
									<button type="button" title={tt('Көшірмесін жасау')} onClick={e => (e.stopPropagation(), add(i, sl))}>
										<Copy size={14} />
									</button>
									<button type="button" title={tt('Жою')} onClick={e => (e.stopPropagation(), remove(i))}>
										<Trash2 size={14} />
									</button>
								</span>
							</div>
						)
					})}
					<button type="button" className={s.addBtn} onClick={() => add(current)}>
						<Plus size={16} /> {tt('Слайд қосу')}
					</button>
				</aside>

				{slide && (
					<section className={s.editor}>
						<div className={s.preview}>
							{thumb(slide) ? (
								<img src={thumb(slide)!} alt={tr(`${current + 1}-слайд`, `Слайд ${current + 1}`)} />
							) : (
								<div className={s.previewEmpty}>
									<MonitorPlay size={28} />
									<span>{tt('Сақтағаннан кейін жаңа көрінісі шығады')}</span>
								</div>
							)}
						</div>

						<div className={s.form}>
							<div className={s.types} role="radiogroup" aria-label={tt('Слайд түрі')}>
								{(Object.keys(TYPE_LABEL) as SlideType[]).map(t => (
									<button
										type="button"
										key={t}
										role="radio"
										aria-checked={slide.type === t}
										className={clsx(s.type, slide.type === t && s.typeActive)}
										onClick={() => changeType(t)}
									>
										{TYPE_LABEL[t]}
									</button>
								))}
							</div>

							<label className={s.field}>
								<span>{tt('Тақырып')}</span>
								<input value={slide.title} maxLength={300} onChange={e => update({ title: e.target.value })} />
							</label>

							{slide.type === 'title' && (
								<label className={s.field}>
									<span>{tt('Тақырыпша')}</span>
									<input value={slide.subtitle ?? ''} onChange={e => update({ subtitle: e.target.value })} />
								</label>
							)}
							{slide.type === 'content' && (
								<label className={s.field}>
									<span>{tt('Мәтін (әр жол — жеке тармақ)')}</span>
									<textarea
										rows={8}
										value={lines(slide.content)}
										onChange={e => update({ content: toLines(e.target.value) })}
									/>
								</label>
							)}
							{slide.type === 'two_column' && (
								<div className={s.cols}>
									<label className={s.field}>
										<span>{tt('Сол баған')}</span>
										<textarea
											rows={7}
											value={lines(slide.left_content)}
											onChange={e => update({ left_content: toLines(e.target.value) })}
										/>
									</label>
									<label className={s.field}>
										<span>{tt('Оң баған')}</span>
										<textarea
											rows={7}
											value={lines(slide.right_content)}
											onChange={e => update({ right_content: toLines(e.target.value) })}
										/>
									</label>
								</div>
							)}

							<div className={s.ai}>
								<span className={s.aiLabel}>
									<Sparkles size={16} /> {tt('ЖИ-ден осы слайдты өзгертуді сұраңыз')}
								</span>
								<div className={s.aiRow}>
									<input
										value={instruction}
										onChange={e => setInstruction(e.target.value)}
										placeholder={tt('Мысалы: қысқартып жаз, мысал қос, 5-сыныпқа түсінікті ет')}
										maxLength={1000}
										onKeyDown={e => e.key === 'Enter' && void rewrite()}
									/>
									<Button size="sm" onClick={rewrite} loading={rewriting} disabled={instruction.trim().length < 2}>
										{tt('Өзгерту')}
									</Button>
								</div>
							</div>
						</div>
					</section>
				)}
			</div>
		</div>
	)
}

export default PresentationEditorPage
