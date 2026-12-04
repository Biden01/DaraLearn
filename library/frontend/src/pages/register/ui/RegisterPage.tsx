import { RegisterForm } from '@/features/auth/ui/register-form';
import s from './RegisterPage.module.scss';
import { AuthAside } from '@/widgets/auth-aside';

export const RegisterPage = () => {
    return (
        <div className={s.RegisterPage}>
            <div className={s.illustration}>
                <AuthAside />
            </div>
            <div className={s.form}>
                <RegisterForm />
            </div>
        </div>
    );
};

export default RegisterPage;
