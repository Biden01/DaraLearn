export type PresentationStatus = 'processing' | 'ready' | 'failed';
export type PresentationSource = 'upload' | 'ai';

export interface PresentationDTO {
    id: number;
    title: string;
    source: PresentationSource;
    status: PresentationStatus;
    slide_count: number;
    slide_urls: string[];
    error_message: string | null;
    created_at: string;
}
