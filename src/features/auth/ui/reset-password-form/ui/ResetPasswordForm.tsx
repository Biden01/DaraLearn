import type { ResetPasswordFormData } from '@/entities/user'
import {
	confirmPasswordReset,
	getPasswordResetStatus,
	requestPasswordReset,
	type PasswordResetStatus
} from '@/features/auth/api/resetPasswordApi'
import ArrowLeft from '@/shared/assets/icons/arrowLeft.svg?react'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { PasswordInput } from '@/shared/ui/password-input'
import axios from 'axios'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useNavigate } from 'react-router-dom'
import { useResetPasswordForm } from '../../../model/useResetPasswordForm'
import s from './ResetPasswordForm.module.scss'

import { t, tr } from '@/shared/i18n'
type Step = 'document' | 'waiting' | 'newPassword'

const STORAGE_KEY = 'passwordResetToken'
const POLL_INTERVAL_MS = 20000

const getErrorMessage = (error: unknown, fallback: string) => {
	if (axios.isAxiosError(error)) {
		return error.response?.data?.detail || fallback
	}
	return fallback
}

export const ResetPasswordForm = () => {
	const [step, setStep] = useState<Step>('document')
	const [documentFile, setDocumentFile] = useState<File | null>(null)
	const [token, setToken] = useState<string | null>(null)
	const [isRequesting, setIsRequesting] = useState(false)
	const navigate = useNavigate()
	const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

	const {
		register,
		handleIinChange,
		onSubmit,
		formState: { errors, isSubmitting },
		trigger
	} = useResetPasswordForm(async (data: ResetPasswordFormData) => {
		if (step === 'document') {
			if (!documentFile) {
				toast.error(t('Жеке куәлікті растайтын PDF құжатты жүктеңіз'))
				return
			}

			setIsRequesting(true)
			try {
				const res = await requestPasswordReset(data.iin, documentFile)
				setToken(res.token)
				localStorage.setItem(STORAGE_KEY, res.token)
				toast.success(t('Өтінім әкімшіге тексеруге жіберілді'))
				setStep('waiting')
			} catch (error) {
				toast.error(getErrorMessage(error, tr('Өтінімді жіберу мүмкін болмады', 'Не удалось отправить заявку')))
			} finally {
				setIsRequesting(false)
			}
			return
		}

		if (step === 'newPassword') {
			const isValid = await trigger(['newPassword', 'confirmPassword'])
			if (!isValid) {
				toast.error(t('Формадағы қателерді түзетіңіз'))
				return
			}
			if (!data.newPassword || !data.confirmPassword || !token) {
				toast.error(t('Барлық өрістерді толтырыңыз'))
				return
			}

			try {
				await confirmPasswordReset({
					token,
					new_password: data.newPassword,
					confirm_password: data.confirmPassword
				})
				localStorage.removeItem(STORAGE_KEY)
				toast.success(t('Құпиясөз сәтті өзгертілді!'))
				navigate('/login')
			} catch (error) {
				toast.error(getErrorMessage(error, tr('Құпиясөзді өзгерту мүмкін болмады', 'Не удалось изменить пароль')))
			}
		}
	})

	const checkStatus = async (activeToken: string) => {
		try {
			const res = await getPasswordResetStatus(activeToken)
			applyStatus(res.status, activeToken)
		} catch {
			localStorage.removeItem(STORAGE_KEY)
			setToken(null)
			setStep('document')
		}
	}

	const applyStatus = (status: PasswordResetStatus, activeToken: string) => {
		if (status === 'approved') {
			if (pollRef.current) clearInterval(pollRef.current)
			setToken(activeToken)
			setStep('newPassword')
		} else if (status === 'completed') {
			if (pollRef.current) clearInterval(pollRef.current)
			localStorage.removeItem(STORAGE_KEY)
			setToken(null)
			setStep('document')
		} else if (status === 'rejected') {
			// Әкімші құжатты қабылдамады: шексіз күтудің орнына басынан
			// бастауға мүмкіндік береміз
			if (pollRef.current) clearInterval(pollRef.current)
			localStorage.removeItem(STORAGE_KEY)
			setToken(null)
			setStep('document')
			toast.error(t('Өтінім қабылданбады. Құжат нақты оқылатын болуы және ЖСН сәйкес келуі керек.')
			)
		} else {
			setStep('waiting')
		}
	}

	// Resume an in-progress request after a page reload.
	useEffect(() => {
		const savedToken = localStorage.getItem(STORAGE_KEY)
		if (savedToken) {
			setToken(savedToken)
			checkStatus(savedToken)
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])

	useEffect(() => {
		if (step !== 'waiting' || !token) return

		pollRef.current = setInterval(() => checkStatus(token), POLL_INTERVAL_MS)
		return () => {
			if (pollRef.current) clearInterval(pollRef.current)
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [step, token])

	const handleDocumentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0] ?? null
		if (file && file.type !== 'application/pdf') {
			toast.error(t('Тек PDF форматындағы файл жүктеуге болады'))
			e.target.value = ''
			setDocumentFile(null)
			return
		}
		setDocumentFile(file)
	}

	const getTitle = () => {
		switch (step) {
			case 'document':
				return tr('Құпиясөзді қалпына келтіру', 'Восстановление пароля')
			case 'waiting':
				return tr('Тексеруде', 'На проверке')
			case 'newPassword':
				return tr('Жаңа құпиясөз', 'Новый пароль')
		}
	}

	const getSubtitle = () => {
		switch (step) {
			case 'document':
				return tr('ЖСН-ды және жеке куәлікті растайтын PDF құжатты жүктеңіз', 'Укажите ИИН и загрузите PDF-документ, удостоверяющий личность')
			case 'waiting':
				return tr('Өтінім әкімшіге жіберілді. Құжат тексерілген соң осы бетте жалғастыра аласыз — беттен кетуге болады, қайта ораласыз', 'Заявка отправлена администратору. После проверки документа продолжите на этой странице — можно уйти и вернуться позже')
			case 'newPassword':
				return tr('Өтінім мақұлданды. Жаңа құпиясөз ойлап табыңыз', 'Заявка одобрена. Придумайте новый пароль')
		}
	}

	return (
		<>
			<form
				className={s.form}
				onSubmit={onSubmit}
			>
				<h3 className={s.title}>{getTitle()}</h3>
				<p className={clsx(s.subtitle, step !== 'document' && s.subtitleChanged)}>
					{getSubtitle()}
				</p>

				{step === 'document' && (
					<>
						<Input
							{...register('iin')}
							id="iin"
							label={t('ЖСН')}
							error={errors.iin?.message}
							inputMode="numeric"
							maxLength={12}
							placeholder={t('ЖСН енгізіңіз')}
							onChange={handleIinChange}
							className={s.input}
						/>

						<div className={s.fileField}>
							<label
								htmlFor="document"
								className={s.fileLabel}
							>
								{tr('Жеке куәлік (PDF)', 'Удостоверение личности (PDF)')}
							</label>
							<input
								id="document"
								type="file"
								accept="application/pdf"
								onChange={handleDocumentChange}
								className={s.fileInput}
							/>
							{documentFile && (
								<span className={s.fileName}>{documentFile.name}</span>
							)}
						</div>
					</>
				)}

				{step === 'waiting' && <div className={s.spinner} />}

				{step === 'newPassword' && (
					<>
						<PasswordInput
							{...register('newPassword')}
							id="newPassword"
							label={t('Жаңа құпиясөз')}
							error={errors.newPassword?.message}
							placeholder={t('Жаңа құпиясөз енгізіңіз')}
							autoFocus
						/>
						<div className={s.resetPasswordInput}>
							<Input
								{...register('confirmPassword')}
								id="confirmPassword"
								label={t('Құпиясөзді растаңыз')}
								error={errors.confirmPassword?.message}
								type="password"
								placeholder={t('Құпиясөзді қайталаңыз')}
							/>
						</div>
					</>
				)}

				{step !== 'waiting' && (
					<Button
						fullWidth
						loading={isSubmitting || isRequesting}
						disabled={isSubmitting || isRequesting}
						type="submit"
						className={s.thenBtn}
					>
						{step === 'newPassword' ? t('Сақтау') : t('Жіберу')}
					</Button>
				)}
			</form>

			<div className={s.back}>
				<ArrowLeft className={s.arrowLeft} />

				<Link
					className={s.backLink}
					to={'/login'}
				>
					{t('Қайту')}
				</Link>
			</div>
		</>
	)
}
