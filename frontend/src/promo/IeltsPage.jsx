// Лендинг DaraIELTS: центрированный первый экран с крупным «9.0» в лавровых ветвях, бегущая строка стран,
// тур по платформе во вкладках (окно браузера с боковым меню), калькулятор overall, функции,
// карточка раннего доступа с формой, вопросы и подвал с колонками.
// Продукт не запущен: вместо отзывов и сертификатов — примеры интерфейса с подписью «пример».
import { useEffect, useState } from "react";
import { FAMILY, LANGS, WaitlistForm, Wordmark, useLang } from "./Promo.jsx";
import { IeltsMock, ARTS } from "./art.jsx";
import { BandCalc } from "./widgets.jsx";
import "./ielts-page.css";

const MODS = ["Listening", "Reading", "Writing", "Speaking"];
const DIAG = [6.5, 6.0, 5.5, 6.0];

// Ветка лавра: листья вдоль дуги, через один — наружу и внутрь. Правая ветка — зеркальная копия.
function Laurel({ side }) {
  // Дуга окружности (центр 150,128, радиус 120) от низа (100°) вверх-влево (232°); лист смотрит по касательной.
  const pt = (deg) => [150 + 120 * Math.cos((deg * Math.PI) / 180), 128 + 120 * Math.sin((deg * Math.PI) / 180)];
  const leaves = [];
  for (let i = 0; i < 11; i += 1) {
    const deg = 104 + i * 12;
    const [x, y] = pt(deg);
    const s = 1 - i * 0.035;
    leaves.push({ x, y, a: deg + 90 - 34, s }, { x, y, a: deg + 90 + 34, s });
  }
  const [x0, y0] = pt(100);
  const [x1, y1] = pt(236);
  return (
    <svg className={`il-laurel il-laurel-${side}`} viewBox="-24 0 184 262" aria-hidden="true">
      <defs>
        <linearGradient id={`il-gold-${side}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFC94D" /><stop offset="1" stopColor="#E89A12" />
        </linearGradient>
      </defs>
      <path d={`M${x0.toFixed(1)} ${y0.toFixed(1)} A120 120 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`} fill="none" stroke="#E89A12" strokeWidth="4" strokeLinecap="round" />
      {leaves.map((l, i) => (
        <ellipse key={i} cx="0" cy="0" rx={22 * l.s} ry={8 * l.s} fill={`url(#il-gold-${side})`}
          transform={`translate(${l.x} ${l.y}) rotate(${l.a}) translate(${18 * l.s} 0)`} />
      ))}
    </svg>
  );
}

function Cta({ children, className = "" }) {
  return <a className={`il-btn il-btn-solid ${className}`} href="#join">{children}<span aria-hidden="true">→</span></a>;
}

// Два «листа» под первым экраном: отчёт диагностики и план недели (пример интерфейса)
function HeroCards({ t }) {
  const r = t.report;
  return (
    <figure className="il-cards">
      <figcaption>{t.cardsLabel}</figcaption>
      <div className="il-cards-row">
        <div className="il-sheet il-sheet-l">
          <div className="il-sheet-head"><img src="/ielts-logo.svg?v=2" alt="" width="22" height="22" /><b>{r.title}</b><span>Academic</span></div>
          <div className="il-sheet-bands">
            {MODS.map((m, i) => (
              <div key={m} className={DIAG[i] === 5.5 ? "is-weak" : ""}><span lang="en">{m}</span><b>{DIAG[i].toFixed(1)}</b></div>
            ))}
          </div>
          <div className="il-sheet-total">
            <div><span>{r.overall}</span><b>6.0</b></div>
            <i aria-hidden="true">→</i>
            <div className="is-target"><span>{r.target}</span><b>7.0</b></div>
          </div>
          <p className="il-sheet-foot">{r.weeks} · {r.start}</p>
        </div>
        <div className="il-sheet il-sheet-r">
          <div className="il-sheet-head"><img src="/ielts-logo.svg?v=2" alt="" width="22" height="22" /><b>{t.plan.title}</b></div>
          <ul className="il-week">
            {t.plan.days.map((d, i) => (
              <li key={d} className={i < 2 ? "is-done" : i === 2 ? "is-today" : ""}><span>{d}</span><p lang={i === 4 ? undefined : "en"}>{t.plan.tasks[i]}</p></li>
            ))}
          </ul>
        </div>
      </div>
    </figure>
  );
}

// ---------- Экраны тура ----------
function DiagScreen({ m }) {
  return (
    <div className="ts">
      <h4>{m.title}</h4><p className="ts-lead">{m.lead}</p>
      <div className="ts-bars">
        {MODS.map((x, i) => (
          <div key={x} className={`ts-bar ${i === 2 ? "is-weak" : ""}`} style={{ "--v": DIAG[i] / 9 }}>
            <span lang="en">{x}</span><i /><b>{DIAG[i].toFixed(1)}</b>{i === 2 && <em>{m.weak}</em>}
          </div>
        ))}
      </div>
    </div>
  );
}

