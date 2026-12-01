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

const MAX_SIZE_MB = 30

const errorText = (err: unknown, fallback: string) => {
	if (isAxiosError(err)) {
		const detail = err.response?.data?.detail
		if (typeof detail === 'string') return detail
		if (err.code === 'ECONNABORTED') return 'Сервер ұзақ жауап бермеді'
	}
	return fallback
}

const checkFile = (file: File | null): string | null => {
	if (!file) return 'Файлды таңдаңыз'
	if (!file.name.toLowerCase().endsWith('.pptx')) return 'Тек .pptx файл'
	if (file.size > MAX_SIZE_MB * 1024 * 1024)
		return `Файл ${MAX_SIZE_MB} МБ-тан аспауы керек`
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
		if (!values.name.trim()) return setError('Атауын жазыңыз')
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
				<span>Атауы *</span>
				<input
					value={values.name}
					onChange={e => set({ name: e.target.value })}
					maxLength={150}
					placeholder="Мысалы: Көк минимализм"
					autoFocus
				/>
			</label>
			<label className={s.field}>
				<span>Пән немесе санат</span>
				<input
					value={values.subject}
					onChange={e => set({ subject: e.target.value })}
					maxLength={100}
					placeholder="Математика, Бастауыш сынып, Жалпы…"
				/>
			</label>
			<label className={s.field}>
				<span>Сипаттама</span>
				<textarea
					value={values.description}
					onChange={e => set({ description: e.target.value })}
					maxLength={2000}
					rows={3}
					placeholder="Мұғалімге көрінеді: қай сабаққа лайық, ерекшелігі"
				/>
			</label>
			<label className={s.field}>
				<span>Реті (кіші сан — бірінші)</span>
				<input
					type="number"
					value={values.sortOrder}
					onChange={e => set({ sortOrder: e.target.value })}
				/>
			</label>
			<label className={s.field}>
				<span>{requireFile ? 'Шаблон файлы (.pptx) *' : 'Файлды ауыстыру (.pptx)'}</span>
				<input
					type="file"
					accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
					onChange={e => set({ file: e.target.files?.[0] ?? null })}
				/>
				<small>
					PowerPoint-та дайындалған файл: фон, қаріптер, түстер, слайд
					макеттері (Титулдық, Тақырып және мәтін…). Ең көбі {MAX_SIZE_MB} МБ.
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
					Файл тексеріліп, алдын ала көрінісі жасалуда — бірнеше секунд…
				</p>
			)}

			<div className={s.formActions}>
				<Button
					type="button"
					variant="outline"
					onClick={onCancel}
					disabled={loading}
				>
					Болдырмау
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
					? 'Шаблон қосылды'
					: 'Шаблон қосылды, бірақ алдын ала көрінісі жасалмады'
			)
			setCreating(false)
		} catch (err) {
			toast.error(errorText(err, 'Шаблонды қосу мүмкін болмады'))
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
			toast.success('Сақталды')
			setEditing(null)
		} catch (err) {
			toast.error(errorText(err, 'Сақтау мүмкін болмады'))
		}
	}

	const toggleActive = async (t: AdminPresentationTemplateDTO) => {
		try {
			await update.mutateAsync({
				id: t.id,
				payload: { is_active: !t.is_active }
			})
			toast.success(
				t.is_active ? 'Мұғалімдерден жасырылды' : 'Мұғалімдерге көрсетілді'
			)
		} catch (err) {
			toast.error(errorText(err, 'Өзгерту мүмкін болмады'))
		}
	}

	const handleRerender = async (t: AdminPresentationTemplateDTO) => {
		try {
			const r = await rerender.mutateAsync(t.id)
			if (r.preview_url) toast.success('Алдын ала көрінісі жаңартылды')
			else toast.error('Алдын ала көрінісін жасау тағы да сәтсіз болды')
		} catch (err) {
			toast.error(errorText(err, 'Жаңарту мүмкін болмады'))
		}
	}

	const handleDownload = async (t: AdminPresentationTemplateDTO) => {
		try {
			await presentationTemplateApi.download(
				t.id,
				t.original_filename || `${t.name}.pptx`
			)
		} catch (err) {
			toast.error(errorText(err, 'Жүктеп алу мүмкін болмады'))
		}
	}

	const handleDelete = async () => {
		if (!deleting) return
		try {
			await remove.mutateAsync(deleting.id)
			toast.success('Шаблон жойылды')
			setDeleting(null)
		} catch (err) {
			toast.error(errorText(err, 'Жою мүмкін болмады'))
		}
	}

	const templates = data ?? []
	const activeCount = templates.filter(t => t.is_active).length

	return (
		<div className={s.page}>
			<header className={s.header}>
				<div>
					<h1 className={s.title}>Презентация шаблондары</h1>
					<p className={s.subtitle}>
						PowerPoint-та жасалған дизайн үлгілері (.pptx). Мұғалім ЖИ арқылы
						презентация жасағанда осы шаблондардың бірін таңдайды. Жасырын
						шаблондарды мұғалімдер көрмейді.
					</p>
				</div>
				<Button onClick={() => setCreating(true)}>
					<Plus size={18} />
					Шаблон қосу
				</Button>
			</header>

			{isLoading ? (
				<Loader text="Шаблондар жүктелуде…" />
			) : isError ? (
				<ErrorState handleRetry={() => void refetch()} />
			) : templates.length === 0 ? (
				<div className={s.empty}>
					<LayoutTemplate size={40} />
					<p className={s.emptyTitle}>Әзірге шаблон жоқ</p>
					<p className={s.emptyText}>
						PowerPoint-та фоны, қаріптері мен түстері дайын файлды сақтап
						(.pptx), осында жүктеңіз.
					</p>
					<Button onClick={() => setCreating(true)}>
						<Plus size={18} />
						Алғашқы шаблонды қосу
					</Button>
				</div>
			) : (
				<>
					<p className={s.count}>
						Барлығы {templates.length}, мұғалімдерге көрінетіні {activeCount}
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
											<span>Алдын ала көрінісі жоқ</span>
											<button
												type="button"
												onClick={() => handleRerender(t)}
												disabled={rerender.isPending}
											>
												<RefreshCw size={14} /> Қайта жасау
											</button>
										</div>
									)}
								</div>
								<div className={s.body}>
									<div className={s.nameRow}>
										<h3 className={s.name}>{t.name}</h3>
										{!t.is_active && <Badge tone="neutral">Жасырын</Badge>}
									</div>
									{t.subject && <Badge tone="info">{t.subject}</Badge>}
									{t.description && (
										<p className={s.description}>{t.description}</p>
									)}
									<p className={s.meta}>
										{t.layout_count} макет · реті {t.sort_order}
										{t.original_filename ? ` · ${t.original_filename}` : ''}
									</p>
								</div>
								<div className={s.actions}>
									<button
										type="button"
										className={s.iconButton}
										onClick={() => toggleActive(t)}
										title={t.is_active ? 'Мұғалімдерден жасыру' : 'Мұғалімдерге көрсету'}
									>
										{t.is_active ? <Eye size={18} /> : <EyeOff size={18} />}
									</button>
									<button
										type="button"
										className={s.iconButton}
										onClick={() => setEditing(t)}
										title="Өңдеу"
									>
										<Pencil size={18} />
									</button>
									<button
										type="button"
										className={s.iconButton}
										onClick={() => handleDownload(t)}
										title="Файлды жүктеп алу"
									>
										<Download size={18} />
									</button>
									{t.preview_url && (
										<button
											type="button"
											className={s.iconButton}
											onClick={() => handleRerender(t)}
											disabled={rerender.isPending}
											title="Алдын ала көрінісін жаңарту"
										>
											<RefreshCw size={18} />
										</button>
									)}
									<span className={s.spacer} />
									<button
										type="button"
										className={clsx(s.iconButton, s.danger)}
										onClick={() => setDeleting(t)}
										title="Жою"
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
				title="Жаңа шаблон"
			>
				{creating && (
					<TemplateForm
						initial={EMPTY_FORM}
						requireFile
						submitLabel="Қосу"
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
				title="Шаблонды өңдеу"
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
						submitLabel="Сақтау"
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
				title="Шаблонды жою"
				message={`«${deleting?.name ?? ''}» шаблоны мен оның файлы біржола жойылады.`}
				confirmText="Жою"
				variant="danger"
				loading={remove.isPending}
			/>
		</div>
	)
}

export default AdminPresentationTemplatesPage
