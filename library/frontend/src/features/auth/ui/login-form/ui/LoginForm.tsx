import type { LoginFormData } from '@/entities/user'
import { getCurrentUser } from '@/entities/user/api/userApi'
import { useAuthStore } from '@/entities/user/model/store/useAuthStore'
import { loginUser } from '@/features/auth/api/loginApi'
import { authErrorText } from '@/features/auth/api/registerApi'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { PasswordInput } from '@/shared/ui/password-input'
import toast from 'react-hot-toast'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLoginForm } from '../../../model/useLoginForm'
import s from './LoginForm.module.scss'

import { t, tr } from '@/shared/i18n'
export const LoginForm = () => {
	const navigate = useNavigate()
	const location = useLocation()
	const { setUser } = useAuthStore()

	// Каталог тізімі логинсіз ашық, ал материалдың өзін ашу үшін PrivateRoute
	// адамды осында жібереді де, қай беттен келгенін state.from-ға салады.
	// Кіргеннен кейін сол материалға қайтарамыз - әйтпесе адам басты беттен
	// іздеуді қайта бастауға мәжбүр болады.
	const from = (location.state as { from?: { pathname: string; search?: string } } | null)?.from
	// apiClient при истёкшей сессии шлёт сюда с ?from=…
	const fromQuery = new URLSearchParams(location.search).get('from')
	const redirectTo = from
		? `${from.pathname}${from.search ?? ''}`
		: fromQuery?.startsWith('/') && !fromQuery.startsWith('//')
			? fromQuery
			: '/'

	const {
		register,
		handleIinChange,
		onSubmit,
		formState: { errors, isSubmitting }
	} = useLoginForm(async (data: LoginFormData) => {
		try {
			await loginUser(data)

			const userData = await getCurrentUser()

			setUser({
				id: userData.id,
				iin: userData.iin,
				name: userData.name,
				phoneNumber: userData.phone,
				role: userData.role
			})

			navigate(redirectTo, { replace: true })
			toast.success(t('Кіру сәтті орындалды!'))
		} catch (error) {
			console.error('Login error:', error)

			toast.error(authErrorText(error, tr('Кіру кезінде қате орын алды', 'Не удалось войти')))
		}
	})

	return (
		<>
			<form
				className={s.form}
				onSubmit={onSubmit}
			>
				<h3 className={s.title}>{t('Қош келдіңіз')}</h3>
				<p className={s.subtitle}>
					{t('Жеке есепке кіру үшін деректерді толтырыңыз')}
				</p>

				<div className={s.inputsWrapper}>
					<Input
						{...register('iin')}
						id="iin"
						label={t('ЖСН, телефон немесе email')}
						error={errors.iin?.message}
						inputMode="text"
						maxLength={320}
						autoComplete="username"
						placeholder={t('ЖСН, +7 700 000 00 00 немесе email')}
						autoFocus
						onChange={handleIinChange}
					/>

					<PasswordInput
						{...register('password')}
						id="password"
						label={t('Құпиясөз')}
						error={errors.password?.message}
						placeholder={t('Құпиясөз енгізіңіз')}
					/>
				</div>

				<div className={s.rememberAndForgot}>
					<Link
						to="/reset-password"
						className={s.forgotPasswordLink}
					>
						{t('Құпиясөзді ұмыттыңыз ба?')}
					</Link>
				</div>

				<Button
					type="submit"
					disabled={isSubmitting}
					loading={isSubmitting}
					fullWidth
					className={s.submitBtn}
				>
					{t('Кіру')}
				</Button>
			</form>

			<div className={s.register}>
				<p> {t('Тіркелмегенсіз бе?')} </p>
				<Link
					className={s.registerLink}
					to="/register"
				>
					{t('Тіркелу.')}
				</Link>
			</div>
		</>
	)
}
