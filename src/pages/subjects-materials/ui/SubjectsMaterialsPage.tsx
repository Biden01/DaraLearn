import ArrowIcon from '@/shared/assets/icons/arrowLeft.svg?react'
import { Container } from '@/shared/ui/container'
import { EmptyState } from '@/shared/ui/empty-state'
import { ErrorState } from '@/shared/ui/error-state'
import { Loader } from '@/shared/ui/loader'
import { SectionTitle } from '@/shared/ui/section-title'
import { TopicFilter } from '@/widgets/topic-filter'
import { Link } from 'react-router-dom'
import { useSubjectMaterialsPage } from '../model/useSubjectMaterialsPage'
import { FilteredCardsSection } from './FilteredCardsSection'
import { KmzhSection } from './KmzhSection'
import { MaterialsCategorySection } from './MaterialsCategorySection'
import s from './SubjectsMaterialsPage.module.scss'
import { TestsSection } from './TestsSection'
import { TopicFilterBadge } from './TopicFilterBadge'
import { WindowFilterBadge } from './WindowFilterBadge'

import { t } from '@/shared/i18n'
export const SubjectsMaterialsPage = () => {
	const {
		subjectCode,
		subject,
		windowId,
		windowData,
		selectedTopicId,
		selectedTopic,
		topics,
		categories,
		filteredWindowCards,
		kmzhData,
		testsData,
		materialsTotal,
		isLoading,
		hasError,
		hasNextPage,
		isFetchingNextPage,
		totalCards,
		handleRetry,
		handleClearFilters,
		handleTopicSelect,
		handleClearWindow,
		handleLoadMore
	} = useSubjectMaterialsPage()

	if (isLoading) {
		return <Loader />
	}

	if (hasError) {
		return (
			<div className={s.subjectPage}>
				<Container>
					<ErrorState handleRetry={handleRetry} />
				</Container>
			</div>
		)
	}

	if (!subject) {
		return (
			<div className={s.subjectPage}>
				<Container>
					<EmptyState
						search={subjectCode || ''}
						handleClearSearch={() => window.history.back()}
					/>
				</Container>
			</div>
		)
	}

	return (
		<div className={s.subjectPage}>
			<Container>
				<SectionTitle
					as="h1"
					title={subject.name}
					subtitle={t('Пән бойынша презентациялар, жұмыс парақтары, ойындар, тесттер және ҚМЖ')}
				/>

				<TopicFilter
					topics={topics}
					selectedTopicId={selectedTopicId}
					onTopicSelect={handleTopicSelect}
				/>

				{selectedTopicId !== null && selectedTopic && (
					<TopicFilterBadge
						topicName={selectedTopic.topic}
						subjectCode={subjectCode || ''}
						windowId={windowId}
					/>
				)}

				{windowId && (
					<WindowFilterBadge
						windowName={windowData?.name || t('Жүктелуде...')}
						onReset={handleClearWindow}
					/>
				)}

				{windowId && (
					<FilteredCardsSection
						cards={filteredWindowCards}
						subjectCode={subjectCode || ''}
						hasNextPage={!!hasNextPage}
						isFetchingNextPage={isFetchingNextPage}
						onLoadMore={handleLoadMore}
					/>
				)}

				{!windowId && kmzhData && kmzhData.length > 0 && (
					<KmzhSection
						kmzhData={kmzhData}
						subjectCode={subjectCode || ''}
					/>
				)}

				{!windowId &&
					categories.map(category => (
						<MaterialsCategorySection
							key={category.windowId}
							name={category.name}
							cards={category.cards}
							subjectCode={subjectCode || ''}
							windowId={category.windowId}
							total={category.total}
						/>
					))}

				{!windowId && testsData && testsData.length > 0 && (
					<TestsSection
						testsData={testsData}
						subjectCode={subjectCode || ''}
					/>
				)}

				{!windowId && (
					<div className={s.allWindowsLink}>
						<Link to={`/subject-windows/${subjectCode}`}>
							{t('Барлық бөлімдерді көру')}
							<ArrowIcon className={s.arrowIcon} />
						</Link>
					</div>
				)}

				{totalCards === 0 && (
					<EmptyState
						search={selectedTopicId?.toString() || ''}
						handleClearSearch={handleClearFilters}
					/>
				)}

				{totalCards > 0 && (
					<div className={s.resultsFooter}>
						{t('Барлық материалдар:')}{' '}
						<strong>{totalCards.toLocaleString('kk-KZ')}</strong>
						{!windowId && materialsTotal > 0 && (
							<>
								{' '}
								· {categories.length} {t('бөлім бойынша')}{' '}
								{materialsTotal.toLocaleString('kk-KZ')} {t('карточка')}
							</>
						)}
					</div>
				)}
			</Container>
		</div>
	)
}

export default SubjectsMaterialsPage
