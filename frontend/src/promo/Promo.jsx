// Общий каркас лендингов-«скоро запуск» (ielts / sat / labs.daralearn.kz):
// шапка с языками, первый экран со своим интерактивным блоком, «что будет», шаги, лист ожидания, вопросы, подвал.
import { useEffect, useState } from "react";

const LANGS = [["ru", "Рус"], ["kk", "Қаз"], ["en", "Eng"]];

const FAMILY = [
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

function WaitlistForm({ t, source, fields }) {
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
              <select name={fl.name} defaultValue="">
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

export default function Promo({ text, product, name, logo, Hero, Try, heroBg = false, fields = [] }) {
  const [t, lang, setLang] = useLang(text);
  useReveal();
  return (
    <div className={`pr pr-${product}`}>
      <a className="pr-skip" href="#join">{t.nav.join}</a>
      <header className="pr-head">
        <a className="pr-brand" href="/" aria-label={name}>
          <img src={logo} alt="" width="36" height="36" />
          <span><b>{name}</b><small>{t.family}</small></span>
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
            <h1>{t.hero.title}</h1>
            <p className="pr-lead">{t.hero.lead}</p>
            <a className="pr-btn pr-btn-solid" href="#join">{t.hero.cta}</a>
          </div>
          <div className={heroBg ? "pr-hero-bg" : "pr-hero-widget"}><Hero t={t.widget} lang={lang} /></div>
        </section>

        {Try && (
          <section className="pr-sec pr-try pr-reveal">
            <Try t={t.widget} lang={lang} />
          </section>
        )}

        <section className="pr-sec pr-features pr-reveal">
          <h2>{t.features.title}</h2>
          <ul>
            {t.features.items.map(([title, d]) => (
              <li key={title}><h3>{title}</h3><p>{d}</p></li>
            ))}
          </ul>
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
            <li key={k}>{k === product ? <span aria-current="page">{n}</span> : <a href={href}>{n}</a>}</li>
          ))}
        </ul>
        <p className="pr-copy">© {new Date().getFullYear()} DaraLearn</p>
      </footer>
    </div>
  );
}
