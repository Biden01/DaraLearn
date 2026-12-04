import { LegalDocument } from '@/shared/ui/legal-document';
import content from '@/shared/legal/terms_of_use.md?raw';

import { t } from '@/shared/i18n'
export const LegalTermsPage = () => (
    <LegalDocument title={t('Пользовательское соглашение')} content={content} />
);

export default LegalTermsPage;
