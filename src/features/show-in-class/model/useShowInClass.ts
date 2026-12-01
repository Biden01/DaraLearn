import { presentPaths, presentSessionApi } from '@/entities/present-session'
import { isAxiosError } from 'axios'
import { useCallback, useState } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'

/**
 * "Show in class": starts a classroom show of a ready presentation and opens
 * the right page for the device the teacher pressed it on.
 *
 *  - computer (the one in the classroom): the fullscreen screen, which shows
 *    the QR code for the phone;
 *  - phone: the remote right away, which shows the code to type on the
 *    classroom computer at /present/join.
 *
 * Meant for PresentationsListPage's `onShowInClass` slot:
 *   const { showInClass, startingId } = useShowInClass()
 *   <PresentationsListPage onShowInClass={() => showInClass(p.id)} />
 */
export const useShowInClass = () => {
	const navigate = useNavigate()
	const [startingId, setStartingId] = useState<number | null>(null)

	const showInClass = useCallback(
		async (presentationId: number) => {
			setStartingId(presentationId)
			try {
				const session = await presentSessionApi.create(presentationId)
				const onPhone = window.matchMedia('(pointer: coarse)').matches
				navigate(
					onPhone
						? presentPaths.control(session.show_code, session.pairing_token)
						: presentPaths.show(session.show_code)
				)
				return session
			} catch (err) {
				const status = isAxiosError(err) ? err.response?.status : undefined
				toast.error(
					status === 409
						? 'Презентация әлі дайын емес — слайдтар өңделуде.'
						: 'Көрсетілімді бастау мүмкін болмады.'
				)
				return null
			} finally {
				setStartingId(null)
			}
		},
		[navigate]
	)

	return { showInClass, startingId }
}
