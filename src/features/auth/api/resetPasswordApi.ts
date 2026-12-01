import { apiClient } from '@/shared/api/apiClient';

interface RequestPasswordResetResponse {
    token: string;
    message: string;
}

export const requestPasswordReset = async (
    iin: string,
    document: File
): Promise<RequestPasswordResetResponse> => {
    const formData = new FormData();
    formData.append('iin', iin);
    formData.append('document', document);

    const response = await apiClient.post<RequestPasswordResetResponse>(
        '/auth/reset-password/request',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return response.data;
};

export type PasswordResetStatus =
    | 'pending'
    | 'approved'
    | 'rejected'
    | 'completed';

interface PasswordResetStatusResponse {
    status: PasswordResetStatus;
    message: string;
}

export const getPasswordResetStatus = async (
    token: string
): Promise<PasswordResetStatusResponse> => {
    const response = await apiClient.get<PasswordResetStatusResponse>(
        `/auth/reset-password/status/${token}`
    );
    return response.data;
};

interface ConfirmPasswordResetData {
    token: string;
    new_password: string;
    confirm_password: string;
}

interface ConfirmPasswordResetResponse {
    message: string;
}

export const confirmPasswordReset = async (
    data: ConfirmPasswordResetData
): Promise<ConfirmPasswordResetResponse> => {
    const formData = new FormData();
    formData.append('token', data.token);
    formData.append('new_password', data.new_password);
    formData.append('confirm_password', data.confirm_password);

    const response = await apiClient.post<ConfirmPasswordResetResponse>(
        '/auth/reset-password/confirm',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return response.data;
};
