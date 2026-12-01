import { Container } from '@/shared/ui/container'
import { VideoPlaceholder } from '@/shared/ui/video-placeholder'
import s from './AboutSection.module.scss'

import { tr } from '@/shared/i18n'
export const AboutSection = () => {
	return (
		<section className={s.aboutSection}>
			<Container className={s.container}>
				<div className={s.content}>
					<div className={s.textBlock}>
						<h2 className={s.title}>
							{tr(
								'DaraUstaz — мұғалімдердің жұмысына қажетті 2 миллионнан астам материалды бір жерге біріктіретін ИИ орнатылған қуатты кәсіби платформа',
								'DaraUstaz — мощная профессиональная платформа со встроенным ИИ, которая собирает в одном месте более 2 миллионов материалов для работы учителя'
							)}
						</h2>
						<p className={s.subTitle}>
							{tr(
								'Біздің мақсатымыз - мұғалімдер үшін басқа біреулер үшін пайдалы болу',
								'Наша цель — чтобы опыт одних учителей приносил пользу другим'
							)}
						</p>
					</div>
				</div>
				<div className={s.mediaWrapper}>
					<VideoPlaceholder
						className={s.videoPlaceholder}
						videoUrl="https://www.youtube.com/watch?v=EngW7tLk6R8"
					/>
				</div>
			</Container>
		</section>
	)
}
