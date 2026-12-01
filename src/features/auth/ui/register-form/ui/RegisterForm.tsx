import { authErrorText, registerUser } from '@/features/auth/api/registerApi'
import { getCurrentUser } from '@/entities/user/api/userApi'
import { useAuthStore } from '@/entities/user/model/store/useAuthStore'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Input } from '@/shared/ui/input'
import { PasswordInput } from '@/shared/ui/password-input'
import toast from 'react-hot-toast'
import { Link, useNavigate } from 'react-router-dom'
import { useRegisterForm } from '../../../model/useRegisterForm'
import s from './RegisterForm.module.scss'

import { t, tr } from '@/shared/i18n'
export const RegisterForm = () => {
	const navigate = useNavigate()
	const setUser = useAuthStore(state => state.setUser)

	const {
		register,
		handleIinChange,
		handlePhoneChange,
		onSubmit,
		formState: { errors, isSubmitting }
	} = useRegisterForm(async data => {
		try {
			await registerUser(data)
			// платформа сразу открывает сессию — подтягиваем профиль и ведём на главную
			const me = await getCurrentUser()
			setUser({ id: me.id, iin: me.iin, name: me.name, phoneNumber: me.phone, role: me.role })
			toast.success(t('Тіркелу сәтті өтті!'))
			navigate('/', { replace: true })
		} catch (error) {
			toast.error(authErrorText(error, tr('Тіркелу барысында қате болды', 'Не удалось зарегистрироваться')))
		}
	})

	return (
		<>
			<form
				className={s.form}
				onSubmit={onSubmit}
			>
				<h3 className={s.title}>{t('Тіркелу')}</h3>
				<p className={s.subtitle}>
					{t('Аккаунтны тіркеу үшін деректерді толтырыңыз')}
				</p>

				<div className={s.inputsWrapper}>
					<Input
						{...register('iin')}
						id="iin"
						label={t('ЖСН')}
						error={errors.iin?.message}
						inputMode="numeric"
						maxLength={12}
						placeholder={t('ЖСН енгізіңіз')}
						onChange={handleIinChange}
					/>

					<Input
						{...register('name')}
						id="name"
						label={t('Аты')}
						error={errors.name?.message}
						type="text"
						placeholder={t('Атыңызды енгізіңіз')}
					/>

					<PasswordInput
						{...register('password')}
						id="password"
						label={t('Құпиясөз')}
						error={errors.password?.message}
						placeholder={t('Құпиясөз енгізіңіз')}
					/>

					<Input
						{...register('confirmPassword')}
						id="passwordConfirm"
						label={t('Құпиясөзді растаңыз')}
						error={errors.confirmPassword?.message}
						placeholder={t('Құпиясөзді растаңыз')}
						type="password"
					/>

					<Input
						{...register('phoneNumber')}
						id="phoneNumber"
						label={t('Телефон нөмірі')}
						error={errors.phoneNumber?.message}
						type="tel"
						inputMode="tel"
						placeholder="+7 (7XX) XXX-XX-XX"
						onChange={handlePhoneChange}
					/>
				</div>

				<Checkbox
					{...register('acceptTerms')}
					id="acceptTerms"
					error={errors.acceptTerms?.message}
					label={
						<>
							{t('Мен')}{' '}
							<Link to="/legal/terms" target="_blank" rel="noreferrer">
								{t('Пайдаланушылық келісіммен')}
							</Link>
							,{' '}
							<Link to="/legal/offer" target="_blank" rel="noreferrer">
								{t('жариялы офертамен')}
							</Link>{' '}
							{t('және')}{' '}
							<Link to="/legal/privacy" target="_blank" rel="noreferrer">
								{t('құпиялылық саясатымен')}
							</Link>{' '}
							{t('таныстым және')}{' '}
							<Link to="/legal/consent" target="_blank" rel="noreferrer">
								{t('дербес деректерімді өңдеуге келісім')}
							</Link>{' '}
							{t('беремін')}
						</>
					}
				/>

				<Button
					type="submit"
					disabled={isSubmitting}
					loading={isSubmitting}
					fullWidth
					className={s.submitButton}
				>
					{t('Тіркелу')}
				</Button>
			</form>

			<div className={s.login}>
				<p>{t('Бұрын тіркелгенсіз бе?')}</p>
				<Link
					className={s.loginLink}
					to="/login"
				>
					{t('Кіру.')}
				</Link>
			</div>
		</>
	)
}
