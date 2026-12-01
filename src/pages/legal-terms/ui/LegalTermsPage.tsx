import { LegalDocument } from '@/shared/ui/legal-document';
import content from '@/shared/legal/terms_of_use.md?raw';

export const LegalTermsPage = () => (
    <LegalDocument title="Пользовательское соглашение" content={content} />
);

export default LegalTermsPage;
