// Общий каркас лендингов-«скоро запуск» (ielts / sat / labs.daralearn.kz):
// шапка с языками, первый экран со своим интерактивным блоком, «что будет», шаги, лист ожидания, вопросы, подвал.
import { useEffect, useRef, useState } from "react";
import { DeviceMock, Magnetic, Marquee, ScrollWords, Tilt, Typed } from "./fx.jsx";
import { ARTS, MOCKS } from "./art.jsx";

export const LANGS = [["ru", "Рус"], ["kk", "Қаз"], ["en", "Eng"]];

// «DaraIELTS» показывается как «Dara·IELTS»: точка рисуется, а читалка экрана слышит имя целиком.
export function Wordmark({ name }) {
  const rest = name.startsWith("Dara") ? name.slice(4) : "";
  if (!rest) return name;
  return <span className="pr-wm" aria-label={name}><span aria-hidden="true">Dara<i className="pr-wm-dot" />{rest}</span></span>;
}

export const FAMILY = [
  ["DaraLearn", "https://daralearn.kz/", "main"],
  ["DaraUstaz", "https://ustaz.daralearn.kz/", "ustaz"],
  ["DaraIELTS", "https://ielts.daralearn.kz/", "ielts"],
  ["DaraSAT", "https://sat.daralearn.kz/", "sat"],
  ["DaraLabs", "https://labs.daralearn.kz/", "labs"],
];

function initialLang() {
  const q = new URLSearchParams(window.location.search).get("lang");
  if (LANGS.some(([k]) => k === q)) return q;
  try {
    const saved = localStorage.getItem("dl-lang");
    if (LANGS.some(([k]) => k === saved)) return saved;
  } catch { /* приватный режим */ }
  const nav = (navigator.language || "").toLowerCase();
  if (nav.startsWith("kk")) return "kk";
  if (nav.startsWith("en")) return "en";
  return "ru";
}

export function useLang(text) {
  const [lang, setLang] = useState(initialLang);
  const t = text[lang];
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t.meta.title;
    try { localStorage.setItem("dl-lang", lang); } catch { /* ничего */ }
  }, [lang, t]);
  return [t, lang, setLang];
}

