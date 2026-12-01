import type { TestToTake } from '@/entities/test'
import { getDifficultyLabel } from '@/shared/lib/getDifficultyLabel'
import { Button } from '@/shared/ui/button'
import { Container } from '@/shared/ui/container'
import {
	AlertCircle,
	ArrowLeft,
	BookOpen,
	Clock,
	Flag,
	PlayCircle,
	Target
} from 'lucide-react'
import s from './TestStartScreen.module.scss'

import { t, tr } from '@/shared/i18n'
interface TestStartScreenProps {
	testData: TestToTake
	onStart: () => void
	onBack: () => void
}

export const TestStartScreen = ({
	testData,
	onStart,
	onBack
}: TestStartScreenProps) => {
	return (
		<div className={s.takeTestPage}>
			<Container className={s.container}>
				<div className={s.startContainer}>
					<div className={s.startCard}>
						<div className={s.header}>
							<div className={s.startIcon}>
								<BookOpen size={48} />
							</div>
							<h1 className={s.startTitle}>{testData.title}</h1>
						</div>

						<div className={s.startInfoGrid}>
							<div className={s.startInfoItem}>
								<Clock size={20} />
								<span>{testData.duration} {t('минут')}</span>
							</div>

							<div className={s.startInfoItem}>
								<Target size={20} />
								<span>{testData.questions_count} {t('сұрақ')}</span>
							</div>

							<div className={s.startInfoItem}>
								<BookOpen size={20} />
								<span>{testData.subject}</span>
							</div>

							<div className={`${s.startInfoItem} ${s[testData.difficulty]}`}>
								<Flag size={20} />
								<span>{getDifficultyLabel(testData.difficulty)}</span>
							</div>
						</div>

						<div className={s.startWarning}>
							<AlertCircle size={18} />
							<p>
								{tr(
									'Тест басталғаннан кейін таймер іске қосылады. Барлық сұрақтарға жауап беруге тырысыңыз.',
									'После начала теста запустится таймер. Постарайтесь ответить на все вопросы.'
								)}
							</p>
						</div>

						<Button
							className={s.startButton}
							onClick={onStart}
						>
							<PlayCircle size={22} />
							{t('Тестті бастау')}
						</Button>

						<Button
							className={s.backButton}
							onClick={onBack}
						>
							<ArrowLeft size={18} />
							{t('Артқа қайту')}
						</Button>
					</div>
				</div>
			</Container>
		</div>
	)
}
