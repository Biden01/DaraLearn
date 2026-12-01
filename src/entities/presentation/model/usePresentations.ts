import { useQuery, useQueryClient } from '@tanstack/react-query';
import { presentationApi } from '../api/presentationApi';
import type { PresentationDTO } from './types';

export const presentationKeys = {
    all: ['presentations'] as const,
    lists: () => [...presentationKeys.all, 'list'] as const,
    details: () => [...presentationKeys.all, 'detail'] as const,
    detail: (id: number) => [...presentationKeys.details(), id] as const
};

export const usePresentations = () => {
    return useQuery({
        queryKey: presentationKeys.lists(),
        queryFn: () => presentationApi.listPresentations(),
        staleTime: 30 * 1000
    });
};

interface UsePresentationOptions {
    pollWhileProcessing?: boolean;
}

export const usePresentation = (id: number | undefined, options?: UsePresentationOptions) => {
    const queryClient = useQueryClient();

    return useQuery({
        queryKey: presentationKeys.detail(id ?? -1),
        queryFn: () => presentationApi.getPresentation(id as number),
        enabled: id !== undefined,
        refetchInterval: (query) => {
            if (!options?.pollWhileProcessing) return false;
            const data = query.state.data as PresentationDTO | undefined;
            if (data?.status === 'processing') return 2000;
            if (data?.status === 'ready') {
                // Stop polling and refresh the library list once conversion finishes.
                queryClient.invalidateQueries({ queryKey: presentationKeys.lists() });
            }
            return false;
        }
    });
};
