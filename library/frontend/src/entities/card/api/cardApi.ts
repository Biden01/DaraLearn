import { apiClient } from '@shared/api/apiClient';

export interface CardTopic {
    id: number;
    topic: string;
    parent_topic_id: number | null;
    created_at: string;
    updated_at?: string;
    children?: CardTopic[];
}

export interface CardAuthor {
    id: number;
    name: string;
    iin: string;
}

/**
 * Тізім эндпоинті қайтаратын өрістер (бэкендтегі CardListItem схемасы).
 * Бұған дейін типте API бермейтін өрістер (author, url, subject_card,
 * template_id) жазылған да, `card.author?.id` әрқашан undefined болып,
 * «өшіру» түймесі иесіне де көрінмейтін.
 */
export interface CardListItem {
    id: number;
    name: string;
    description: string | null;
    grade: number | null;
    quarter: number | null;
    author_id: number | null;
    created_at: string;
    favorites_count: number;
    img1_url: string | null;
    topic: CardTopic | null;
    window_id: number | null;
}

export interface CardSection {
    window_id: number | null;
    window_name: string | null;
    total: number;
    cards: CardListItem[];
}

export interface CardFilterCombo {
    grade: number | null;
    quarter: number | null;
    topic_id: number | null;
    topic: string | null;
    count: number;
}

export interface CardDetailResponse {
    id: number;
    name: string;
    description: string | null;
    grade: number | null;
    quarter: number | null;
    subject_card: string | null;
    file_path: string | null;
    url: string | null;
    iframe: boolean;
    img1_url: string | null;
    img2_url: string | null;
    img3_url: string | null;
    img4_url: string | null;
    img5_url: string | null;
    video1_url: string | null;
    video1_file_path: string | null;
    created_at: string;
    updated_at: string;
    author_id: number;
    topic_id: number | null;
    window_id: number | null;
    author: CardAuthor;
    topic: CardTopic | null;
    subjects: Array<{
        id: number;
        name: string;
        code: string;
    }>;
    institution_types: Array<{
        id: number;
        name: string;
    }>;
}

export interface CardCreate {
    name: string;
    description?: string;
    grade?: number;
    quarter?: number;
    subject_card?: string;
    file_path?: string;
    url?: string;
    iframe?: boolean;
    img1_url?: string;
    img2_url?: string;
    img3_url?: string;
    img4_url?: string;
    img5_url?: string;
    video1_url?: string;
    video1_file_path?: string;
    topic_id?: number;
    window_id?: number;
    subject_ids?: number[];
    institution_type_ids?: number[];
}

export interface CardUpdate {
    name?: string;
    description?: string;
    grade?: number;
    quarter?: number;
    subject_card?: string;
    file_path?: string;
    url?: string;
    iframe?: boolean;
    img1_url?: string;
    img2_url?: string;
    img3_url?: string;
    img4_url?: string;
    img5_url?: string;
    video1_url?: string;
    video1_file_path?: string;
    topic_id?: number;
    window_id?: number;
    subject_ids?: number[];
    institution_type_ids?: number[];
}

export interface CardFilters {
    skip?: number;
    limit?: number;
    grade?: number;
    quarter?: number;
    subject_id?: number;
    institution_type_id?: number;
    topic_id?: number;
    window_id?: number;
    author_id?: number;
}

export interface CardTopicCreate {
    topic: string;
    parent_topic_id?: number | null;
}

export interface CardTopicUpdate {
    topic?: string;
    parent_topic_id?: number | null;
}

export const cardApi = {
    /** Пәндегі материалдарды бөлім (window) бойынша топтап алады */
    async getSections(params: {
        subject_id: number;
        per_section?: number;
        topic_id?: number;
        grade?: number;
        quarter?: number;
    }): Promise<CardSection[]> {
        const response = await apiClient.get<CardSection[]>('/cards/sections', {
            params
        });
        return response.data;
    },

    /** Сүзгі ағашын құру үшін пәндегі сынып/тоқсан/тақырып комбинациялары */
    async getFilterCombos(subjectId: number): Promise<CardFilterCombo[]> {
        const response = await apiClient.get<{ combos: CardFilterCombo[] }>(
            '/cards/filters',
            { params: { subject_id: subjectId } }
        );
        return response.data.combos;
    },

    async getCards(filters?: CardFilters): Promise<CardListItem[]> {
        const response = await apiClient.get<CardListItem[]>('/cards/', {
            params: filters
        });
        return response.data;
    },

    async getCardById(id: number): Promise<CardDetailResponse> {
        const response = await apiClient.get<CardDetailResponse>(
            `/cards/${id}`
        );
        return response.data;
    },

    async createCard(data: CardCreate): Promise<CardDetailResponse> {
        const response = await apiClient.post<CardDetailResponse>(
            '/cards/',
            data
        );
        return response.data;
    },

    async updateCard(
        id: number,
        data: CardUpdate
    ): Promise<CardDetailResponse> {
        const response = await apiClient.put<CardDetailResponse>(
            `/cards/${id}`,
            data
        );
        return response.data;
    },

    async deleteCard(id: number): Promise<void> {
        await apiClient.delete(`/cards/${id}`);
    },

    async toggleFavorite(id: number): Promise<CardDetailResponse> {
        const response = await apiClient.post<CardDetailResponse>(
            `/cards/${id}/favorite`
        );
        return response.data;
    },

    async getMyFavorites(params?: {
        skip?: number;
        limit?: number;
    }): Promise<CardListItem[]> {
        const response = await apiClient.get<CardListItem[]>(
            '/cards/favorites/me',
            { params }
        );
        return response.data;
    },

    async getCardTopics(params?: {
        skip?: number;
        limit?: number;
    }): Promise<CardTopic[]> {
        const response = await apiClient.get<CardTopic[]>('/cards/topics/', {
            params
        });
        return response.data;
    },

    async getCardTopicById(id: number): Promise<CardTopic> {
        const response = await apiClient.get<CardTopic>(`/cards/topics/${id}`);
        return response.data;
    },

    async createCardTopic(data: CardTopicCreate): Promise<CardTopic> {
        const response = await apiClient.post<CardTopic>(
            '/cards/topics/',
            data
        );
        return response.data;
    },

    async updateCardTopic(
        id: number,
        data: CardTopicUpdate
    ): Promise<CardTopic> {
        const response = await apiClient.put<CardTopic>(
            `/cards/topics/${id}`,
            data
        );
        return response.data;
    },

    async deleteCardTopic(id: number): Promise<void> {
        await apiClient.delete(`/cards/topics/${id}`);
    }
};
