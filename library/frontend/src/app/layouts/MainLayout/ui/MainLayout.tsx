import { useAuthStore, selectIsAuthenticated } from '@/entities/user'
import { CreateKMZHModal } from '@/features/create-kmzh'
import { CreateMaterialModal } from '@/features/create-material'
import { CreateTestModal } from '@/features/create-test'
import { AppShell } from '@/widgets/app-shell'
import { Breadcrumb } from '@/widgets/breadcrumb'
import { Footer } from '@/widgets/footer'
import { Header } from '@/widgets/header'
import { SpeedDial } from '@/widgets/speed-dial/ui/SpeedDial'
import { Outlet } from 'react-router-dom'
import s from './MainLayout.module.scss'

import { t } from '@/shared/i18n'
export const MainLayout = () => {
	// Каталогты қарау логинсіз ашық, ал материал/ҚМЖ/тест құру - тіркелгендерге
	// ғана. Сондықтан қонақта қалқымалы «+» түймесі мен құру модалдары мүлдем
	// шықпайды: басылса да API 401 қайтарар еді.
	const isAuthenticated = useAuthStore(selectIsAuthenticated)
	const canCreate = isAuthenticated()

	const createTools = canCreate && (
		<>
			<SpeedDial />
			<CreateMaterialModal />
			<CreateKMZHModal />
			<CreateTestModal />
		</>
	)

	// Вошедший учитель — оболочка платформы (меню слева, как в кабинете /app).
	if (canCreate) {
		return (
			<AppShell>
				<Breadcrumb />
				<Outlet />
				{createTools}
			</AppShell>
		)
	}

	return (
		<div className={s.shell}>
			<a
				href="#main-content"
				className="skip-link"
			>
				{t('Мазмұнға өту')}
			</a>

			<Header />

			<main
				id="main-content"
				className={s.mainLayout}
			>
				<Breadcrumb />
				<Outlet />
			</main>

			<Footer />

			{createTools}
		</div>
	)
}
