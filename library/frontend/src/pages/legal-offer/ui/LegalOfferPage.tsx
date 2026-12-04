import { LegalDocument } from '@/shared/ui/legal-document';
import content from '@/shared/legal/public_offer.md?raw';

import { t } from '@/shared/i18n'
export const LegalOfferPage = () => (
    <LegalDocument title={t('Публичная оферта')} content={content} />
);

export default LegalOfferPage;