function PlanScreen({ m, days, tasks }) {
  return (
    <div className="ts">
      <h4>{m.title}</h4><p className="ts-lead">{m.lead}</p>
      <div className="ts-weeks" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => <i key={i} className={i < 3 ? "is-done" : i === 3 ? "is-now" : ""}>{i + 1}</i>)}
      </div>
      <ul className="ts-tasks">
        {days.map((d, i) => (
          <li key={d} className={i < 2 ? "is-done" : i === 2 ? "is-today" : ""}>
            <span className="ts-day">{d}</span><span>{tasks[i]}</span>
            <small>{i < 2 ? m.done : i === 2 ? m.today : ""}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SpeakingScreen({ m }) {
  const bars = [8, 14, 22, 30, 18, 26, 34, 20, 12, 28, 36, 24, 16, 30, 22, 10, 18, 26, 32, 20, 14, 24, 30, 16, 8, 20, 28, 18, 12, 22];
  return (
    <div className="ts ts-split">
      <div>
        <p className="ts-tag" lang="en">{m.part}</p>
        <p className="ts-q" lang="en">{m.q}</p>
        <div className="ts-wave" aria-hidden="true">{bars.map((h, i) => <i key={i} style={{ "--h": `${h}px`, "--d": `${i * 0.05}s` }} />)}</div>
        <p className="ts-note">{m.note}</p>
      </div>
      <aside className="ts-crit">
        <div className="ts-overall"><span>Speaking</span><b>6.5</b></div>
        {m.crit.map(([c, v]) => (
          <div key={c} className="ts-c" style={{ "--v": v / 9 }}><span lang="en">{c}</span><b>{v.toFixed(1)}</b><i /></div>
        ))}
      </aside>
    </div>
  );
}

function ProgressScreen({ m }) {
  const pts = [5.5, 5.5, 6.0, 6.0, 6.5, 6.5];
  const X = (i) => 30 + i * 100;
  const Y = (v) => 190 - (v - 5) * 70;
  return (
    <div className="ts">
      <h4>{m.title}</h4><p className="ts-lead">{m.lead}</p>
      <svg className="ts-chart" viewBox="0 0 560 220" role="img" aria-label={`${m.title}: ${pts.join(", ")}`}>
        {[5, 6, 7].map((v) => (
          <g key={v}><line x1="20" x2="550" y1={Y(v)} y2={Y(v)} /><text x="0" y={Y(v) + 4}>{v.toFixed(1)}</text></g>
        ))}
        <line className="ts-target" x1="20" x2="550" y1={Y(7)} y2={Y(7)} />
        <text className="ts-target-t" x="550" y={Y(7) - 8} textAnchor="end">{m.target} 7.0</text>
        <polyline points={pts.map((v, i) => `${X(i)},${Y(v)}`).join(" ")} pathLength="1" />
        {pts.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r="6" />)}
      </svg>
    </div>
  );
}

function Tour({ t, top, mockText }) {
  const [tab, setTab] = useState("diag");
  const sideFor = { diag: 2, plan: 1, writing: 3, speaking: 4, progress: 5 };
  return (
    <section className="il-sec il-tour" id="tour">
      <h2>{t.title}</h2>
      <div className="il-tabs" role="tablist" aria-label={t.title}>
        {t.tabs.map(([k, l]) => (
          <button key={k} type="button" role="tab" id={`il-tab-${k}`} aria-selected={tab === k} aria-controls="il-tabpanel" onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      <div className="il-browser">
        <div className="il-browser-bar" aria-hidden="true"><i /><i /><i /><span>ielts.daralearn.kz</span></div>
        <div className="il-app">
          <nav className="il-app-side" aria-hidden="true">
            <div className="il-app-brand"><img src="/ielts-logo.svg?v=2" alt="" width="26" height="26" /><b>DaraIELTS</b></div>
            {t.side.map((s, i) => <span key={s} className={i === sideFor[tab] ? "is-on" : ""}>{s}</span>)}
          </nav>
          <div className="il-app-main" role="tabpanel" id="il-tabpanel" aria-labelledby={`il-tab-${tab}`} key={tab}>
            {tab === "diag" && <DiagScreen m={t.diag} />}
            {tab === "plan" && <PlanScreen m={t.planT} days={top.plan.days} tasks={top.plan.tasks} />}
            {tab === "writing" && <div className="ts ts-writing" style={{ "--p": 1 }}><IeltsMock m={mockText} /></div>}
            {tab === "speaking" && <SpeakingScreen m={t.speaking} />}
            {tab === "progress" && <ProgressScreen m={t.progress} />}
          </div>
        </div>
      </div>
      <p className="il-caption">{t.caption}</p>
      <Cta>{top.cta}</Cta>
    </section>
  );
}

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll(".il-reveal");
    const io = new IntersectionObserver((list) => list.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

export default function IeltsPage({ text, name = "DaraIELTS", logo = "/ielts-logo.svg?v=2", fields = [] }) {
  const [t, lang, setLang] = useLang(text);
  const [scrolled, setScrolled] = useState(false);
  useReveal();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const top = t.top;
  const arts = ARTS.ielts;
  const langSwitch = (cls) => (
    <div className={cls} role="group" aria-label={t.nav.lang}>
      {LANGS.map(([k, l]) => <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)} lang={k}>{l}</button>)}
    </div>
  );
  return (
    <div className="pr pr-ielts il">
      <a className="il-skip" href="#join">{t.nav.join}</a>
      <header className={`il-head ${scrolled ? "is-scrolled" : ""}`}>
        <div className="il-wrap il-head-in">
          <a className="il-brand" href="/" aria-label={name}>
            <img src={logo} alt="" width="34" height="34" />
            <span><b><Wordmark name={name} /></b><small>{t.family}</small></span>
          </a>
          <nav className="il-nav" aria-label={name}>
            {t.nav.links.map(([href, l]) => <a key={href} href={href}>{l}</a>)}
          </nav>
          {langSwitch("il-langs")}
          <a className="il-btn il-btn-solid il-btn-sm" href="#join">{t.nav.join}<span aria-hidden="true">→</span></a>
        </div>
      </header>

      <main>
        <section className="il-hero">
          <p className="il-status"><span aria-hidden="true" />{top.status}</p>
          <div className="il-score" aria-hidden="true">
            <Laurel side="l" />
            <b>9.0</b>
            <Laurel side="r" />
          </div>
          <h1 key={lang}>{top.title}</h1>
          <p className="il-lead">{top.lead}</p>
          <div className="il-actions">
            <Cta>{top.cta}</Cta>
            <a className="il-btn il-btn-ghost" href="#tour">{top.cta2}</a>
          </div>
          <ul className="il-chips">{top.chips.map((c) => <li key={c}>{c}</li>)}</ul>
          <HeroCards t={top} />
        </section>

        <section className="il-countries" aria-label={t.countries.title}>
          <p className="il-eyebrow">{t.countries.title}</p>
          <div className="il-marquee">
            <ul>{t.countries.items.map((c) => <li key={c}>{c}</li>)}</ul>
            <ul aria-hidden="true">{t.countries.items.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
        </section>

        <Tour t={t.tour} top={top} mockText={t.mock} />

        <section className="il-sec il-calc il-reveal" id="calc">
          <h2>{t.calc.title}</h2>
          <BandCalc t={t.widget} lang={lang} />
        </section>

        <section className="il-sec il-features il-reveal">
          <h2>{t.features.title}</h2>
          <div className="il-feat-grid">
            {t.features.items.map(([title, d], i) => {
              const Art = arts[i];
              return (
                <article key={title} className="il-feat">
                  <div className="il-feat-art"><Art /></div>
                  <h3>{title}</h3>
                  <p>{d}</p>
                </article>
              );
            })}
          </div>
          <Cta>{top.cta}</Cta>
        </section>

        <section className="il-sec il-reveal" id="join">
          <div className="il-early">
            <div className="il-early-text">
              <div className="il-seal" aria-hidden="true">
                <svg viewBox="0 0 120 120">
                  <path d="M60 4l9 9 12-4 4 12 12 3-2 12 9 9-8 9 4 12-12 4-2 12-12-1-8 9-9-8-12 4-4-12-12-3 2-12-9-9 8-9-4-12 12-4 2-12 12 1z" />
                  <circle cx="60" cy="60" r="38" />
                </svg>
                <span>{t.early.badge[0]}<br />{t.early.badge[1]}</span>
              </div>
              <h2>{t.early.title}</h2>
              <p className="il-early-lead">{t.early.lead}</p>
              <ul className="il-perks">{t.early.perks.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
            <WaitlistForm key={lang} t={t} source="ielts" fields={fields} />
          </div>
        </section>

        <section className="il-sec il-faq il-reveal" id="faq">
          <h2>{t.faq.title}</h2>
          <div className="il-faq-list">
            {[...t.faq.items, ...t.faqMore].map(([q, a]) => (
              <details key={q}><summary>{q}</summary><p>{a}</p></details>
            ))}
          </div>
        </section>
      </main>

      <footer className="il-foot">
        <div className="il-wrap il-foot-cols">
          <div className="il-foot-brand">
            <a className="il-brand" href="/"><img src={logo} alt="" width="34" height="34" /><span><b><Wordmark name={name} /></b></span></a>
            <p>{t.footCols.about}</p>
          </div>
          <div>
            <h3>{t.footCols.products}</h3>
            <ul>
              {FAMILY.map(([n, href, k]) => (
                <li key={k}>{k === "ielts" ? <span aria-current="page"><Wordmark name={n} /></span> : <a href={href}><Wordmark name={n} /></a>}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>{t.footCols.lang}</h3>
            {langSwitch("il-foot-langs")}
          </div>
        </div>
        <div className="il-wrap il-foot-legal">
          <p>{t.legal}</p>
          <p>© {new Date().getFullYear()} DaraLearn · {t.footer}</p>
        </div>
      </footer>
    </div>
  );
}
