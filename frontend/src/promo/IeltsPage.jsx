// Лендинг DaraIELTS (красно-сине-белый): анонс, плавающая шапка, первый экран с «9.0» в лавре и карточками-примерами,
// страны, «проблема», цикл подготовки (шаги переключают экраны), «наклейки» с 3D-предметами, тёмно-синий ИИ-сплит, функции в «таблетках»,
// калькулятор, строка фактов, синяя карточка с формой, вопросы, синий подвал.
// Продукт не запущен: вместо отзывов, логотипов клиентов и метрик — примеры интерфейса с подписью «пример».
import { useEffect, useRef, useState } from "react";
import { FAMILY, LANGS, WaitlistForm, Wordmark, useLang } from "./Promo.jsx";
import { IeltsMock, ARTS } from "./art.jsx";
import { BandCalc, Scene } from "./widgets.jsx";
import PricingSection from "../components/ui/pricing-section.jsx";
import { DIAG, MODS, DiagScreen, PlanScreen, ProgressScreen, SpeakingScreen } from "./IeltsScreens.jsx";
import "./ielts-page.css";

const LOGO = "/ielts-logo.svg?v=2";
const STEP_MS = 7000;
const NO_PARAMS = {};
const FLAG_PARAMS = { colors: { brand: "#0059F4", paper: "#FBFAF7" } };
// Наклейки: форма (как в шаблоне «English lessons») и 3D-сцена из scenes.js
const STICKERS = [["arch", "ukBook"], ["talk", "gradCap"], ["bubble", "ukFlags"], ["square", "appleCap"]];

function Stickers({ t }) {
  return (
    <section className="wg-sec wg-stickers">
      <div className="wg-container">
        <div className="wg-center">
          <h2>{t.stickers.title}</h2>
          <p className="wg-lead">{t.stickers.lead}</p>
        </div>
        <div className="wg-stick-grid">
          {STICKERS.map(([shape, kind], i) => (
            <figure key={kind} className={`wg-stick wg-stick-${shape}`}>
              <div className="wg-stick-bg" aria-hidden="true"><i /><i /><span className="wg-stick-dots" /><span className="wg-stick-wave" /></div>
              <figcaption><b>{t.stickers.items[i][0]}</b><span>{t.stickers.items[i][1]}</span></figcaption>
              <Scene kind={kind} params={NO_PARAMS} label={t.stickers.items[i].join(" ")} className="wg-stick-3d" />
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function Arrow() {
  return <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function Chevron() {
  return <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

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
    <svg className={`wg-laurel wg-laurel-${side}`} viewBox="-24 0 184 262" aria-hidden="true">
      <defs>
        <linearGradient id={`wg-leaf-${side}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF5A5F" /><stop offset="1" stopColor="#C21C23" />
        </linearGradient>
      </defs>
      <path d={`M${x0.toFixed(1)} ${y0.toFixed(1)} A120 120 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`} fill="none" stroke="#C21C23" strokeWidth="4" strokeLinecap="round" pathLength="1" className="wg-stem" />
      {leaves.map((l, i) => (
        <ellipse key={i} cx="0" cy="0" rx={22 * l.s} ry={8 * l.s} fill={`url(#wg-leaf-${side})`}
          transform={`translate(${l.x} ${l.y}) rotate(${l.a}) translate(${18 * l.s} 0)`}
          style={{ animationDelay: `${0.35 + Math.floor(i / 2) * 0.08}s` }} />
      ))}
    </svg>
  );
}

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Одна цифра-барабан: лента 0…9 (spins полных оборотов) прокручивается до to
function Roll({ to, spins = 0, delay = 0 }) {
  const strip = [];
  for (let k = 0; k < spins; k += 1) for (let d = 0; d <= 9; d += 1) strip.push(d);
  for (let d = 0; d <= to; d += 1) strip.push(d);
  const [go, setGo] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true))); return () => cancelAnimationFrame(id); }, []);
  return (
    <span className="wg-roll">
      <span className={`wg-roll-strip ${go ? "is-go" : ""}`} style={{ "--n": strip.length - 1, transitionDelay: `${delay}s` }}>
        {strip.map((d, k) => <span key={k}>{d}</span>)}
      </span>
    </span>
  );
}

