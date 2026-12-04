import blockEye from '@/shared/assets/icons/blockEye.svg'
import eye from '@/shared/assets/icons/eye.svg'
import { clsx } from 'clsx'
import { forwardRef, useId, useState } from 'react'
import s from './PasswordInput.module.scss'

import { t } from '@/shared/i18n'
interface PasswordInputProps
	extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
	label?: string
	error?: string
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
	({ label, error, className, id, ...props }, ref) => {
		const [showPassword, setShowPassword] = useState(false)
		const autoId = useId()
		const inputId = id ?? `password-${autoId}`
		const errorId = `${inputId}-error`

		return (
			<div className={s.field}>
				{label && (
					<label
						htmlFor={inputId}
						className={s.label}
					>
						{label}
					</label>
				)}

				<div className={s.wrapper}>
					<input
						{...props}
						ref={ref}
						id={inputId}
						type={showPassword ? 'text' : 'password'}
						aria-invalid={error ? true : undefined}
						aria-describedby={error ? errorId : undefined}
						className={clsx(s.input, error && s.errorInput, className)}
					/>
					<button
						type="button"
						className={s.eyeButton}
						onClick={() => setShowPassword(prev => !prev)}
						aria-label={
							showPassword ? t('Құпиясөзді жасыру') : t('Құпиясөзді көрсету')
						}
					>
						<img
							className={s.eyeIcon}
							src={showPassword ? blockEye : eye}
							alt=""
						/>
					</button>
				</div>

				{error && (
					<p
						id={errorId}
						className={s.errorText}
						role="alert"
					>
						{error}
					</p>
				)}
			</div>
		)
	}
)

PasswordInput.displayName = 'PasswordInput'
