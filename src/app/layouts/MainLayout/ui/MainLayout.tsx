import { useAuthStore } from '@/entities/user'
import { CreateKMZHModal } from '@/features/create-kmzh'
import { CreateMaterialModal } from '@/features/create-material'
import { CreateTestModal } from '@/features/create-test'
import { Breadcrumb } from '@/widgets/breadcrumb'
import { Footer } from '@/widgets/footer'
import { Header } from '@/widgets/header'
import { SpeedDial } from '@/widgets/speed-dial/ui/SpeedDial'
import { Outlet } from 'react-router-dom'
import s from './MainLayout.module.scss'

export const MainLayout = () => {
	// Каталогты қарау логинсіз ашық, ал материал/ҚМЖ/тест құру - тіркелгендерге
	// ғана. Сондықтан қонақта қалқымалы «+» түймесі мен құру модалдары мүлдем
	// шықпайды: басылса да API 401 қайтарар еді.
	const isAuthenticated = useAuthStore(state => state.isAuthenticated)
	const canCreate = isAuthenticated()

	return (
		<div className={s.shell}>
			<a
				href="#main-content"
				className="skip-link"
			>
				Мазмұнға өту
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

			{canCreate && (
				<>
					<SpeedDial />
					<CreateMaterialModal />
					<CreateKMZHModal />
					<CreateTestModal />
				</>
			)}
		</div>
	)
}