// «9.0» первого экрана: цифры-барабаны, лавр растёт по листику, блик, наклон за курсором
function Score() {
  const ref = useRef(null);
  useEffect(() => {
    if (reduced()) return undefined;
    const el = ref.current;
    let raf = 0, tx = 0, ty = 0, x = 0, y = 0;
    const tick = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08;
      el.style.setProperty("--rx", `${(-y * 10).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(x * 14).toFixed(2)}deg`);
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    const onMove = (e) => {
      tx = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth - 0.5) * 2));
      ty = Math.max(-1, Math.min(1, (e.clientY / window.innerHeight - 0.5) * 2));
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div className="wg-score" ref={ref} aria-hidden="true">
      <Laurel side="l" />
      <b className="wg-odo">
        <Roll to={9} delay={0.15} />
        <span className="wg-odo-dot">.</span>
        <Roll to={0} spins={1} delay={0.3} />
      </b>
      <Laurel side="r" />
    </div>
  );
}

// Первый экран: отчёт диагностики в центре, вокруг — плавающие карточки, как подсказки внутри продукта
function HeroStage({ t, top }) {
  const f = t.float;
  return (
    <figure className="wg-stage" aria-label={top.cardsLabel}>
      <div className="wg-report">
        <div className="wg-report-head"><img src={LOGO} alt="" width="24" height="24" /><b>{top.report.title}</b><span>Academic</span></div>
        <div className="wg-report-bands">
          {MODS.map((m, i) => (
            <div key={m} className={DIAG[i] === 5.5 ? "is-weak" : ""}><span lang="en">{m}</span><b>{DIAG[i].toFixed(1)}</b></div>
          ))}
        </div>
        <div className="wg-report-total">
          <div><span>{top.report.overall}</span><b>6.0</b></div>
          <Arrow />
          <div className="is-target"><span>{top.report.target}</span><b>7.0</b></div>
        </div>
        <p>{top.report.weeks}</p>
      </div>
      <div className="wg-float wg-f-pink" aria-hidden="true">
        <span lang="en">{f.weak}</span>
        <b>5.5</b>
        <i>↑</i>
      </div>
      <div className="wg-float wg-f-obs" aria-hidden="true">
        <p className="wg-f-title">{f.obs}</p>
        <p>{f.obsText[0]} <mark>{f.obsText[1]}</mark>{f.obsText[2].startsWith(" ") || f.obsText[2].startsWith(".") ? "" : " "}{f.obsText[2]}</p>
        <span className="wg-f-link">{f.obsLink} <Arrow /></span>
      </div>
      <div className="wg-float wg-f-chip" aria-hidden="true"><i>✦</i>{f.plan}</div>
      <div className="wg-float wg-f-blue" aria-hidden="true"><i>♪</i>{f.speaking}</div>
      <div className="wg-float wg-f-target" aria-hidden="true">
        <span>{f.target}</span>
        <div className="wg-f-bars">{[38, 52, 60, 74, 88].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>
      </div>
      <figcaption>{top.cardsLabel}</figcaption>
    </figure>
  );
}

function LoopScreen({ k, t, top, mock }) {
  if (k === "diag") return <DiagScreen m={t.tour.diag} />;
  if (k === "plan") return <PlanScreen m={t.tour.planT} days={top.plan.days} tasks={top.plan.tasks} />;
  if (k === "writing") return <div className="ts ts-writing" style={{ "--p": 1 }}><IeltsMock m={mock} /></div>;
  return <ProgressScreen m={t.tour.progress} />;
}

// Цикл подготовки: четыре шага под панелью; активный шаг сам сменяется, полоса над ним показывает время
function Loop({ t, top }) {
  const steps = t.loop.steps;
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([en]) => setSeen(en.isIntersecting), { threshold: 0.3 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!auto || !seen || reduced()) return undefined;
    const id = setTimeout(() => setI((x) => (x + 1) % steps.length), STEP_MS);
    return () => clearTimeout(id);
  }, [i, auto, seen, steps.length]);
  const pick = (n) => { setAuto(false); setI(n); };
  const k = steps[i][0];
  return (
    <section className="wg-sec wg-loop" id="tour" ref={ref}>
      <div className="wg-container">
        <div className="wg-center">
          <h2>{t.loop.title}</h2>
          <p className="wg-lead">{t.loop.lead}</p>
        </div>
        <div className="wg-loop-panel">
          <div className="wg-browser">
            <div className="wg-browser-bar" aria-hidden="true"><i /><i /><i /><span>ielts.daralearn.kz</span></div>
            <div className="wg-app">
              <nav className="wg-app-side" aria-hidden="true">
                <div className="wg-app-brand"><img src={LOGO} alt="" width="24" height="24" /><b>DaraIELTS</b></div>
                {t.tour.side.map((s, n) => <span key={s} className={n === { diag: 2, plan: 1, writing: 3, progress: 5 }[k] ? "is-on" : ""}>{s}</span>)}
              </nav>
              <div className="wg-app-main" role="tabpanel" id="wg-loop-panel" aria-labelledby={`wg-step-${k}`} key={k}>
                <LoopScreen k={k} t={t} top={top} mock={t.mock} />
              </div>
            </div>
          </div>
          <p className="wg-caption">{t.tour.caption}</p>
        </div>
        <div className="wg-steps" role="tablist" aria-label={t.loop.title}>
          {steps.map(([key, name, title, text], n) => (
            <button key={key} type="button" role="tab" id={`wg-step-${key}`} aria-selected={n === i} aria-controls="wg-loop-panel"
              className={`wg-step ${n === i ? "is-on" : ""} ${n === i && auto && seen ? "is-running" : ""}`} onClick={() => pick(n)}
              style={{ "--ms": `${STEP_MS}ms` }}>
              <span className="wg-step-bar" aria-hidden="true"><i key={`${i}-${auto}`} /></span>
              <span className="wg-step-name">{name}</span>
              <span className="wg-step-title">{title}</span>
              <span className="wg-step-text">{text}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// Функции: «таблетки» сверху, под ними большая розовая карточка выбранной функции
function Offer({ t }) {
  const [i, setI] = useState(0);
  const items = t.features.items;
  const Art = ARTS.ielts[i];
  return (
    <section className="wg-sec wg-offer">
      <div className="wg-container">
        <div className="wg-center">
          <p className="wg-eyebrow">{t.offer.eyebrow}</p>
          <h2>{t.offer.title}</h2>
          <p className="wg-lead">{t.offer.lead}</p>
          <div className="wg-pills" role="tablist" aria-label={t.offer.title}>
            {items.map(([title], n) => (
              <button key={title} type="button" role="tab" aria-selected={n === i} aria-controls="wg-offer-card" onClick={() => setI(n)}>{title}</button>
            ))}
          </div>
        </div>
        <div className="wg-offer-card" id="wg-offer-card" role="tabpanel" key={i}>
          <div className="wg-offer-text">
            <span className="wg-tag">DaraIELTS · {String(i + 1).padStart(2, "0")}</span>
            <h3>{items[i][0]}</h3>
            <p>{items[i][1]}</p>
            <a className="wg-link" href="#join">{t.top.cta} <Arrow /></a>
          </div>
          <div className="wg-offer-art"><Art /></div>
        </div>
      </div>
    </section>
  );
}

function Faq({ t }) {
  const [open, setOpen] = useState(-1);
  const items = [...t.faq.items, ...t.faqMore];
  return (
    <section className="wg-sec wg-faq" id="faq">
      <div className="wg-container wg-faq-layout">
        <div className="wg-faq-intro">
          <h2>{t.faqTitle}</h2>
          <p>{t.faqLead}</p>
        </div>
        <div className="wg-faq-list">
          {items.map(([q, a], n) => (
            <div key={q} className={`wg-faq-card ${open === n ? "is-open" : ""}`}>
              <h3>
                <button type="button" aria-expanded={open === n} aria-controls={`wg-faq-${n}`} onClick={() => setOpen(open === n ? -1 : n)}>
                  <span>{q}</span><span className="wg-chev"><Chevron /></span>
                </button>
              </h3>
              <div className="wg-faq-a" id={`wg-faq-${n}`} role="region" hidden={open !== n}><p>{a}</p></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll(".wg-reveal");
    const io = new IntersectionObserver((list) => list.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

// Тарифы вместо формы (дизайн — общий PricingSection, как у DaraUstaz). Кнопка тарифа раскрывает под карточками
// форму заявки с уже выбранным тарифом: заявка уходит в тот же /api/leads, тариф — в поле «Тариф».
function Plans({ t, fields }) {
  const P = t.plans;
  const [plan, setPlan] = useState(null);
  const box = useRef(null);
  useEffect(() => { if (plan) box.current?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" }); }, [plan]);
  const names = P.items.map((x) => x.name);
  const formText = { ...t, form: { ...t.form, fields: { ...t.form.fields, plan: { label: P.field, options: names } } } };
  return (
    <div className="wg-plans">
      <PricingSection id="join" kicker={P.kicker} title={P.title[0]} accent={P.title[1]} lead={P.lead}
        plans={P.items.map((x) => ({
          name: x.name, badge: x.badge, popular: x.popular, priceText: x.price, per: x.per, note: x.note, items: x.items,
          cta: { label: x.cta, href: "#join-form", onClick: (e) => { e.preventDefault(); setPlan(x.name); } },
        }))}>
        <div id="join-form" ref={box} className={`wg-plan-form ${plan ? "is-open" : ""}`} hidden={!plan}>
          {plan && (
            <>
              <div className="wg-plan-form-t">
                <h3>{P.form(plan)}</h3>
                <p>{P.formLead}</p>
                <ul className="wg-perks">{t.early.perks.map((p) => <li key={p}>{p}</li>)}</ul>
              </div>
              <WaitlistForm key={plan} t={formText} source="ielts" fields={[{ name: "plan", value: plan }, ...fields]} />
            </>
          )}
        </div>
      </PricingSection>
    </div>
  );
}

export default function IeltsPage({ text, name = "DaraIELTS", fields = [] }) {
  const [t, lang, setLang] = useLang(text);
  const [bar, setBar] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  useReveal();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const top = t.top;
  const langSwitch = (cls) => (
    <div className={cls} role="group" aria-label={t.nav.lang}>
      {LANGS.map(([k, l]) => <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)} lang={k}>{l}</button>)}
    </div>
  );
  return (
    <div className="pr pr-ielts wg">
      <a className="wg-skip" href="#join">{t.nav.join}</a>
      {bar && (
        <div className="wg-announce">
          <p>{t.announce[0]} <a href="#join">{t.announce[1]}</a></p>
          <button type="button" onClick={() => setBar(false)} aria-label="×">×</button>
        </div>
      )}
      <header className={`wg-head ${scrolled ? "is-scrolled" : ""}`}>
        <div className="wg-head-in">
          <nav className="wg-nav" aria-label={name}>
            {t.nav.links.map(([href, l]) => <a key={href} href={href}>{l}</a>)}
          </nav>
          <a className="wg-brand" href="/" aria-label={name}>
            <img src={LOGO} alt="" width="30" height="30" /><b><Wordmark name={name} /></b>
          </a>
          <div className="wg-head-right">
            {langSwitch("wg-langs")}
            <a className="wg-btn wg-btn-dark" href="#join">{t.nav.join}</a>
          </div>
        </div>
      </header>

      <main>
        <section className="wg-hero">
          <div className="wg-container wg-center">
            <p className="wg-hero-eyebrow">{t.eyebrow}</p>
            <Score />
            <h1 key={lang}>{t.title}</h1>
            <p className="wg-hero-lead">{top.lead}</p>
            <p className="wg-hero-tag">{t.tagline}</p>
            <div className="wg-actions">
              <a className="wg-btn wg-btn-dark" href="#join">{top.cta}</a>
              <a className="wg-btn wg-btn-line" href="#tour">{top.cta2}</a>
            </div>
          </div>
          <HeroStage t={t} top={top} />
        </section>

        <section className="wg-countries" aria-label={t.countries.title}>
          <p className="wg-eyebrow">{t.countries.title}</p>
          <div className="wg-marquee">
            <ul>{t.countries.items.map((c) => <li key={c}>{c}</li>)}</ul>
            <ul aria-hidden="true">{t.countries.items.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
        </section>

        <section className="wg-sec wg-problem wg-reveal">
          <div className="wg-container wg-problem-grid">
            <div>
              <p className="wg-eyebrow">{t.problem.eyebrow}</p>
              <h2>{t.problem.title}</h2>
            </div>
            <div className="wg-problem-text">
              <p>{t.problem.text}</p>
              <blockquote>{t.problem.quote}</blockquote>
            </div>
          </div>
        </section>

        <Loop t={t} top={top} />

        <Stickers t={t} />

        <section className="wg-split">
          <div className="wg-split-dark">
            <div className="wg-split-in">
              <p className="wg-eyebrow">{t.ai.eyebrow}</p>
              <h2>{t.ai.title}</h2>
              <p>{t.ai.p1}</p>
              <p>{t.ai.p2}</p>
              <a className="wg-btn wg-btn-lime" href="#join">{t.ai.cta}</a>
            </div>
          </div>
          <div className="wg-split-blue" aria-hidden="true">
            <div className="wg-ai-scene">
              <Scene kind="ieltsFlags" params={FLAG_PARAMS} label="" className="wg-ai-3d" />
              {t.ai.labels.map((l, n) => <span key={l} className={`wg-ai-label wg-ai-l${n}`}>{l}</span>)}
              <div className="wg-ai-card"><SpeakingScreen m={t.tour.speaking} /></div>
            </div>
          </div>
        </section>

        <Offer t={t} />

        <section className="wg-calc" id="calc">
          <div className="wg-container wg-calc-grid">
            <div>
              <p className="wg-eyebrow">IELTS overall</p>
              <h2>{t.big.title}</h2>
              <p className="wg-lead">{t.big.text}</p>
            </div>
            <BandCalc t={t.widget} lang={lang} />
          </div>
        </section>

        <section className="wg-stats wg-reveal">
          <ul className="wg-container">
            {t.stats.map(([v, l]) => <li key={l}><b>{v}</b><span>{l}</span></li>)}
          </ul>
        </section>

        <Plans key={lang} t={t} fields={fields} />

        <Faq t={t} />
      </main>

      <footer className="wg-foot">
        <div className="wg-container wg-foot-grid">
          <div className="wg-foot-brand">
            <p className="wg-foot-word"><Wordmark name={name} /></p>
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
            <h3>{t.nav.lang}</h3>
            {langSwitch("wg-foot-langs")}
          </div>
          <div>
            <h3>DaraIELTS</h3>
            <ul>{t.nav.links.map(([href, l]) => <li key={href}><a href={href}>{l}</a></li>)}<li><a href="#join">{t.nav.join}</a></li></ul>
          </div>
        </div>
        <div className="wg-container wg-foot-legal">
          <p>© {new Date().getFullYear()} DaraLearn · {t.footer}</p>
          <p>{t.legal}</p>
        </div>
      </footer>
    </div>
  );
}
