import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginFormData } from '@/entities/user';

export const useLoginForm = (onSubmit: (data: LoginFormData) => void) => {
    const form = useForm<LoginFormData>({
        resolver: zodResolver(loginSchema),
        mode: 'onSubmit',
        reValidateMode: 'onChange'
    });

    // Поле принимает ИИН, телефон или email — ничего не обрезаем, только убираем пробелы по краям.
    const handleIinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        form.setValue('iin', e.target.value.trimStart(), {
            shouldValidate: form.formState.isSubmitted
        });
    };

    return { ...form, handleIinChange, onSubmit: form.handleSubmit(onSubmit) };
};
