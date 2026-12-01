import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Container } from '@/shared/ui/container';
import s from './LegalDocument.module.scss';

interface LegalDocumentProps {
    title: string;
    content: string;
}

export const LegalDocument = ({ title, content }: LegalDocumentProps) => {
    return (
        <Container className={s.container}>
            <article className={s.document}>
                <h1 className={s.pageTitle}>{title}</h1>
                <div className={s.markdown}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {content}
                    </ReactMarkdown>
                </div>
            </article>
        </Container>
    );
};
