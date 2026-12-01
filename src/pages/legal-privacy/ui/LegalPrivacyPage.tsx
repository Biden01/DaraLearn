import { LegalDocument } from '@/shared/ui/legal-document';
import content from '@/shared/legal/privacy_policy.md?raw';

export const LegalPrivacyPage = () => (
    <LegalDocument title="Политика конфиденциальности" content={content} />
);

export default LegalPrivacyPage;
