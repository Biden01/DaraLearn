import { usePresentations, type PresentationDTO } from '@/entities/presentation'
import { UploadPresentationModal, useUploadPresentationStore } from '@/features/upload-presentation'
import { AIToolLayout } from '@/features/ai-tools/ui/AIToolLayout/AIToolLayout'
import { apiClient } from '@/shared/api/apiClient'
import { Button } from '@/shared/ui/button'
import { Container } from '@/shared/ui/container'
import { EmptyState } from '@/shared/ui/empty-state'
import { Loader } from '@/shared/ui/loader'
import { SectionTitle } from '@/shared/ui/section-title'
import { clsx } from 'clsx'
import { AlertCircle, Loader2, MonitorPlay, Pencil, Sparkles, Upload } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import s from './PresentationsListPage.module.scss'

import { t, tr } from '@/shared/i18n'
const STATUS_LABEL: Record<PresentationDTO['status'], string> = {
    processing: t('Өңделуде'),
    ready: t('Дайын'),
    failed: t('Қате')
}

const PresentationCard = ({ presentation }: { presentation: PresentationDTO }) => {
    const navigate = useNavigate()
    const [isStarting, setIsStarting] = useState(false)
    const isReady = presentation.status === 'ready'

    const handleShowInClass = async () => {
        try {
            setIsStarting(true)
            const { data } = await apiClient.post('/present/sessions', { presentation_id: presentation.id })
            navigate(`/present/show/${data.show_code}`)
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || t('Көрсетілімді бастау кезінде қате орын алды'))
        } finally {
            setIsStarting(false)
        }
    }

    return (
        <div className={s.card}>
            <div className={s.cardThumb}>
                {presentation.status === 'processing' && <Loader2 className={clsx(s.statusIcon, s.spin)} />}
                {presentation.status === 'failed' && <AlertCircle className={s.statusIcon} />}
                {isReady && presentation.slide_urls[0] ? (
                    <img src={presentation.slide_urls[0]} alt={presentation.title} className={s.thumbImage} />
                ) : (
                    <span className={clsx(s.statusBadge, s[presentation.status])}>
                        {STATUS_LABEL[presentation.status]}
                    </span>
                )}
            </div>

            <div className={s.cardBody}>
                <h3 className={s.cardTitle}>{presentation.title}</h3>
                <p className={s.cardMeta}>
                    {presentation.source === 'ai' ? t('ЖИ жасаған') : t('Жүктелген')} ·{' '}
                    {presentation.slide_count > 0 ? tr(`${presentation.slide_count} слайд`, `слайдов: ${presentation.slide_count}`) : STATUS_LABEL[presentation.status]}
                </p>
                {presentation.status === 'failed' && presentation.error_message && (
                    <p className={s.cardError}>{presentation.error_message}</p>
                )}
            </div>

            <div className={s.cardActions}>
                <Button
                    size="sm"
                    variant="outline"
                    disabled={!isReady || isStarting}
                    loading={isStarting}
                    title={isReady ? undefined : t('Презентация әлі дайын емес')}
                    onClick={handleShowInClass}
                >
                    <MonitorPlay size={16} />
                    {t('Сабақта көрсету')}
                </Button>
                {presentation.source === 'ai' && (
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={!isReady}
                        onClick={() => navigate(`/presentations/${presentation.id}/edit`)}
                    >
                        <Pencil size={16} />
                        {t('Өңдеу')}
                    </Button>
                )}
            </div>
        </div>
    )
}

export const PresentationsListPage = () => {
    const { data: presentations, isLoading } = usePresentations()
    const { openModal } = useUploadPresentationStore()

    return (
        <AIToolLayout>
            <Container className={s.page}>
                <div className={s.header}>
                    <SectionTitle title={t('Менің презентацияларым')} subtitle={t('Жүктеген немесе ЖИ жасаған презентацияларыңыз осында сақталады')} />
                    <div className={s.headerActions}>
                        <Button variant="outline" onClick={openModal}>
                            <Upload size={18} />
                            {t('Жүктеу')}
                        </Button>
                        <Link to="/ai-preza">
                            <Button variant="primary">
                                <Sparkles size={18} />
                                {t('ЖИ-мен жасау')}
                            </Button>
                        </Link>
                    </div>
                </div>

                {isLoading ? (
                    <Loader />
                ) : presentations && presentations.length > 0 ? (
                    <div className={s.grid}>
                        {presentations.map(p => (
                            <PresentationCard key={p.id} presentation={p} />
                        ))}
                    </div>
                ) : (
                    <EmptyState
                        handleClearSearch={() => {}}
                        title={t('Әзірше презентация жоқ')}
                        description={t('Файл жүктеңіз немесе ЖИ арқылы жаңа презентация жасаңыз')}
                    />
                )}

                <UploadPresentationModal />
            </Container>
        </AIToolLayout>
    )
}

export default PresentationsListPage
