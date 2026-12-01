import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
    resetPasswordSchema,
    type ResetPasswordFormData
} from '@/entities/user';
import { formatNumericInput } from '../lib/formatters';

export const useResetPasswordForm = (
    onSubmit: (data: ResetPasswordFormData) => void
) => {
    const form = useForm<ResetPasswordFormData>({
        resolver: zodResolver(resetPasswordSchema),
        mode: 'onChange',
        reValidateMode: 'onSubmit'
    });

    const handleIinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const formatted = formatNumericInput(e.target.value, 12);
        form.setValue('iin', formatted, {
            shouldValidate: form.formState.isSubmitted
        });
    };

    return {
        ...form,
        handleIinChange,
        onSubmit: form.handleSubmit(onSubmit)
    };
};
