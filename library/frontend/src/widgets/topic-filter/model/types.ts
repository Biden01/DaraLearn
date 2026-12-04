export interface TopicItem {
	id: number
	topic: string
	parent_topic_id: number | null
	children?: TopicItem[]
}
