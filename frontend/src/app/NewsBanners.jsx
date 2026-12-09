// Фирменные баннеры DaraUstaz для карусели «Жаңалықтар» — пока админ не добавил своих новостей с картинкой.
// Четыре макета в двух стилях (по образцам, которые прислала команда):
//   «corp»  — строгий: тёмно-синий блок с логотипом, светлая половина с крупным заголовком, фото, точки и полосы;
//   «diag»  — диагональные синие полосы слева, жирный заголовок капсом справа, шевроны;
//   «promo» — яркий градиент, фото по центру, плашка-цифра, заголовок капсом и белая карточка с фактами;
//   «net»   — тёмно-синий с узором из линий, текст и изогнутая стрелка к кнопке.
// Всё нарисовано CSS/SVG (app.css → .bb-*), фото — из лендинга (/landing/slide-N.jpg). Тексты — t.news.brand.

const Logo = ({ light }) => (
  <span className={`bb-logo ${light ? "light" : ""}`}>
    <img src="/du-logo.svg" alt="" /> <b>DaraUstaz</b>
  </span>
);

const Dots = ({ className }) => <span className={`bb-dots ${className || ""}`} aria-hidden="true" />;
const Cta = ({ children }) => (
  <span className="bb-cta">{children}<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
);

function Corp({ c }) {
  return (
    <div className="bb bb-corp">
      <div className="bb-corp-side"><Logo light /><span className="bb-corp-tag">{c.tag}</span></div>
      <div className="bb-corp-main">
        <Dots className="tl" />
        <span className="bb-stripes" aria-hidden="true" />
        <div className="bb-corp-text">
          <span className="bb-thin">{c.l1}</span>
          <span className="bb-bold">{c.l2}</span>
          <Cta>{c.cta}</Cta>
        </div>
        <div className="bb-corp-photo"><img src="/landing/slide-1.jpg" alt="" draggable="false" /><span className="bb-corp-sq" /></div>
      </div>
    </div>
  );
}

function Diag({ c }) {
  return (
    <div className="bb bb-diag">
      <span className="bb-diag-a" /><span className="bb-diag-b" /><span className="bb-diag-c" />
      <Dots className="top" />
      <span className="bb-ring r1" /><span className="bb-ring r2" />
      <div className="bb-diag-text">
        <span className="bb-caps">{c.l1}</span>
        <span className="bb-caps">{c.l2} <em>{c.l3}</em></span>
        <span className="bb-diag-sub">{c.sub}</span>
        <Cta>{c.cta}</Cta>
      </div>
      <span className="bb-chev" aria-hidden="true">{"‹‹‹‹‹‹‹‹"}</span>
      <span className="bb-diag-bar" />
      <span className="bb-diag-logo"><Logo /></span>
    </div>
  );
}

function Promo({ c }) {
  return (
    <div className="bb bb-promo">
      <span className="bb-promo-glow" />
      <div className="bb-promo-left">
        <Logo light />
        <span className="bb-pill">{c.pill}</span>
        <span className="bb-promo-h">{c.title}</span>
        <span className="bb-promo-p">{c.sub}</span>
      </div>
      <div className="bb-promo-photo"><img src="/landing/slide-3.jpg" alt="" draggable="false" /></div>
      <div className="bb-promo-card">
        {c.facts.map((f, k) => (
          <span key={f} className="bb-fact"><i>({k + 1})</i>{f}</span>
        ))}
        {c.notes.map((n) => <span key={n} className="bb-note">{n}<i /></span>)}
      </div>
    </div>
  );
}

function Net({ c }) {
  return (
    <div className="bb bb-net">
      <svg className="bb-net-lines" viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true">
        {[0, 1, 2].map((k) => (
          <path key={k} d={`M${-40 + k * 60} 320 C ${60 + k * 60} 120, ${120 + k * 60} 60, ${260 + k * 60} -20`} />
        ))}
      </svg>
      <svg className="bb-net-mesh" viewBox="0 0 400 300" aria-hidden="true">
        {[[40, 60, 120, 30], [120, 30, 200, 90], [200, 90, 300, 40], [120, 30, 160, 150], [160, 150, 200, 90], [160, 150, 260, 200],
          [260, 200, 300, 40], [260, 200, 360, 150], [300, 40, 360, 150], [40, 60, 160, 150], [360, 150, 380, 260], [260, 200, 380, 260]].map(([a, b, x, y], k) => (
          <line key={k} x1={a} y1={b} x2={x} y2={y} />
        ))}
        {[[40, 60], [120, 30], [200, 90], [300, 40], [160, 150], [260, 200], [360, 150], [380, 260]].map(([x, y], k) => <circle key={k} cx={x} cy={y} r="4" />)}
      </svg>
      <div className="bb-net-text">
        <span className="bb-net-h"><em>DaraUstaz</em> {c.title}</span>
        <span className="bb-net-p">{c.sub}</span>
      </div>
      <div className="bb-net-go">
        <svg className="bb-arrow" viewBox="0 0 90 50" aria-hidden="true"><path d="M4 40 C 20 6, 62 2, 80 30" /><path d="M70 30 L80 31 L82 20" /></svg>
        <Cta>{c.cta}</Cta>
      </div>
      <span className="bb-net-logo"><Logo light /></span>
    </div>
  );
}

const DESIGNS = { corp: Corp, diag: Diag, promo: Promo, net: Net };
// [ключ текста, макет, куда ведёт]
export const BRAND_BANNERS = [["guide", "corp", "#/guide"], ["ai", "diag", "#/ai"], ["library", "promo", "#/library"], ["pres", "net", "#/pres"]];

export function BrandSlide({ design, c }) {
  const D = DESIGNS[design];
  return D ? <D c={c} /> : null;
}
