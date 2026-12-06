// Правовые документы DaraUstaz (#/legal/terms|offer|privacy|consent) — открыты и без входа.
import terms from "../legal/terms_of_use.md?raw";
import offer from "../legal/public_offer.md?raw";
import privacy from "../legal/privacy_policy.md?raw";
import consent from "../legal/personal_data_consent.md?raw";
import { Markdown } from "../markdown.jsx";
import { useApp } from "../ui.jsx";

const DOCS = { terms, offer, privacy, consent };
export const LEGAL_KEYS = Object.keys(DOCS);

export default function Legal() {
  const { t, route } = useApp();
  const key = DOCS[route.param] ? route.param : "terms";
  const L = t.ul.legal;
  return (
    <div className="legal-page">
      <nav className="tabs legal-tabs" aria-label={L.title}>
        {LEGAL_KEYS.map((k) => <a key={k} href={`#/legal/${k}`} className={k === key ? "on" : ""} aria-current={k === key ? "page" : undefined}>{L.docs[k]}</a>)}
      </nav>
      <article className="card legal-doc"><Markdown text={DOCS[key]} /></article>
    </div>
  );
}
