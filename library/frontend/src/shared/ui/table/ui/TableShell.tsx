import clsx from 'clsx'
import type { ReactNode } from 'react'
import s from './TableShell.module.scss'

interface TableShellProps {
	children: ReactNode
	className?: string
}

/**
 * Кестені айналдыру мен бірыңғай стильдерді беретін қабық.
 * Ішінде қарапайым семантикалық <table> жазылады.
 */
export const TableShell = ({ children, className }: TableShellProps) => {
	return <div className={clsx(s.shell, className)}>{children}</div>
}
