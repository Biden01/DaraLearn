import { LegalDocument } from '@/shared/ui/legal-document';
import content from '@/shared/legal/personal_data_consent.md?raw';

export const LegalConsentPage = () => (
    <LegalDocument
        title="Согласие на обработку персональных данных"
        content={content}
    />
);

export default LegalConsentPage;
