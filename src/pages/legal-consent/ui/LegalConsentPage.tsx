import { LegalDocument } from '@/shared/ui/legal-document';
import content from '@/shared/legal/personal_data_consent.md?raw';

import { t } from '@/shared/i18n'
export const LegalConsentPage = () => (
    <LegalDocument
        title={t('Согласие на обработку персональных данных')}
        content={content}
    />
);

export default LegalConsentPage;
