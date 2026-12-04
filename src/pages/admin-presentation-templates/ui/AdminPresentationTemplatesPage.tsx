import {
	presentationTemplateApi,
	useAdminPresentationTemplates,
	useCreatePresentationTemplate,
	useDeletePresentationTemplate,
	useReplacePresentationTemplateFile,
	useRerenderTemplatePreview,
	useUpdatePresentationTemplate,
	type AdminPresentationTemplateDTO
} from '@/entities/presentation-template'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ConfirmModal } from '@/shared/ui/confirm-modal'
import { ErrorState } from '@/shared/ui/error-state'
import { Loader } from '@/shared/ui/loader'
import { Modal } from '@/shared/ui/modal'
import { isAxiosError } from 'axios'
import { clsx } from 'clsx'
import {
	Download,
	Eye,
	EyeOff,
	ImageOff,
	LayoutTemplate,
	Pencil,
	Plus,
	RefreshCw,
	Trash2
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import s from './AdminPresentationTemplatesPage.module.scss'

import { t as tt, tr } from '@/shared/i18n'
const MAX_SIZE_MB = 30

const errorText = (err: unknown, fallback: string) => {
	if (isAxiosError(err)) {
		const detail = err.response?.data?.detail
		if (typeof detail === 'string') return detail
		if (err.code === 'ECONNABORTED') return tr('Сервер ұзақ жауап бермеді', 'Сервер долго не отвечал')
	}
	return fallback
}

const checkFile = (file: File | null): string | null => {
	if (!file) return tr('Файлды таңдаңыз', 'Выберите файл')
	if (!file.name.toLowerCase().endsWith('.pptx')) return tr('Тек .pptx файл', 'Только файл .pptx')
	if (file.size > MAX_SIZE_MB * 1024 * 1024)
		return tr(`Файл ${MAX_SIZE_MB} МБ-тан аспауы керек`, `Файл — не больше ${MAX_SIZE_MB} МБ`)
	return null
}

// ---------------------------------------------------------------------------
// form (create + edit share it)
// ---------------------------------------------------------------------------

interface FormValues {
	name: string
	subject: string
	description: string
	sortOrder: string
	file: File | null
}

const TemplateForm = ({
	initial,
	requireFile,
	submitLabel,
	loading,
	onSubmit,
	onCancel
}: {
	initial: FormValues
	requireFile: boolean
	submitLabel: string
	loading: boolean
	onSubmit: (values: FormValues) => void
	onCancel: () => void
}) => {
	const [values, setValues] = useState(initial)
	const [error, setError] = useState<string | null>(null)
	const set = (patch: Partial<FormValues>) =>
		setValues(v => ({ ...v, ...patch }))

	const submit = (e: FormEvent) => {
		e.preventDefault()
		if (!values.name.trim()) return setError(tr('Атауын жазыңыз', 'Введите название'))
		if (requireFile || values.file) {
			const fileError = checkFile(values.file)
			if (fileError) return setError(fileError)
		}
		setError(null)
		onSubmit(values)
	}

	return (
		<form
			className={s.form}
			onSubmit={submit}
		>
			<label className={s.field}>
				<span>{tt('Атауы *')}</span>
				<input
					value={values.name}
					onChange={e => set({ name: e.target.value })}
					maxLength={150}
					placeholder={tt('Мысалы: Көк минимализм')}
					autoFocus
				/>
			</label>
			<label className={s.field}>
				<span>{tt('Пән немесе санат')}</span>
				<input
					value={values.subject}
					onChange={e => set({ subject: e.target.value })}
					maxLength={100}
					placeholder={tt('Математика, Бастауыш сынып, Жалпы…')}
				/>
			</label>
			<label className={s.field}>
				<span>{tt('Сипаттама')}</span>
				<textarea
					value={values.description}
					onChange={e => set({ description: e.target.value })}
					maxLength={2000}
					rows={3}
					placeholder={tt('Мұғалімге көрінеді: қай сабаққа лайық, ерекшелігі')}
				/>
			</label>
			<label className={s.field}>
				<span>{tt('Реті (кіші сан — бірінші)')}</span>
				<input
					type="number"
					value={values.sortOrder}
					onChange={e => set({ sortOrder: e.target.value })}
				/>
			</label>
			<label className={s.field}>
				<span>{requireFile ? tt('Шаблон файлы (.pptx) *') : tt('Файлды ауыстыру (.pptx)')}</span>
				<input
					type="file"
					accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
					onChange={e => set({ file: e.target.files?.[0] ?? null })}
				/>
				<small>
					{tr(
						`PowerPoint-та дайындалған файл: фон, қаріптер, түстер, слайд макеттері (Титулдық, Тақырып және мәтін…). Ең көбі ${MAX_SIZE_MB} МБ.`,
						`Файл из PowerPoint: фон, шрифты, цвета, макеты слайдов (Титульный, Заголовок и текст…). До ${MAX_SIZE_MB} МБ.`
					)}
				</small>
			</label>

			{error && (
				<p
					className={s.formError}
					role="alert"
				>
					{error}
				</p>
			)}
			{loading && (
				<p className={s.formHint}>
					{tt('Файл тексеріліп, алдын ала көрінісі жасалуда — бірнеше секунд…')}
				</p>
			)}

			<div className={s.formActions}>
				<Button
					type="button"
					variant="outline"
					onClick={onCancel}
					disabled={loading}
				>
					{tt('Болдырмау')}
				</Button>
				<Button
					type="submit"
					loading={loading}
				>
					{submitLabel}
				</Button>
			</div>
		</form>
	)
}

const EMPTY_FORM: FormValues = {
	name: '',
	subject: '',
	description: '',
	sortOrder: '0',
	file: null
}

// ---------------------------------------------------------------------------
// page
// ---------------------------------------------------------------------------

export const AdminPresentationTemplatesPage = () => {
	const { data, isLoading, isError, refetch } = useAdminPresentationTemplates()
	const create = useCreatePresentationTemplate()
	const update = useUpdatePresentationTemplate()
	const replaceFile = useReplacePresentationTemplateFile()
	const rerender = useRerenderTemplatePreview()
	const remove = useDeletePresentationTemplate()

	const [creating, setCreating] = useState(false)
	const [editing, setEditing] = useState<AdminPresentationTemplateDTO | null>(
		null
	)
	const [deleting, setDeleting] = useState<AdminPresentationTemplateDTO | null>(
		null
	)

	const handleCreate = async (v: FormValues) => {
		try {
			const t = await create.mutateAsync({
				file: v.file!,
				name: v.name.trim(),
				subject: v.subject.trim() || undefined,
				description: v.description.trim() || undefined
			})
			const order = Number(v.sortOrder) || 0
			if (order !== 0) {
				await update.mutateAsync({ id: t.id, payload: { sort_order: order } })
			}
			toast.success(
				t.preview_url
					? tt('Шаблон қосылды')
					: tt('Шаблон қосылды, бірақ алдын ала көрінісі жасалмады')
			)
			setCreating(false)
		} catch (err) {
			toast.error(errorText(err, tr('Шаблонды қосу мүмкін болмады', 'Не удалось добавить шаблон')))
		}
	}

	const handleEdit = async (v: FormValues) => {
		if (!editing) return
		try {
			await update.mutateAsync({
				id: editing.id,
				payload: {
					name: v.name.trim(),
					subject: v.subject.trim() || null,
					description: v.description.trim() || null,
					sort_order: Number(v.sortOrder) || 0
				}
			})
			if (v.file) {
				await replaceFile.mutateAsync({ id: editing.id, file: v.file })
			}
			toast.success(tt('Сақталды'))
			setEditing(null)
		} catch (err) {
			toast.error(errorText(err, tr('Сақтау мүмкін болмады', 'Не удалось сохранить')))
		}
	}

	const toggleActive = async (t: AdminPresentationTemplateDTO) => {
		try {
			await update.mutateAsync({
				id: t.id,
				payload: { is_active: !t.is_active }
			})
			toast.success(
				t.is_active ? tt('Мұғалімдерден жасырылды') : tt('Мұғалімдерге көрсетілді')
			)
		} catch (err) {
			toast.error(errorText(err, tr('Өзгерту мүмкін болмады', 'Не удалось изменить')))
		}
	}

	const handleRerender = async (t: AdminPresentationTemplateDTO) => {
		try {
			const r = await rerender.mutateAsync(t.id)
			if (r.preview_url) toast.success(tt('Алдын ала көрінісі жаңартылды'))
			else toast.error(tt('Алдын ала көрінісін жасау тағы да сәтсіз болды'))
		} catch (err) {
			toast.error(errorText(err, tr('Жаңарту мүмкін болмады', 'Не удалось обновить')))
		}
	}

	const handleDownload = async (t: AdminPresentationTemplateDTO) => {
		try {
			await presentationTemplateApi.download(
				t.id,
				t.original_filename || `${t.name}.pptx`
			)
		} catch (err) {
			toast.error(errorText(err, tr('Жүктеп алу мүмкін болмады', 'Не удалось скачать')))
		}
	}

	const handleDelete = async () => {
		if (!deleting) return
		try {
			await remove.mutateAsync(deleting.id)
			toast.success(tt('Шаблон жойылды'))
			setDeleting(null)
		} catch (err) {
			toast.error(errorText(err, tr('Жою мүмкін болмады', 'Не удалось удалить')))
		}
	}

	const templates = data ?? []
	const activeCount = templates.filter(t => t.is_active).length

	return (
		<div className={s.page}>
			<header className={s.header}>
				<div>
					<h1 className={s.title}>{tt('Презентация шаблондары')}</h1>
					<p className={s.subtitle}>
						{tr(
							'PowerPoint-та жасалған дизайн үлгілері (.pptx). Мұғалім ЖИ арқылы презентация жасағанда осы шаблондардың бірін таңдайды. Жасырын шаблондарды мұғалімдер көрмейді.',
							'Дизайн-шаблоны из PowerPoint (.pptx). Учитель выбирает один из них, когда создаёт презентацию с ИИ. Скрытые шаблоны учителя не видят.'
						)}
					</p>
				</div>
				<Button onClick={() => setCreating(true)}>
					<Plus size={18} />
					{tt('Шаблон қосу')}
				</Button>
			</header>

			{isLoading ? (
				<Loader text={tt('Шаблондар жүктелуде…')} />
			) : isError ? (
				<ErrorState handleRetry={() => void refetch()} />
			) : templates.length === 0 ? (
				<div className={s.empty}>
					<LayoutTemplate size={40} />
					<p className={s.emptyTitle}>{tt('Әзірге шаблон жоқ')}</p>
					<p className={s.emptyText}>
						{tr(
							'PowerPoint-та фоны, қаріптері мен түстері дайын файлды сақтап (.pptx), осында жүктеңіз.',
							'Сохраните в PowerPoint файл с готовым фоном, шрифтами и цветами (.pptx) и загрузите сюда.'
						)}
					</p>
					<Button onClick={() => setCreating(true)}>
						<Plus size={18} />
						{tt('Алғашқы шаблонды қосу')}
					</Button>
				</div>
			) : (
				<>
					<p className={s.count}>
						{tr(`Барлығы ${templates.length}, мұғалімдерге көрінетіні ${activeCount}`, `Всего ${templates.length}, видят учителя: ${activeCount}`)}
					</p>
					<ul className={s.grid}>
						{templates.map(t => (
							<li
								key={t.id}
								className={clsx(s.card, !t.is_active && s.cardHidden)}
							>
								<div className={s.preview}>
									{t.preview_url ? (
										<img
											src={t.preview_url}
											alt={t.name}
											loading="lazy"
										/>
									) : (
										<div className={s.noPreview}>
											<ImageOff size={28} />
											<span>{tt('Алдын ала көрінісі жоқ')}</span>
											<button
												type="button"
												onClick={() => handleRerender(t)}
												disabled={rerender.isPending}
											>
												<RefreshCw size={14} /> {tt('Қайта жасау')}
											</button>
										</div>
									)}
								</div>
								<div className={s.body}>
									<div className={s.nameRow}>
										<h3 className={s.name}>{t.name}</h3>
										{!t.is_active && <Badge tone="neutral">{tt('Жасырын')}</Badge>}
									</div>
									{t.subject && <Badge tone="info">{t.subject}</Badge>}
									{t.description && (
										<p className={s.description}>{t.description}</p>
									)}
									<p className={s.meta}>
										{tr(`${t.layout_count} макет · реті ${t.sort_order}`, `макетов: ${t.layout_count} · порядок ${t.sort_order}`)}
										{t.original_filename ? ` · ${t.original_filename}` : ''}
									</p>
								</div>
								<div className={s.actions}>
									<button
										type="button"
										className={s.iconButton}
										onClick={() => toggleActive(t)}
										title={t.is_active ? tt('Мұғалімдерден жасыру') : tt('Мұғалімдерге көрсету')}
									>
										{t.is_active ? <Eye size={18} /> : <EyeOff size={18} />}
									</button>
									<button
										type="button"
										className={s.iconButton}
										onClick={() => setEditing(t)}
										title={tt('Өңдеу')}
									>
										<Pencil size={18} />
									</button>
									<button
										type="button"
										className={s.iconButton}
										onClick={() => handleDownload(t)}
										title={tt('Файлды жүктеп алу')}
									>
										<Download size={18} />
									</button>
									{t.preview_url && (
										<button
											type="button"
											className={s.iconButton}
											onClick={() => handleRerender(t)}
											disabled={rerender.isPending}
											title={tt('Алдын ала көрінісін жаңарту')}
										>
											<RefreshCw size={18} />
										</button>
									)}
									<span className={s.spacer} />
									<button
										type="button"
										className={clsx(s.iconButton, s.danger)}
										onClick={() => setDeleting(t)}
										title={tt('Жою')}
									>
										<Trash2 size={18} />
									</button>
								</div>
							</li>
						))}
					</ul>
				</>
			)}

			<Modal
				open={creating}
				onClose={() => !create.isPending && setCreating(false)}
				title={tt('Жаңа шаблон')}
			>
				{creating && (
					<TemplateForm
						initial={EMPTY_FORM}
						requireFile
						submitLabel={tt('Қосу')}
						loading={create.isPending || update.isPending}
						onSubmit={handleCreate}
						onCancel={() => setCreating(false)}
					/>
				)}
			</Modal>

			<Modal
				open={Boolean(editing)}
				onClose={() =>
					!(update.isPending || replaceFile.isPending) && setEditing(null)
				}
				title={tt('Шаблонды өңдеу')}
			>
				{editing && (
					<TemplateForm
						key={editing.id}
						initial={{
							name: editing.name,
							subject: editing.subject ?? '',
							description: editing.description ?? '',
							sortOrder: String(editing.sort_order),
							file: null
						}}
						requireFile={false}
						submitLabel={tt('Сақтау')}
						loading={update.isPending || replaceFile.isPending}
						onSubmit={handleEdit}
						onCancel={() => setEditing(null)}
					/>
				)}
			</Modal>

			<ConfirmModal
				open={Boolean(deleting)}
				onClose={() => setDeleting(null)}
				onConfirm={handleDelete}
				title={tt('Шаблонды жою')}
				message={tr(`«${deleting?.name ?? ''}» шаблоны мен оның файлы біржола жойылады.`, `Шаблон «${deleting?.name ?? ''}» и его файл будут удалены навсегда.`)}
				confirmText={tt('Жою')}
				variant="danger"
				loading={remove.isPending}
			/>
		</div>
	)
}

export default AdminPresentationTemplatesPage
