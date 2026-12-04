import { forwardRef } from 'react';
import { clsx } from 'clsx';
import s from './Checkbox.module.scss';

export interface CheckboxProps
    extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
    error?: string;
    label: React.ReactNode;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
    ({ label, error, className, id, ...props }, ref) => {
        return (
            <div className={s.field}>
                <label className={clsx(s.wrapper, className)} htmlFor={id}>
                    <input
                        {...props}
                        ref={ref}
                        id={id}
                        type="checkbox"
                        className={clsx(s.input, error && s.inputError)}
                    />
                    <span className={s.box} aria-hidden="true" />
                    <span className={s.label}>{label}</span>
                </label>
                {error && <span className={s.error}>{error}</span>}
            </div>
        );
    }
);

Checkbox.displayName = 'Checkbox';
