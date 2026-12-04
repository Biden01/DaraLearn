import { platformClient } from '@/shared/api/apiClient';

interface RegisterData {
    iin: string;
    name: string;
    phoneNumber: string;
    password: string;
    confirmPassword: string;
    acceptTerms: boolean;
}

/** Регистрация учителя на платформе DaraUstaz. После неё человек сразу вошёл (cookie). */
export const registerUser = async (data: RegisterData): Promise<void> => {
    await platformClient.post('/auth/register-teacher', {
        iin: data.iin,
        name: data.name,
        phone: data.phoneNumber,
        password: data.password,
        accept_terms: data.acceptTerms
    });
};

/** Коды ошибок платформы -> понятный текст. */
export const AUTH_ERRORS: Record<string, string> = {
    bad_credentials: 'ЖСН/телефон немесе құпиясөз қате',
    too_many_attempts: 'Тым көп әрекет. 10 минуттан кейін қайталаңыз',
    iin_taken: 'Бұл ЖСН-мен аккаунт бар. Кіріп көріңіз',
    phone_taken: 'Бұл телефон нөмірі басқа аккаунтта тіркелген',
    bad_iin: 'ЖСН қате: бақылау цифры сәйкес келмейді',
    bad_phone: 'Телефон нөмірі қате',
    weak_password: 'Құпиясөзде бас әріп, кіші әріп және цифр болуы керек',
    terms_required: 'Шарттармен келісу қажет'
};

export const authErrorText = (error: unknown, fallback: string): string => {
    const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
    if (typeof detail === 'string') return AUTH_ERRORS[detail] ?? detail;
    return fallback;
};
