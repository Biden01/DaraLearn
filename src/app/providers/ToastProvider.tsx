import { Toaster } from 'react-hot-toast'

export const ToastProvider = () => {
	return (
		<Toaster
			position="top-center"
			// Хабарламалар жабысқақ header-дің астынан шығады
			containerStyle={{ top: 88 }}
			toastOptions={{
				duration: 4000,
				style: {
					maxWidth: '420px',
					padding: '12px 16px',
					borderRadius: '12px',
					border: '1px solid #e3e8e5',
					background: '#ffffff',
					color: '#16201b',
					fontSize: '14px',
					lineHeight: 1.45,
					boxShadow: '0 10px 28px rgba(16, 32, 24, 0.1)'
				},
				success: {
					iconTheme: {
						primary: '#0058f4',
						secondary: '#ffffff'
					}
				},
				error: {
					iconTheme: {
						primary: '#e5484d',
						secondary: '#ffffff'
					}
				}
			}}
		/>
	)
}
