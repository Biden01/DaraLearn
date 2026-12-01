import { useState } from 'react';
import { aiApi } from '@/shared/api/ai';
import { FileCheck, CheckCircle, ListChecks, HelpCircle, Calculator, Brain, AlertCircle } from 'lucide-react';
import { AIGeneratorLayout } from '@/features/ai-tools/ui/components/AIGeneratorLayout/AIGeneratorLayout';
import { AIInput } from '@/features/ai-tools/ui/components/AIInput/AIInput';
import { AISelect } from '@/features/ai-tools/ui/components/AISelect/AISelect';
import { AIButton } from '@/features/ai-tools/ui/components/AIButton/AIButton';
import styles from './TestGenerator.module.scss';

import { t, tr } from '@/shared/i18n'
export const TestGenerator = () => {
    const [subject, setSubject] = useState('');
    const [grade, setGrade] = useState('');
    const [topic, setTopic] = useState('');
    const [questionCount, setQuestionCount] = useState(15);
    const [difficulty, setDifficulty] = useState('medium');
    const [model, setModel] = useState('gemini-2.5-flash');
    const [isGenerating, setIsGenerating] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleGenerate = async () => {
        if (!subject || !grade || !topic) {
            setError(tr('Барлық міндетті өрістерді толтырыңыз', 'Пожалуйста, заполните все обязательные поля'));
            return;
        }

        if (questionCount < 5 || questionCount > 50) {
            setError(tr('Сұрақтар саны 5-тен 50-ге дейін болуы керек', 'Количество вопросов должно быть от 5 до 50'));
            return;
        }

        try {
            setIsGenerating(true);
            setIsSuccess(false);
            setError(null);

            const blob = await aiApi.generateTest(
                subject,
                grade,
                topic,
                questionCount,
                difficulty,
                model
            );

            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `Тест_${topic.replace(/\s+/g, '_')}_${grade.replace(/\s+/g, '_')}.docx`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            setIsSuccess(true);
            setSubject('');
            setTopic('');
            setQuestionCount(15);
        } catch (err: any) {
            console.error('Error generating test:', err);
            if (err.response?.status === 401) {
                setError(tr('Сессия аяқталды. Қайта кіріңіз', 'Сессия истекла. Пожалуйста, войдите снова'));
            } else if (err.response?.status === 500) {
                setError(tr('Сервер қатесі. Қайталап көріңіз', 'Ошибка на сервере. Попробуйте еще раз'));
            } else if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
                setError(tr('Күту уақыты бітті. Сұрақтар санын азайтып көріңіз', 'Превышено время ожидания. Попробуйте уменьшить количество вопросов'));
            } else if (!navigator.onLine) {
                setError(tr('Интернет байланысы жоқ', 'Нет подключения к интернету'));
            } else {
                setError(err.response?.data?.detail || t('Не удалось создать тест. Попробуйте еще раз'));
            }
        } finally {
            setIsGenerating(false);
        }
    };

    const form = (
        <>
            <AIInput
                label={t('Предмет')}
                placeholder={t('Например: Физика')}
                value={subject}
                onChange={e => setSubject(e.target.value)}
            />

            <AISelect
                label={t('Класс')}
                value={grade}
                onChange={e => setGrade(e.target.value)}
            >
                <option value="">{t('Выберите класс')}</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => (
                    <option key={n} value={`${n} класс`}>{tr(`${n} сынып`, `${n} класс`)}</option>
                ))}
            </AISelect>

            <AIInput
                label={t('Тема теста')}
                placeholder={t('Например: Законы Ньютона')}
                value={topic}
                onChange={e => setTopic(e.target.value)}
            />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <AIInput
                    label={t('Количество вопросов')}
                    type="number"
                    min={5}
                    max={50}
                    value={questionCount}
                    onChange={e => setQuestionCount(parseInt(e.target.value))}
                />
                <AISelect
                    label={t('Сложность')}
                    value={difficulty}
                    onChange={e => setDifficulty(e.target.value)}
                >
                    <option value="easy">{t('Базовый')}</option>
                    <option value="medium">{t('Средний')}</option>
                    <option value="hard">{t('Высокий')}</option>
                    <option value="mixed">{t('Смешанный')}</option>
                </AISelect>
            </div>

            <AISelect
                label={t('AI Модель')}
                value={model}
                onChange={e => setModel(e.target.value)}
            >
                <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                <option value="gpt-4o-mini">GPT-4o Mini</option>
                <option value="claude-3-5-sonnet">Claude 3.5 Sonnet</option>
            </AISelect>

            <AIButton
                onClick={handleGenerate}
                disabled={isGenerating || !subject || !grade || !topic}
                style={{ marginTop: '1rem' }}
                icon={isGenerating ? <FileCheck className="animate-pulse" /> : <FileCheck />}
            >
                {isGenerating ? t('Создаем тест...') : t('Сгенерировать тест')}
            </AIButton>
        </>
    );

    const errorPreview = error ? (
        <div style={{ textAlign: 'center', animation: 'fadeIn 0.5s ease' }}>
            <AlertCircle size={64} color="#dc2626" style={{ marginBottom: '1.5rem' }} />
            <h3 style={{ fontSize: '1.5rem', fontWeight: 600, color: '#991b1b', marginBottom: '1rem' }}>
                {t('Ошибка')}
            </h3>
            <p style={{ color: '#737373', marginBottom: '2rem' }}>
                {error}
            </p>
            <AIButton variant="secondary" onClick={() => setError(null)}>
                {t('Попробовать снова')}
            </AIButton>
        </div>
    ) : null;

    const successPreview = isSuccess ? (
        <div style={{ textAlign: 'center', animation: 'fadeIn 0.5s ease' }}>
            <CheckCircle size={64} color="#16a34a" style={{ marginBottom: '1.5rem' }} />
            <h3 style={{ fontSize: '1.5rem', fontWeight: 600, color: '#0a3a9e', marginBottom: '1rem' }}>
                {t('Тест успешно создан!')}
            </h3>
            <p style={{ color: '#737373', marginBottom: '2rem' }}>
                {t('Файл с заданиями и ответами скачан на ваше устройство.')}
            </p>
            <AIButton variant="secondary" onClick={() => setIsSuccess(false)}>
                {t('Создать еще один')}
            </AIButton>
        </div>
    ) : null;

    const featuresPreview = !isSuccess && !error ? (
<div className={styles.featuresPreview}>
    <h3 className={styles.featuresHeading}>
        {t('Структура теста:')}
    </h3>

    <div className={styles.featuresGrid}>
        <div className={styles.featureCard}>
            <div className={styles.featureIconBox}>
                <ListChecks size={22} />
            </div>
            <div>
                <div className={styles.featureTitle}>{t('Тесты')}</div>
                <div className={styles.featureText}>
                    {t('Вопросы с выбором')}
                </div>
            </div>
        </div>

        <div className={styles.featureCard}>
            <div className={styles.featureIconBox}>
                <HelpCircle size={22} />
            </div>
            <div>
                <div className={styles.featureTitle}>{t('Открытые')}</div>
                <div className={styles.featureText}>
                    {t('Вопросы на размышление')}
                </div>
            </div>
        </div>

        <div className={styles.featureCard}>
            <div className={styles.featureIconBox}>
                <Calculator size={22} />
            </div>
            <div>
                <div className={styles.featureTitle}>{t('Задачи')}</div>
                <div className={styles.featureText}>
                    {t('Практическое применение')}
                </div>
            </div>
        </div>

        <div className={styles.featureCard}>
            <div className={styles.featureIconBox}>
                <Brain size={22} />
            </div>
            <div>
                <div className={styles.featureTitle}>{t('Ответы')}</div>
                <div className={styles.featureText}>
                    {t('Ключи ко всем заданиям')}
                </div>
            </div>
        </div>
    </div>
</div>
    ) : null;

    return (
        <AIGeneratorLayout
            title={t('Генератор тестов')}
            description={t('СОР, СОЧ и проверочные работы за пару кликов')}
            icon={<FileCheck color="#2563eb" size={28} />}
            form={form}
            preview={error ? errorPreview : (isSuccess ? successPreview : featuresPreview)}
            isGenerating={isGenerating}
        />
    );
};
