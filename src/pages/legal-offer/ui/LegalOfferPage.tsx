import { LegalDocument } from '@/shared/ui/legal-document';
import content from '@/shared/legal/public_offer.md?raw';

export const LegalOfferPage = () => (
    <LegalDocument title="Публичная оферта" content={content} />
);

export default LegalOfferPage;
