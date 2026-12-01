import s from './LoginPage.module.scss';
import { AuthAside } from '@/widgets/auth-aside';
import { LoginForm } from '@/features/auth/ui/login-form';

export const LoginPage = () => {
    return (
        <div className={s.LoginPage}>
            <div className={s.illustration}>
                <AuthAside />
            </div>
            <div className={s.form}>
                <LoginForm />
            </div>
        </div>
    );
};

export default LoginPage;
