import s from './Loader.module.scss'

interface LoaderProps {
	text?: string
	subtext?: string
}

export const Loader = ({
	text = 'Жүктелуде...',
	subtext = 'Біраз уақыт күтіңіз'
}: LoaderProps) => {
	return (
		<div
			className={s.loadingState}
			role="status"
			aria-live="polite"
		>
			<div
				className={s.spinner}
				aria-hidden="true"
			/>
			<p className={s.loadingText}>{text}</p>
			<p className={s.loadingSubtext}>{subtext}</p>
		</div>
	)
}
