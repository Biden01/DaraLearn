import s from './QuickCommandsCompact.module.scss';

import { t } from '@/shared/i18n'
interface QuickCommandsCompactProps {
    onSelectCommand: (command: string) => void;
}

const quickActions = [
    {
        id: 'lesson_plan',
        icon: '📝',
        title: t('План урока'),
        description: t('Создать подробный план урока'),
        prompt: t('Создать план урока')
    },
    {
        id: 'test',
        icon: '📋',
        title: t('Тест / СОР'),
        description: t('Сгенерировать тест или проверочную работу'),
        prompt: t('Создать тест')
    },
    {
        id: 'homework',
        icon: '✏️',
        title: t('Домашнее задание'),
        description: t('Создать интересное домашнее задание'),
        prompt: t('Создать домашнее задание')
    },
    {
        id: 'presentation',
        icon: '📊',
        title: t('Презентация'),
        description: t('Создать презентацию PowerPoint'),
        prompt: t('Создать презентацию')
    },
    {
        id: 'rubric',
        icon: '⭐',
        title: t('Критерии оценивания'),
        description: t('Разработать критерии оценивания'),
        prompt: t('Создать критерии оценивания')
    },
    {
        id: 'explain',
        icon: '💡',
        title: t('Объяснить тему'),
        description: t('Помочь объяснить сложную тему'),
        prompt: t('Помоги объяснить сложную тему ученикам')
    }
];

export const QuickCommandsCompact = ({ onSelectCommand }: QuickCommandsCompactProps) => {
    return (
        <div className={s.quickCommands}>
            <div className={s.welcome}>
                <h2 className={s.welcomeTitle}>{t('Чем могу помочь сегодня?')}</h2>
                <p className={s.welcomeSubtitle}>
                    {t('Выберите действие или напишите свой запрос')}
                </p>
            </div>

            <div className={s.actionsGrid}>
                {quickActions.map(action => (
                    <button
                        key={action.id}
                        className={s.actionCard}
                        onClick={() => onSelectCommand(action.prompt)}
                    >
                        <div className={s.actionIcon}>{action.icon}</div>
                        <div className={s.actionContent}>
                            <div className={s.actionTitle}>{action.title}</div>
                            <div className={s.actionDescription}>{action.description}</div>
                        </div>
                    </button>
                ))}
            </div>

            <div className={s.examples}>
                <div className={s.examplesTitle}>{t('Или попробуйте:')}</div>
                <div className={s.examplesList}>
                    <button
                        className={s.exampleChip}
                        onClick={() =>
                            onSelectCommand('Как мотивировать учеников к изучению математики?')
                        }
                    >
                        {t('Как мотивировать учеников?')}
                    </button>
                    <button
                        className={s.exampleChip}
                        onClick={() =>
                            onSelectCommand(
                                'Создай интерактивную активность для урока истории'
                            )
                        }
                    >
                        {t('Интерактивная активность')}
                    </button>
                    <button
                        className={s.exampleChip}
                        onClick={() =>
                            onSelectCommand('Дифференцированные задания по русскому языку')
                        }
                    >
                        {t('Дифференциация заданий')}
                    </button>
                </div>
            </div>
        </div>
    );
};
