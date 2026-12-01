import { apiClient } from '@/shared/api/apiClient';
import type { PresentationDTO } from '../model/types';

export const presentationApi = {
    async uploadPresentation(file: File, title?: string): Promise<PresentationDTO> {
        const formData = new FormData();
        formData.append('file', file);
        if (title) formData.append('title', title);

        const response = await apiClient.post<PresentationDTO>(
            '/present/presentations/upload',
            formData,
            { headers: { 'Content-Type': 'multipart/form-data' } }
        );
        return response.data;
    },

    async generatePresentation(
        subject: string,
        grade: string,
        topic: string,
        slidesCount: number,
        model: string,
        outline?: string,
        templateId?: number | null
    ): Promise<PresentationDTO> {
        const formData = new FormData();
        formData.append('subject', subject);
        formData.append('grade', grade);
        formData.append('topic', topic);
        formData.append('slides_count', String(slidesCount));
        formData.append('model', model);
        if (outline) formData.append('outline', outline);
        // null = let the server pick a design, 0 = plain design
        formData.append('template_id', templateId == null ? 'auto' : templateId === 0 ? 'none' : String(templateId));

        const response = await apiClient.post<PresentationDTO>(
            '/present/presentations/generate',
            formData,
            { headers: { 'Content-Type': 'multipart/form-data' } }
        );
        return response.data;
    },

    async getPresentation(id: number): Promise<PresentationDTO> {
        const response = await apiClient.get<PresentationDTO>(`/present/presentations/${id}`);
        return response.data;
    },

    async listPresentations(): Promise<PresentationDTO[]> {
        const response = await apiClient.get<PresentationDTO[]>('/present/presentations');
        return response.data;
    }
};
