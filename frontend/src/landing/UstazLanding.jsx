// Лендинг DaraUstaz (ustaz.daralearn.kz). Устроен по лучшим практикам конкурентов (Telly, UstazAI, SabaqAI, MagicSchool):
// герой с продуктом → «посмотреть без регистрации» (настоящие ҚМЖ/БЖБ с Word, тест, игра, живой каталог) → инструменты
// с ценой в токенах → 3 шага → «вместо нескольких сервисов» → тарифы (покупка — в WhatsApp менеджеру) → FAQ → призыв.
import { useEffect, useMemo, useState } from "react";
import { TEXT_USTAZ } from "./text_ustaz.js";
import S from "./samples.json";
import "@fontsource-variable/onest";
import "./landing.css";
import "./landing-bold.css";
import "./ustaz.css";

// Пока /plans не ответил — значения по умолчанию (как в config.py)
const DEFAULT = {
  price_month: 2990, free_views: 10, welcome_credits: 30, month_credits: 300, teachers: 10900, materials: 26000, whatsapp: "",
  subscription: [{ months: 1, price: 2990, discount: 0 }, { months: 3, price: 8522, discount: 5 }, { months: 6, price: 16146, discount: 10 }, { months: 12, price: 28704, discount: 20 }],
  packs: [{ code: "credits_100", credits: 100, price: 990 }, { code: "credits_300", credits: 300, price: 2490 }, { code: "credits_1000", credits: 1000, price: 6990 }],
  costs: { chat: 1, test: 5, lesson_plan: 5, presentation: 15, sor: 5, soch: 5, worksheet: 3, homework: 3, rubric: 3, class_hour: 3, open_lesson: 5, ktp: 5, adapt: 2 },
};
const REGISTER = "/app#register";
const money = (x) => `${Number(x).toLocaleString("ru-RU").replace(/,/g, " ")} ₸`;
const wa = (phone, text) => (phone ? `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : REGISTER);

function initialLang() {
  try {
    const saved = localStorage.getItem("dl_lang");
    if (saved === "kk" || saved === "ru") return saved;
  } catch { /* приватный режим */ }
  return "kk"; // по умолчанию казахский; русский — только если пользователь сам выбрал РУС
}

const P = {
  doc: <><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>,
  cal: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  bulb: <><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" /></>,
  board: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16.5 9.5" /></>,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" /></>,
  scan: <><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><circle cx="12" cy="12" r="3" /></>,
  star: <><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></>,
  sheet: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7h6M9 11h6M9 15h3" /></>,
  book: <><path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5V5.5Z" /><path d="M12 6v13.5" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  down: <><path d="M12 4v12M6 11l6 6 6-6M5 20h14" /></>,
  ok: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  wa: <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Zm-3 5c.3 0 .6 0 .8.5l.9 2c.1.3 0 .5-.1.7l-.6.7c.6 1.2 1.6 2.2 2.8 2.8l.7-.6c.2-.2.5-.2.7-.1l2 .9c.4.2.5.5.5.8 0 1.1-1 2-2.2 1.9C9.9 16.7 7.3 14 7 10.6 7 9 7.8 8 9 8Z" />,
  game: <><rect x="2.5" y="7" width="19" height="11" rx="5" /><path d="M7 11v3M5.5 12.5h3M15 12h.01M18 13.5h.01" /></>,
};
const TOOL_ICON = { lesson_plan: "doc", ktp: "cal", open_lesson: "bulb", presentation: "board", sor: "scan", soch: "trophy", test: "check",
  rubric: "star", worksheet: "sheet", homework: "book", class_hour: "user", adapt: "target" };

function Ico({ n, s = 22 }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>;
}

function Head({ kicker, title, lead }) {
  return (
    <div className="head center">
      <p className="kicker">{kicker}</p>
      <h2>{title}</h2>
      {lead && <p className="lead">{lead}</p>}
    </div>
  );
}

// ---------- образцы
function Kmzh({ t }) {
  const c = S.kmzh.content;
  const k = t.tryit.kmzh;
  const head = [c.section, "—", "—", S.kmzh.grade, c.title, c.learning_objectives.join("; "), c.lesson_objectives];
  return (
    <div className="ul-doc">
      <p className="ul-doc-t">Қысқа мерзімді (сабақ) жоспары</p>
      <table className="ul-kv"><tbody>
        {k.head.map((h, i) => (
          <tr key={h}><th>{h}</th><td>{Array.isArray(head[i]) ? <ul>{head[i].map((x) => <li key={x}>{x}</li>)}</ul> : head[i]}</td></tr>
        ))}
      </tbody></table>
      <div className="ul-scroll"><table className="ul-flow">
        <thead><tr>{k.cols.map((x) => <th key={x}>{x}</th>)}</tr></thead>
        <tbody>{c.flow.map((r) => (
          <tr key={r.stage}><td><b>{r.stage}</b><br /><span>{r.minutes} {k.min}</span></td><td>{r.teacher}</td><td>{r.students}</td><td>{r.assessment}</td><td>{r.resources}</td></tr>
        ))}</tbody>
      </table></div>
      <p className="ul-doc-f"><b>{k.hw}:</b> {c.homework}</p>
    </div>
  );
}

function Sor({ t }) {
  const c = S.sor.content;
  const k = t.tryit.sor;
  return (
    <div className="ul-doc">
      <p className="ul-doc-t">{c.title}</p>
      <p className="ul-doc-s">{k.time(c.time)}</p>
      {c.tasks.map((x) => <p key={x.n} className="ul-task"><b>{x.n}.</b> {x.task}</p>)}
      <div className="ul-scroll"><table className="ul-flow">
        <thead><tr>{k.cols.map((x) => <th key={x}>{x}</th>)}</tr></thead>
        <tbody>{c.tasks.map((x) => x.descriptors.map((d, i) => (
          <tr key={`${x.n}-${i}`}>
            {i === 0 && <><td rowSpan={x.descriptors.length}>{x.objective}</td><td rowSpan={x.descriptors.length}>{x.criterion}</td><td rowSpan={x.descriptors.length}>{x.thinking}</td></>}
            <td>{d.text}</td><td className="c">{d.points}</td>
          </tr>
        )))}
        <tr><td colSpan={4}><b>{k.total}</b></td><td className="c"><b>{c.total_points}</b></td></tr></tbody>
      </table></div>
    </div>
  );
}

function Quiz({ t }) {
  const k = t.tryit.test;
  const [i, setI] = useState(0);
  const [pick, setPick] = useState(null);
  const [score, setScore] = useState(0);
  const q = S.test[i];
  const choose = (j) => {
    if (pick !== null) return;
    setPick(j);
    if (j === q.right) setScore((s) => s + 1);
    setTimeout(() => { setPick(null); setI((x) => x + 1); }, 1100);
  };
  if (!q) {
    return (
      <div className="ul-quiz done">
        <p className="ul-big">{k.done(score, S.test.length)}</p>
        <button className="btn ghost" onClick={() => { setI(0); setScore(0); }}>{k.again}</button>
      </div>
    );
  }
  return (
    <div className="ul-quiz">
      <p className="ul-doc-s">{k.title} · {i + 1}/{S.test.length}</p>
      <p className="ul-big">{q.q}</p>
      <div className="ul-opts">
        {q.options.map((o, j) => (
          <button key={o} className={`ul-opt c${j} ${pick === null ? "" : j === q.right ? "right" : j === pick ? "wrong" : "dim"}`} onClick={() => choose(j)}>
            <span>{"ABCD"[j]}</span>{o}
          </button>
        ))}
      </div>
      <p className="ul-quiz-r" aria-live="polite">{pick === null ? " " : pick === q.right ? k.right : k.wrong}</p>
    </div>
  );
}

function Game({ t }) {
  const k = t.tryit.game;
  return (
    <div className="ul-game">
      <div>
        <h3>{k.title}</h3>
        <ul className="ul-ticks">{k.points.map((x) => <li key={x}><Ico n="ok" s={18} />{x}</li>)}</ul>
      </div>
      <div className="ul-game-scr" aria-hidden="true">
        <div className="ul-game-q"><b>{k.q}</b><span className="ul-timer">12</span></div>
        <div className="ul-game-o">{["5/16", "5/8", "6/8", "1/8"].map((o, j) => <span key={o} className={`c${j}`}>{"ABCD"[j]} · {o}</span>)}</div>
        <p>{k.players} · {k.code}: <b>254 558</b></p>
      </div>
    </div>
  );
}

function Lib({ t, total }) {
  const k = t.tryit.lib;
  const [q, setQ] = useState("");
  const [items, setItems] = useState(null);
  useEffect(() => {
    const id = setTimeout(() => {
      const qs = new URLSearchParams({ limit: "8", sort: "popular", ...(q.trim() ? { q: q.trim() } : {}) });
      fetch(`/api/library/cards?${qs}`).then((r) => r.json()).then((d) => setItems(d.items || [])).catch(() => setItems([]));
    }, q ? 350 : 0);
    return () => clearTimeout(id);
  }, [q]);
  return (
    <div className="ul-lib">
      <label className="ul-search"><Ico n="search" s={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={k.search} aria-label={k.search} /></label>
      {items && !items.length && <p className="muted">{k.empty}</p>}
      <div className="ul-cards">
        {(items || Array.from({ length: 8 }, () => null)).map((c, i) => c ? (
          <a key={c.id} href={REGISTER} className="ul-card" title={k.open}>
            <div className={`ul-card-img t${(c.type_id || 0) % 6}`}>{c.image ? <img src={c.image} alt="" loading="lazy" /> : <Ico n="book" s={28} />}</div>
            {c.type && <span className="ul-chip">{c.type}</span>}
            <b>{c.name}</b>
            <span className="muted small">{c.grade ? k.grade(c.grade) : ""}</span>
          </a>
        ) : <div key={i} className="ul-card sk" />)}
      </div>
      <a href={REGISTER} className="btn">{k.all(total)} →</a>
    </div>
  );
}

// ---------- страница
export default function UstazLanding() {
  const [lang, setLang] = useState(initialLang);
  const [p, setP] = useState(DEFAULT);
  const [tab, setTab] = useState("kmzh");
  const [months, setMonths] = useState(1);
  const [scrolled, setScrolled] = useState(false);
  const t = TEXT_USTAZ[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem("dl_lang", lang); } catch { /* ignore */ }
  }, [lang]);
  useEffect(() => {
    // вошедшего учителя сразу ведём в кабинет — лендинг только для гостей
    fetch("/api/auth/me", { credentials: "include" }).then((r) => { if (r.ok) window.location.replace("/app/"); }).catch(() => {});
    fetch("/api/library/billing/plans").then((r) => (r.ok ? r.json() : null)).then((d) => d && setP({ ...DEFAULT, ...d })).catch(() => {});
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const sub = p.subscription.find((x) => x.months === months) || p.subscription[0];
  const perDay = Math.round(sub.price / (months * 30));
  const facts = useMemo(() => t.hero.facts(p), [t, p]);
  const tabs = Object.entries(t.tryit.tabs);
  const file = { kmzh: "/landing/samples/kmzh-130.docx", sor: "/landing/samples/bzhb.docx" }[tab];

  return (
    <>
      <header className={scrolled ? "top scrolled" : "top"}>
        <div className="wrap top-in">
          <a href="/" className="brand"><img src="/du-logo.png" alt="" width="34" height="34" />DaraUstaz</a>
          <nav className="top-nav" aria-label={t.nav.aria}>
            <a href="#try">{t.nav.try}</a><a href="#tools">{t.nav.tools}</a><a href="#plans">{t.nav.plans}</a><a href="#faq">{t.nav.faq}</a>
          </nav>
          <div className="top-act">
            <div className="lang" role="group" aria-label="Тіл / Язык">
              {["kk", "ru"].map((l) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "kk" ? "ҚАЗ" : "РУС"}</button>)}
            </div>
            <a href="/app" className="btn ghost sm">{t.nav.login}</a>
            <a href={REGISTER} className="btn sm ul-hide-m">{t.nav.start}</a>
          </div>
        </div>
      </header>

      <main className="ul">
        <section className="ul-hero">
          <div className="wrap ul-hero-in">
            <div className="ul-hero-text">
              <p className="ul-kicker">{t.hero.kicker}</p>
              <h1>{t.hero.title[0]} <span>{t.hero.title[1]}</span></h1>
              <p className="ul-lead">{t.hero.lead}</p>
              <div className="ul-cta">
                <a href={REGISTER} className="btn lg yellow">{t.hero.start(p.welcome_credits)} →</a>
                <a href="#try" className="btn lg ul-ghost">{t.hero.look}</a>
              </div>
              <p className="ul-note">{t.hero.note}</p>
            </div>
            <div className="ul-hero-art" aria-hidden="true">
              <div className="ul-paper">
                <p className="ul-doc-t">Қысқа мерзімді (сабақ) жоспары</p>
                <div className="ul-lines"><i /><i /><i style={{ width: "60%" }} /></div>
                <div className="ul-mini">{["Кезең", "Педагог", "Оқушы", "Бағалау", "Ресурс"].map((x) => <span key={x}>{x}</span>)}
                  {Array.from({ length: 15 }, (_, i) => <i key={i} />)}</div>
                <span className="ul-word">W · Word</span>
              </div>
              <div className="ul-phone"><b>3/8 + 2/8</b>{["A", "B", "C", "D"].map((x, j) => <span key={x} className={`c${j}`}>{x}</span>)}</div>
              <div className="ul-badge"><Ico n="ok" s={16} /> Word</div>
            </div>
          </div>
          <div className="wrap">
            <ul className="ul-facts">{facts.map(([b, s]) => <li key={s}><b>{b}</b><span>{s}</span></li>)}</ul>
          </div>
        </section>

        <section id="try" className="ul-sec">
          <div className="wrap">
            <Head kicker={t.tryit.kicker} title={t.tryit.title} lead={t.tryit.lead} />
            <div className="ul-tabs" role="tablist">
              {tabs.map(([k, name]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{name}</button>)}
            </div>
            <div className="ul-try card">
              {(tab === "kmzh" || tab === "sor") && (
                <div className="ul-try-bar">
                  <span className="muted small">{t.tryit.made}</span>
                  <a className="btn sm" href={file} download><Ico n="down" s={16} /> {t.tryit.download}</a>
                </div>
              )}
              {tab === "kmzh" && <Kmzh t={t} />}
              {tab === "sor" && <Sor t={t} />}
              {tab === "test" && <Quiz t={t} key={lang} />}
              {tab === "game" && <Game t={t} />}
              {tab === "lib" && <Lib t={t} total={p.materials} />}
            </div>
          </div>
        </section>

        <section id="tools" className="ul-sec band">
          <div className="wrap">
            <Head kicker={t.tools.kicker} title={t.tools.title} lead={t.tools.lead} />
            <div className="ul-groups">
              {t.tools.groups.map(([g, items]) => (
                <div key={g} className="ul-group">
                  <h3>{g}</h3>
                  {items.map(([k, name, d]) => (
                    <div key={k} className="ul-tool">
                      <span className="ul-ico"><Ico n={TOOL_ICON[k]} /></span>
                      <div><b>{name}</b><span>{d}</span></div>
                      <em>{t.tools.cr(p.costs[k] ?? "—")}</em>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="ul-sec">
          <div className="wrap">
            <Head kicker={t.how.kicker} title={t.how.title} />
            <ol className="ul-steps">
              {t.how.steps.map(([h, d], i) => <li key={h} className="card"><span className="ul-n">0{i + 1}</span><h3>{h}</h3><p>{d}</p></li>)}
            </ol>
          </div>
        </section>

        <section className="ul-sec ul-why">
          <div className="wrap ul-why-in">
            <div>
              <p className="kicker">{t.why.kicker}</p>
              <h2>{t.why.title}</h2>
              <p className="lead">{t.why.lead}</p>
            </div>
            <div className="ul-why-list">
              {t.why.rows.map(([a, b]) => (
                <div key={a}><span className="ul-okc"><Ico n="ok" s={16} /></span><b>{a}</b><em>{t.why.instead} {b}</em></div>
              ))}
              <p className="ul-why-p">{t.why.price(p)}</p>
            </div>
          </div>
        </section>

        <section id="plans" className="ul-sec band">
          <div className="wrap">
            <Head kicker={t.plans.kicker} title={t.plans.title} lead={t.plans.lead} />
            <div className="ul-period" role="group">
              {p.subscription.map((x) => (
                <button key={x.months} aria-pressed={months === x.months} className={months === x.months ? "on" : ""} onClick={() => setMonths(x.months)}>
                  {t.plans.months(x.months)}{x.discount > 0 && <em>{t.plans.save(x.discount)}</em>}
                </button>
              ))}
            </div>
            <div className="ul-plans">
              <div className="ul-plan card">
                <h3>{t.plans.free.name}</h3>
                <p className="ul-price">{t.plans.free.price}<span>{t.plans.free.per}</span></p>
                <a href={REGISTER} className="btn ghost">{t.plans.free.cta}</a>
                <ul className="ul-ticks">{t.plans.free.items(p).map((x) => <li key={x}><Ico n="ok" s={18} />{x}</li>)}</ul>
              </div>
              <div className="ul-plan card pro">
                <span className="ul-pop">{t.plans.pro.badge}</span>
                <h3>{t.plans.pro.name}</h3>
                <p className="ul-price">{money(sub.price)}<span>{t.plans.pro.per(months)}</span></p>
                <p className="ul-day">{t.plans.pro.day(perDay)}</p>
                <a href={wa(p.whatsapp, t.plans.pro.msg(months))} target="_blank" rel="noopener" className="btn yellow"><Ico n="wa" s={18} /> {t.plans.pro.cta}</a>
                <ul className="ul-ticks">{t.plans.pro.items(p).map((x) => <li key={x}><Ico n="ok" s={18} />{x}</li>)}</ul>
              </div>
              <div className="ul-plan card">
                <h3>{t.plans.school.name}</h3>
                <p className="ul-price sm">{t.plans.school.price}</p>
                <a href={wa(p.whatsapp, t.plans.school.msg)} target="_blank" rel="noopener" className="btn ghost"><Ico n="wa" s={18} /> {t.plans.school.cta}</a>
                <ul className="ul-ticks">{t.plans.school.items.map((x) => <li key={x}><Ico n="ok" s={18} />{x}</li>)}</ul>
              </div>
            </div>
            <div className="ul-extra">
              <div className="card">
                <h3>{t.plans.packs.title}</h3>
                {p.packs.map((x) => (
                  <div key={x.code} className="ul-pack">
                    <b>{t.tools.cr(x.credits)}</b><span>{money(x.price)}</span>
                    <a href={wa(p.whatsapp, t.plans.packs.msg(x.credits))} target="_blank" rel="noopener" className="btn ghost sm">{t.plans.packs.buy}</a>
                  </div>
                ))}
              </div>
              <div className="card">
                <h3>{t.plans.costs.title}</h3>
                {t.plans.costs.items.map(([k, name]) => <div key={k} className="ul-pack"><span>{name}</span><b>{t.tools.cr(p.costs[k])}</b></div>)}
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="ul-sec">
          <div className="wrap faq">
            <div>
              <p className="kicker">{t.faq.kicker}</p>
              <h2>{t.faq.title}</h2>
              {p.whatsapp && <a href={wa(p.whatsapp, "")} target="_blank" rel="noopener" className="btn ghost sm faq-cta"><Ico n="wa" s={16} /> {t.footer.wa}</a>}
            </div>
            <div>{t.faq.items.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
          </div>
        </section>

        <section className="cta-band">
          <div className="wrap cta-band-in">
            <div><h2>{t.final.title}</h2><p>{t.final.text}</p></div>
            <a href={REGISTER} className="btn yellow lg">{t.hero.start(p.welcome_credits)} →</a>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <div className="foot-brand">
            <a href="/" className="brand"><img src="/du-logo.png" alt="" width="28" height="28" />DaraUstaz</a>
            <p className="muted small">{t.footer.rights}</p>
          </div>
          <nav className="foot-nav" aria-label={t.footer.contact}>
            <a href="#try">{t.nav.try}</a><a href="/katalog">{t.nav.catalog}</a><a href="#plans">{t.nav.plans}</a><a href="#faq">{t.nav.faq}</a><a href="/app">{t.nav.login}</a>
            {p.whatsapp && <a href={wa(p.whatsapp, "")} target="_blank" rel="noopener">{t.footer.wa}</a>}
            <a href="/app/#/legal/terms">{t.footer.terms}</a><a href="/app/#/legal/offer">{t.footer.offer}</a><a href="/app/#/legal/privacy">{t.footer.privacy}</a>
          </nav>
          <span className="muted small foot-copy">© {new Date().getFullYear()} DaraUstaz</span>
        </div>
      </footer>
    </>
  );
}
