import { clsx } from 'clsx'
import { forwardRef, useId } from 'react'
import s from './Input.module.scss'

export interface InputProps
	extends React.InputHTMLAttributes<HTMLInputElement> {
	label?: string
	error?: string
	hint?: string
	leftIcon?: React.ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
	({ label, error, hint, className, id, leftIcon, ...props }, ref) => {
		const autoId = useId()
		const inputId = id ?? `input-${autoId}`
		const messageId = `${inputId}-message`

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

				<div className={s.inputWrapper}>
					{leftIcon && <span className={s.iconWrapper}>{leftIcon}</span>}
					<input
						{...props}
						ref={ref}
						id={inputId}
						aria-invalid={error ? true : undefined}
						aria-describedby={error || hint ? messageId : undefined}
						className={clsx(
							s.input,
							error && s.errorInput,
							leftIcon && s.inputWithIcon,
							className
						)}
					/>
				</div>

				{error ? (
					<p
						id={messageId}
						className={s.errorText}
						role="alert"
					>
						{error}
					</p>
				) : (
					hint && (
						<p
							id={messageId}
							className={s.hint}
						>
							{hint}
						</p>
					)
				)}
			</div>
		)
	}
)

Input.displayName = 'Input'
