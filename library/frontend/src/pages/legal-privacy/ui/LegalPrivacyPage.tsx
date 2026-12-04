import { LegalDocument } from '@/shared/ui/legal-document';
import content from '@/shared/legal/privacy_policy.md?raw';

import { t } from '@/shared/i18n'
export const LegalPrivacyPage = () => (
    <LegalDocument title={t('Политика конфиденциальности')} content={content} />
);

export default LegalPrivacyPage;
