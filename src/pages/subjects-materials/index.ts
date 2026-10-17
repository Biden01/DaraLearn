export { default, SubjectsMaterialsPage } from './ui/SubjectsMaterialsPage'
export { useTopicTreeStore, type TopicNode } from './model/store'
export {
	buildTopicTree,
	findTopicNode,
	getTopicPath,
	getLeafTopics
} from './lib/buildTopicTree'
export {
	useSubjectMaterialsPage
} from './model/useSubjectMaterialsPage'
