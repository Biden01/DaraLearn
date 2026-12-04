import { platformClient } from '@/shared/api/apiClient';

interface LoginData {
    iin: string;
    password: string;
}

/** Вход на платформе DaraUstaz: ИИН, телефон или email + пароль. Сессия — cookie. */
export const loginUser = async (data: LoginData): Promise<void> => {
    await platformClient.post('/auth/login', {
        login: data.iin.trim(),
        password: data.password
    });
};

export const logoutUser = async (): Promise<void> => {
    await platformClient.post('/auth/logout');
};
