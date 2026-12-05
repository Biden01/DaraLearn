import { AdminLayout } from '@/app/layouts/AdminLayout'
import { AuthLayout } from '@/app/layouts/AuthLayout'
import { MainLayout } from '@/app/layouts/MainLayout'
import LessonPlansPage from '@/pages/lesson-plans'
import { LoaderPage } from '@/pages/loader-page/ui/LoaderPage'
import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSessionBootstrap } from '@/entities/user'
import { useLang } from '@/shared/i18n'
import { AdminRoute } from './AdminRoute'
import { PrivateRoute } from './PrivateRoute'

const ScrollToTop = () => {
	const { pathname } = useLocation()

	useEffect(() => {
		window.scrollTo(0, 0)
	}, [pathname])

	return null
}

// Вход и регистрация — только в кабинете /app (по ИИН); старые страницы уводят туда
const ToCabinet = ({ to }: { to: string }) => {
	useEffect(() => {
		;(window.top ?? window).location.replace(to)
	}, [to])
	return null
}
const LoginPage = () => <ToCabinet to="/app/" />
const RegisterPage = () => <ToCabinet to="/app/#register" />
const ResetPasswordPage = lazy(() => import('@/pages/reset-password'))
const HomePage = lazy(() => import('@/pages/home'))
const SubjectsMaterialsPage = lazy(() => import('@/pages/subjects-materials'))
const SubjectsPage = lazy(() => import('@/pages/subjects'))
const LibraryPage = lazy(() => import('@/pages/library'))
const SubjectDetailPage = lazy(() => import('@/pages/subject-detail'))
const SubjectWindowsPage = lazy(() => import('@/pages/subject-windows'))
const AIChatPage = lazy(() => import('@/pages/ai-chat'))
const AIPrezaPage = lazy(() => import('@/pages/ai-preza'))
const AITestPage = lazy(() => import('@/pages/ai-test'))
const LessonPlansListPage = lazy(() => import('@/pages/lesson-plans-list'))
const ProfilePage = lazy(() => import('@/pages/profile'))
const ProfileSettingsPage = lazy(() => import('@/pages/profile-settings'))
const TestsPage = lazy(() => import('@/pages/tests'))
const TakeTestPage = lazy(() => import('@/pages/take-test'))
const NotFoundPage = lazy(() => import('@/pages/not-found'))
const LegalTermsPage = lazy(() => import('@/pages/legal-terms'))
const LegalOfferPage = lazy(() => import('@/pages/legal-offer'))
const LegalPrivacyPage = lazy(() => import('@/pages/legal-privacy'))
const LegalConsentPage = lazy(() => import('@/pages/legal-consent'))

// CRM (әкімші панелі)
const AdminDashboardPage = lazy(() => import('@/pages/admin-dashboard'))
const AdminUsersPage = lazy(() => import('@/pages/admin-users'))
const AdminUserDetailPage = lazy(() => import('@/pages/admin-user-detail'))
const AdminSubscriptionsPage = lazy(() => import('@/pages/admin-subscriptions'))
const AdminPasswordResetsPage = lazy(
	() => import('@/pages/admin-password-resets')
)
const AdminMaterialsPage = lazy(() => import('@/pages/admin-materials'))
const AdminPaymentsPage = lazy(() => import('@/pages/admin-payments'))
const AdminPresentationTemplatesPage = lazy(
	() => import('@/pages/admin-presentation-templates')
)
const BillingPage = lazy(() => import('@/pages/billing'))
const PresentationsListPage = lazy(() => import('@/pages/presentations-list'))
const PresentationEditorPage = lazy(() => import('@/pages/presentation-editor'))

// Present mode: open pages (no PrivateRoute) outside MainLayout - fullscreen
// on the classroom computer and the teacher's phone. Access is controlled by
// the show code and the one-time QR pairing token, checked by the backend.
const PresentJoinPage = lazy(() => import('@/pages/present-join'))
const PresentShowPage = lazy(() => import('@/pages/present-show'))
const PresentControlPage = lazy(() => import('@/pages/present-control'))

