import { create } from 'zustand';

interface UploadPresentationModalState {
    isOpen: boolean;
    openModal: () => void;
    closeModal: () => void;
}

export const useUploadPresentationStore = create<UploadPresentationModalState>(set => ({
    isOpen: false,
    openModal: () => set({ isOpen: true }),
    closeModal: () => set({ isOpen: false })
}));
