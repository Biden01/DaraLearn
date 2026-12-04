import { AIChat } from '@/features/ai-chat';
import { AIToolLayout } from '@/features/ai-tools/ui/AIToolLayout/AIToolLayout';

export const AIChatPage = () => {
    return (
        <AIToolLayout>
            <AIChat />
        </AIToolLayout>
    );
};

export default AIChatPage;
