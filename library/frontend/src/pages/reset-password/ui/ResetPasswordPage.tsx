import { ResetPasswordForm } from '@/features/auth/ui/reset-password-form/ui/ResetPasswordForm';
import s from './ResetPasswordPage.module.scss';
import { AuthAside } from '@/widgets/auth-aside';

export const ResetPasswordPage = () => {
    return (
        <div className={s.ResetPasswordPage}>
            <div className={s.illustration}>
                <AuthAside />
            </div>
            <div className={s.form}>
                <ResetPasswordForm />
            </div>
        </div>
    );
};

export default ResetPasswordPage;
