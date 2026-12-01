import { presentationApi, presentationKeys } from '@/entities/presentation'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Modal } from '@/shared/ui/modal'
import { useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { FileText, Upload } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { useUploadPresentationStore } from '../../../model/useUploadPresentationStore'
import s from './UploadPresentationModal.module.scss'

import { t, tr } from '@/shared/i18n'
const ALLOWED_EXTENSIONS = ['.pdf', '.pptx']
const MAX_SIZE_BYTES = 50 * 1024 * 1024

export const UploadPresentationModal = () => {
    const { isOpen, closeModal } = useUploadPresentationStore()
    const queryClient = useQueryClient()
    const fileInputRef = useRef<HTMLInputElement>(null)

    const [file, setFile] = useState<File | null>(null)
    const [title, setTitle] = useState('')
    const [isDragOver, setIsDragOver] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [isSubmitting, setIsSubmitting] = useState(false)

    const resetForm = useCallback(() => {
        setFile(null)
        setTitle('')
        setError(null)
        setIsSubmitting(false)
    }, [])

    const handleClose = useCallback(() => {
        resetForm()
        closeModal()
    }, [resetForm, closeModal])

    const validateAndSetFile = (candidate: File) => {
        const ext = candidate.name.slice(candidate.name.lastIndexOf('.')).toLowerCase()
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
            setError(tr('Тек PDF немесе PPTX форматын жүктей аласыз', 'Можно загрузить только PDF или PPTX'))
            return
        }
        if (candidate.size > MAX_SIZE_BYTES) {
            setError(tr('Файл көлемі 50МБ-тан аспауы керек', 'Размер файла — не больше 50 МБ'))
            return
        }
        setError(null)
        setFile(candidate)
    }

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault()
        setIsDragOver(true)
    }

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault()
        setIsDragOver(false)
    }

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault()
        setIsDragOver(false)
        const dropped = e.dataTransfer.files[0]
        if (dropped) validateAndSetFile(dropped)
    }

    const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = e.target.files?.[0]
        if (selected) validateAndSetFile(selected)
        e.target.value = ''
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!file) {
            setError(tr('Файлды таңдаңыз', 'Выберите файл'))
            return
        }

        try {
            setIsSubmitting(true)
            await presentationApi.uploadPresentation(file, title || undefined)
            await queryClient.invalidateQueries({ queryKey: presentationKeys.lists() })
            toast.success(t('Презентация жүктелді, өңделіп жатыр'))
            handleClose()
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || t('Жүктеу кезінде қате орын алды'))
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <Modal open={isOpen} onClose={handleClose} title={t('Презентация жүктеу')}>
            <form onSubmit={handleSubmit} className={s.form}>
                <Input
                    label={t('Атауы')}
                    placeholder={t('Мысалы: Фотосинтез, 7 сынып')}
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                />

                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.pptx"
                    onChange={handleFileInputChange}
                    style={{ display: 'none' }}
                />

                {file ? (
                    <div className={s.fileSelected}>
                        <FileText size={20} />
                        <span className={s.fileName}>{file.name}</span>
                        <button
                            type="button"
                            className={s.fileRemove}
                            onClick={() => setFile(null)}
                        >
                            ✕
                        </button>
                    </div>
                ) : (
                    <div
                        className={clsx(s.dropzone, isDragOver && s.dragOver, error && s.hasError)}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <Upload className={s.dropzoneIcon} />
                        <span className={s.dropzoneTitle}>{t('Файлды осында сүйреңіз немесе таңдаңыз')}</span>
                        <span className={s.dropzoneHint}>{t('PDF немесе PPTX, 50МБ-қа дейін')}</span>
                    </div>
                )}

                {error && <span className={s.error}>{error}</span>}

                <div className={s.actions}>
                    <Button type="submit" variant="primary" loading={isSubmitting} disabled={!file}>
                        {t('Жүктеу')}
                    </Button>
                </div>
            </form>
        </Modal>
    )
}