export const AppRouter = () => {
	useSessionBootstrap()
	// смена языка пересоздаёт страницы: строки t('…') читаются при рендере
	const lang = useLang(state => state.lang)
	return (
		<>
			<ScrollToTop />
			<Suspense fallback={<LoaderPage />}>
				<Routes key={lang}>
					<Route element={<AuthLayout />}>
						<Route
							path="login"
							element={<LoginPage />}
						/>
						<Route
							path="register"
							element={<RegisterPage />}
						/>
						<Route
							path="reset-password"
							element={<ResetPasswordPage />}
						/>
					</Route>

					<Route path="present">
						<Route
							path="join"
							element={<PresentJoinPage />}
						/>
						<Route
							path="show/:showCode"
							element={<PresentShowPage />}
						/>
						<Route
							path="control/:showCode/:pairingToken"
							element={<PresentControlPage />}
						/>
					</Route>

					<Route
						path="/crm"
						element={
							<AdminRoute>
								<AdminLayout />
							</AdminRoute>
						}
					>
						<Route
							index
							element={<AdminDashboardPage />}
						/>
						<Route
							path="users"
							element={<AdminUsersPage />}
						/>
						<Route
							path="users/:userId"
							element={<AdminUserDetailPage />}
						/>
						<Route
							path="subscriptions"
							element={<AdminSubscriptionsPage />}
						/>
						<Route
							path="payments"
							element={<AdminPaymentsPage />}
						/>
						<Route
							path="password-resets"
							element={<AdminPasswordResetsPage />}
						/>
						<Route
							path="materials"
							element={<AdminMaterialsPage />}
						/>
						<Route
							path="presentation-templates"
							element={<AdminPresentationTemplatesPage />}
						/>
					</Route>

					<Route
						path="/"
						element={<MainLayout />}
					>
						<Route
							index
							element={<HomePage />}
						/>
						<Route
							path="billing"
							element={
								<PrivateRoute>
									<BillingPage />
								</PrivateRoute>
							}
						/>
						<Route
							path="legal/terms"
							element={<LegalTermsPage />}
						/>
						<Route
							path="legal/offer"
							element={<LegalOfferPage />}
						/>
						<Route
							path="legal/privacy"
							element={<LegalPrivacyPage />}
						/>
						<Route
							path="legal/consent"
							element={<LegalConsentPage />}
						/>
						<Route
							path="library"
							element={<LibraryPage />}
						/>
						<Route
							path="/subjects"
							element={<SubjectsPage />}
						/>
						<Route
							path="subjects-materials/:subjectCode"
							element={<SubjectsMaterialsPage />}
						/>
						<Route
							path="/subjects-materials/:subjectCode/detail/:cardId"
							element={
								<PrivateRoute>
									<SubjectDetailPage />
								</PrivateRoute>
							}
						/>
						<Route
							path="/subject-windows/:subjectCode"
							element={<SubjectWindowsPage />}
						/>
						<Route
							path="ai-chat"
							element={
								<PrivateRoute>
									<AIChatPage />
								</PrivateRoute>
							}
						/>
						<Route
							path="ai-preza"
							element={
								<PrivateRoute>
									<AIPrezaPage />
								</PrivateRoute>
							}
						/>
						<Route
							path="presentations"
							element={
								<PrivateRoute>
									<PresentationsListPage />
								</PrivateRoute>
							}
						/>
						<Route
							path="presentations/:id/edit"
							element={
								<PrivateRoute>
									<PresentationEditorPage />
								</PrivateRoute>
							}
						/>
						<Route
							path="ai-test"
							element={
								<PrivateRoute>
									<AITestPage />
								</PrivateRoute>
							}
						/>
						<Route
							path="profile"
							element={
								<PrivateRoute>
									<ProfilePage />
								</PrivateRoute>
							}
						/>
						<Route
							path="profile-settings"
							element={
								<PrivateRoute>
									<ProfileSettingsPage />
								</PrivateRoute>
							}
						/>
						<Route
							path="tests"
							element={<TestsPage />}
						/>
						<Route
							path="take-test/:testId"
							element={
								<PrivateRoute>
									<TakeTestPage />
								</PrivateRoute>
							}
						/>
						<Route
							path="lesson-plans/:code/:quarter?/:grade?"
							element={<LessonPlansPage />}
						/>
						<Route path="lesson-plans-list">
							<Route
								index
								element={
									<Navigate
										to="5/q1"
										replace
									/>
								}
							/>
							<Route
								path=":grade/:quarter"
								element={<LessonPlansListPage />}
							/>
						</Route>
						<Route
							path="*"
							element={<NotFoundPage />}
						/>
					</Route>
				</Routes>
			</Suspense>
		</>
	)
}
