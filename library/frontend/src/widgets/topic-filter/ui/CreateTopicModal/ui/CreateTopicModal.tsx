import { useState } from 'react';
import { Modal } from '@/shared/ui/modal';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import { useCreateCardTopic } from '@/entities/card/model/useCards';
import s from './CreateTopicModal.module.scss';

import { t } from '@/shared/i18n'
interface CreateTopicModalProps {
    isOpen: boolean;
    onClose: () => void;
    parentTopicId?: number | null;
    parentTopicName?: string;
}

export const CreateTopicModal = ({
    isOpen,
    onClose,
    parentTopicId = null,
    parentTopicName
}: CreateTopicModalProps) => {
    const [topicName, setTopicName] = useState('');
    const [errorMessage, setErrorMessage] = useState<string>('');
    const createTopic = useCreateCardTopic();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!topicName.trim()) return;

        setErrorMessage('');

        try {
            await createTopic.mutateAsync({
                topic: topicName,
                parent_topic_id: parentTopicId
            });

            setTopicName('');
            onClose();
        } catch (error: any) {
            console.error('Failed to create topic:', error);
            const detail =
                error?.response?.data?.detail || t('Тема құру мүмкін болмады');
            setErrorMessage(detail);
        }
    };

    const handleClose = () => {
        setTopicName('');
        setErrorMessage('');
        onClose();
    };

    return (
        <Modal
            open={isOpen}
            onClose={handleClose}
            title={t('Жаңа тема құру')}>
            <form
                onSubmit={handleSubmit}
                className={s.form}>
                {parentTopicName && (
                    <div className={s.parentInfo}>
                        <span className={s.label}>{t('Басты тема:')}</span>
                        <span className={s.parentName}>{parentTopicName}</span>
                    </div>
                )}

                <Input
                    id="topicName"
                    label={t('Тема атауы *')}
                    value={topicName}
                    onChange={e => setTopicName(e.target.value)}
                    placeholder={t('Тема атауын енгізіңіз')}
                    required
                    autoFocus
                />

                <div className={s.actions}>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={handleClose}>
                        {t('Болдырмау')}
                    </Button>
                    <Button
                        type="submit"
                        loading={createTopic.isPending}
                        disabled={!topicName.trim()}>
                        {createTopic.isPending ? t('Сақталуда...') : t('Құру')}
                    </Button>
                </div>

                {errorMessage && (
                    <div
                        className={s.error}
                        role="alert">
                        {errorMessage === 'Topic with this name already exists'
                            ? t('Бұл атаумен тема бұрыннан бар')
                            : errorMessage === 'Not authenticated'
                            ? t('Аутентификация қажет. Кіріңіз.')
                            : errorMessage}
                    </div>
                )}
            </form>
        </Modal>
    );
};
