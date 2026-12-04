import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { presentationTemplateApi } from '../api/presentationTemplateApi'
import type { PresentationTemplateUpdate } from './types'

export const presentationTemplateKeys = {
	all: ['presentation-templates'] as const,
	active: () => [...presentationTemplateKeys.all, 'active'] as const,
	admin: () => [...presentationTemplateKeys.all, 'admin'] as const
}

export const usePresentationTemplates = () =>
	useQuery({
		queryKey: presentationTemplateKeys.active(),
		queryFn: presentationTemplateApi.list,
		staleTime: 5 * 60 * 1000
	})

export const useAdminPresentationTemplates = () =>
	useQuery({
		queryKey: presentationTemplateKeys.admin(),
		queryFn: presentationTemplateApi.adminList
	})

const useInvalidate = () => {
	const queryClient = useQueryClient()
	return () =>
		queryClient.invalidateQueries({ queryKey: presentationTemplateKeys.all })
}

export const useCreatePresentationTemplate = () => {
	const invalidate = useInvalidate()
	return useMutation({
		mutationFn: presentationTemplateApi.create,
		onSuccess: invalidate
	})
}

export const useUpdatePresentationTemplate = () => {
	const invalidate = useInvalidate()
	return useMutation({
		mutationFn: ({
			id,
			payload
		}: {
			id: number
			payload: PresentationTemplateUpdate
		}) => presentationTemplateApi.update(id, payload),
		onSuccess: invalidate
	})
}

export const useReplacePresentationTemplateFile = () => {
	const invalidate = useInvalidate()
	return useMutation({
		mutationFn: ({ id, file }: { id: number; file: File }) =>
			presentationTemplateApi.replaceFile(id, file),
		onSuccess: invalidate
	})
}

export const useRerenderTemplatePreview = () => {
	const invalidate = useInvalidate()
	return useMutation({
		mutationFn: presentationTemplateApi.rerenderPreview,
		onSuccess: invalidate
	})
}

export const useDeletePresentationTemplate = () => {
	const invalidate = useInvalidate()
	return useMutation({
		mutationFn: presentationTemplateApi.remove,
		onSuccess: invalidate
	})
}