export function WaitlistForm({ t, source, fields }) {
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setState("sending");
    setError("");
    const fd = new FormData(e.target);
    // Свои поля продукта (цель, дата экзамена, предметы) складываем в message — у заявки нет отдельных колонок.
    const extra = fields.map((f) => {
      const v = f.multi ? fd.getAll(f.name).join(", ") : String(fd.get(f.name) || "").trim();
      return v ? `${t.form.fields[f.name].label}: ${v}` : "";
    }).filter(Boolean);
    const body = {
      name: fd.get("name"), email: fd.get("email"), phone: fd.get("phone") || "",
      role: fd.get("role") || "", school: fd.get("school") || "",
      message: extra.join("\n"), website: fd.get("website") || "", source,
    };
    try {
      const res = await fetch("/api/leads", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (res.status === 429) throw new Error(t.form.err429);
      if (!res.ok) throw new Error(t.form.err);
      setState("done");
    } catch (err) {
      setError(err.message || t.form.err);
      setState("error");
    }
  }

  if (state === "done") {
    return (
      <div className="pr-done" role="status">
        <p className="pr-done-t">{t.form.done}</p>
        <p>{t.form.doneText}</p>
      </div>
    );
  }

  const f = t.form;
  return (
    <form className="pr-form" onSubmit={submit}>
      <div className="pr-row">
        <label>{f.name}<input name="name" required maxLength={200} autoComplete="name" /></label>
        <label>{f.email}<input name="email" type="email" required autoComplete="email" /></label>
      </div>
      <div className="pr-row">
        <label>{f.phone}<input name="phone" type="tel" maxLength={50} autoComplete="tel" placeholder="+7" /></label>
        <label>{f.role}
          <select name="role" defaultValue="" required>
            <option value="" disabled>—</option>
            {f.roles.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      {f.school && <label>{f.school}<input name="school" maxLength={300} autoComplete="organization" required /></label>}
      {fields.map((fl) => {
        const c = f.fields[fl.name];
        if (fl.multi) {
          return (
            <fieldset key={fl.name} className="pr-checks">
              <legend>{c.label}</legend>
              {c.options.map((o) => <label key={o}><input type="checkbox" name={fl.name} value={o} />{o}</label>)}
            </fieldset>
          );
        }
        if (c.options) {
          return (
            <label key={fl.name}>{c.label}
              <select name={fl.name} defaultValue={fl.value || ""}>
                <option value="">—</option>
                {c.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
          );
        }
        return <label key={fl.name}>{c.label}<input name={fl.name} maxLength={120} placeholder={c.placeholder || ""} /></label>;
      })}
      <input name="website" tabIndex={-1} autoComplete="off" className="pr-hp" aria-hidden="true" />
      <button type="submit" className="pr-btn pr-btn-solid" disabled={state === "sending"}>
        {state === "sending" ? f.sending : f.send}
      </button>
      <p className="pr-note">{f.consent}</p>
      {state === "error" && <p className="pr-error" role="alert">{error}</p>}
    </form>
  );
}

// «Живая» прокрутка: секции проявляются, когда доходят до экрана (без движения при prefers-reduced-motion — см. CSS).
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll(".pr-reveal");
    const io = new IntersectionObserver((list) => list.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -10% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

// Заголовок первого экрана: слова поднимаются по очереди
function Words({ text, offset = 0 }) {
  // пробел вне span: у inline-block хвостовой пробел внутри схлопывается
  return text.split(" ").map((w, i) => <span key={i}><span className="pr-w" style={{ "--i": i + offset }}>{w}</span>{" "}</span>);
}

// Счётчик от нуля до значения при первом показе; «9.0» сохраняет знаки после точки.
function CountUp({ value }) {
  const [shown, setShown] = useState(value);
  const ref = useRef(null);
  useEffect(() => {
    const target = parseFloat(value);
    if (Number.isNaN(target) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const digits = (value.split(".")[1] || "").length;
    let raf = 0;
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const k = Math.min(1, (now - start) / 1100);
        setShown((target * (1 - Math.pow(1 - k, 3))).toFixed(digits));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    setShown((0).toFixed(digits));
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value]);
  return <b ref={ref} aria-label={value}><span aria-hidden="true">{shown}</span></b>;
}

export default function Promo({ text, product, name, logo, Hero, Try, Extra, heroBg = false, fields = [] }) {
  const [t, lang, setLang] = useLang(text);
  const page = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  useReveal();
  useEffect(() => {
    // --sp: доля прочитанной страницы, для полосы прогресса сверху
    const on = () => {
      setScrolled(window.scrollY > 24);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      page.current?.style.setProperty("--sp", max > 0 ? (window.scrollY / max).toFixed(4) : "0");
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const Mock = MOCKS[product];
  const arts = ARTS[product];
  return (
    <div className={`pr pr-${product}`} ref={page}>
      <div className="pr-progress" aria-hidden="true" />
      <a className="pr-skip" href="#join">{t.nav.join}</a>
      <header className={`pr-head ${scrolled ? "is-scrolled" : ""}`}>
        <a className="pr-brand" href="/" aria-label={name}>
          <img src={logo} alt="" width="36" height="36" />
          <span><b><Wordmark name={name} /></b><small>{t.family}</small></span>
        </a>
        <nav className="pr-langs" aria-label={t.nav.lang}>
          {LANGS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)} lang={k}>{l}</button>
          ))}
        </nav>
        <a className="pr-btn pr-btn-ghost pr-head-cta" href="#join">{t.nav.join}</a>
      </header>

      <main>
        <section className={`pr-hero ${heroBg ? "pr-hero-center" : ""}`}>
          <div className="pr-hero-text">
            <p className="pr-status"><span aria-hidden="true" />{t.hero.status}</p>
            <h1 key={lang}><Words text={t.hero.title} />{t.hero.titleAccent && (
              <span className="pr-h1-accent"><Words text={t.hero.titleAccent} offset={t.hero.title.split(" ").length} />
                <svg className="pr-underline" viewBox="0 0 300 16" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M4 11 C 70 3, 150 3, 296 9" /></svg>
              </span>
            )}</h1>
            <Typed key={`ty-${lang}`} prefix={t.hero.typedPrefix} words={t.hero.typed} />
            <p className="pr-lead">{t.hero.lead}</p>
            <Magnetic><a className="pr-btn pr-btn-solid" href="#join">{t.hero.cta}</a></Magnetic>
            {t.hero.stats && (
              <ul className="pr-stats">
                {t.hero.stats.map(([v, l]) => <li key={l}><CountUp value={v} /><span className="pr-stat-label">{l}</span></li>)}
              </ul>
            )}
          </div>
          <div className={heroBg ? "pr-hero-bg" : "pr-hero-widget"}><Hero t={t.widget} lang={lang} /></div>
        </section>

        <Marquee items={t.marquee} />

        <section className="pr-sec pr-mock-sec">
          <DeviceMock title={t.mock.title} lead={t.mock.lead} caption={t.mock.caption}>
            <Mock m={t.mock} />
          </DeviceMock>
        </section>

        {Try && (
          <section className="pr-sec pr-try pr-reveal">
            <Try t={t.widget} lang={lang} />
          </section>
        )}

        {Extra && (
          <section className="pr-sec pr-extra pr-reveal">
            <Extra t={t} lang={lang} />
          </section>
        )}

        <section className="pr-sec pr-statement">
          <ScrollWords key={lang} text={t.statement} />
        </section>

        <section className="pr-sec pr-bento pr-reveal">
          <h2>{t.features.title}</h2>
          <div className="pr-bento-grid">
            {t.features.items.map(([title, d], i) => {
              const Art = arts[i];
              return (
                <Tilt key={title} className={`pr-cell pr-cell-${i}`}>
                  <div className="pr-cell-art"><Art /></div>
                  <h3>{title}</h3>
                  <p>{d}</p>
                </Tilt>
              );
            })}
          </div>
        </section>

        <section className="pr-sec pr-steps pr-reveal">
          <h2>{t.steps.title}</h2>
          <ol>
            {t.steps.items.map(([title, d]) => (
              <li key={title}><h3>{title}</h3><p>{d}</p></li>
            ))}
          </ol>
        </section>

        <section className="pr-sec pr-join pr-reveal" id="join">
          <div className="pr-join-text">
            <h2>{t.form.title}</h2>
            <p>{t.form.lead}</p>
          </div>
          <WaitlistForm key={lang} t={t} source={product} fields={fields} />
        </section>

        <section className="pr-sec pr-faq pr-reveal">
          <h2>{t.faq.title}</h2>
          {t.faq.items.map(([q, a]) => (
            <details key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
        </section>
      </main>

      <footer className="pr-foot">
        <p>{t.footer}</p>
        <ul>
          {FAMILY.map(([n, href, k]) => (
            <li key={k}>{k === product ? <span aria-current="page"><Wordmark name={n} /></span> : <a href={href}><Wordmark name={n} /></a>}</li>
          ))}
        </ul>
        <p className="pr-copy">© {new Date().getFullYear()} DaraLearn</p>
      </footer>
    </div>
  );
}
