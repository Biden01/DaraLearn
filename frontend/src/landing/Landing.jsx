import { useEffect, useState } from "react";
import { TEXT } from "./text.js";
import { TEXT_USTAZ } from "./text_ustaz.js";
import { ON_DARAUSTAZ } from "../app/brand.js";
import { fox } from "../app/ui.jsx";
import HeroDemo from "./HeroDemo.jsx";
import HeroCarousel from "./HeroCarousel.jsx";
import PilotForm from "./PilotForm.jsx";
import UstazLanding from "./UstazLanding.jsx";
import RevealText from "../components/ui/reveal-text.jsx";
import { MacbookPro } from "../components/ui/macbook-pro.jsx";
import { FlipbookScrollGallery } from "../components/ui/flipbook-scroll-gallery.jsx";
import { ArrowLoop, ArrowCurl, ArrowFlick, SpinBadge } from "./Doodles.jsx";
import "@fontsource-variable/onest";
import "./landing.css";
import "./landing-bold.css";

function initialLang() {
  try {
    const saved = localStorage.getItem("dl_lang");
    if (saved === "kk" || saved === "ru") return saved;
  } catch { /* приватный режим */ }
  return "kk"; // по умолчанию казахский; русский — только если пользователь сам выбрал РУС
}

// Контурные иконки 24×24 для карточек.
const ICONS = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  help: <><path d="M12 21a9 9 0 1 0-9-9c0 1.6.4 3 1.1 4.3L3 21l4.7-1.1A9 9 0 0 0 12 21Z" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.5v.4M12 16.5v.01" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16.5 9.5" /></>,
  student: <><path d="M2 9.5 12 5l10 4.5L12 14 2 9.5Z" /><path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5M22 9.5V15" /></>,
  teacher: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M7 20h10M12 16v4M7 12l3-3 2.5 2.5L17 7" /></>,
  bell: <><path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Z" /><path d="M10 21h4" /></>,
  pulse: <><path d="M3 12h4l2.5-6 5 12 2.5-6h4" /></>,
  map: <><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="12" cy="18" r="2.5" /><path d="m7.6 7.9 3 7.6M16.4 7.9l-3 7.6" /></>,
  chat: <><path d="M4 5h16v11H9l-5 4V5Z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  book: <><path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5V5.5Z" /><path d="M12 6v13.5" /></>,
  chart: <><path d="M4 20V4M4 20h16" /><path d="M8 16v-4M12 16V8M16 16v-6" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
};
const LOOP_ICONS = ["search", "help", "check"];
const ROLE_ICONS = ON_DARAUSTAZ ? ["book", "calendar", "chart"] : ["student", "teacher", "bell"];
// ustaz.daralearn.kz — лендинг DaraUstaz для учителей: тот же макет, свои тексты, без ученических секций
const U = ON_DARAUSTAZ;
const BRAND = U ? "DaraUstaz" : "DaraLearn";
const LOGO = U ? "/du-logo.png" : "/logo.png";
// Карточки карусели в герое: [номер фото, пункт из t.inside.items, роль из t.roles.items].
const HERO_SLIDES = [[1, 0, 0], [2, 2, 0], [3, 1, 1], [4, 3, 0], [5, 4, 2]];
const CHIPS = [["pulse", 0], ["map", 1], ["chat", 2], ["chart", 4]];

// Фото для страниц книги «Что внутри» (Unsplash): [лицевая сторона, оборот].
const UNSPLASH = (id) => `https://images.unsplash.com/photo-${id}?w=900&q=70&auto=format&fit=crop`;
const BOOK_PHOTOS = [
  ["1434030216411-0b793f4b4173", "1484480974693-6ca0a78fb36b"],
  ["1551288049-bebda4e38f71", "1580582932707-520aed937b7b"],
  ["1677442136019-21780ecad995", "1522202176988-66273c2fd55f"],
  ["1635070041078-e363dbe005cb", "1456513080510-7bf3a84b82f8"],
  ["1501504905252-473c47e087f8", "1546410531-bb4caa6b424d"],
  ["1506784983877-45594efa4cbe", null],
];

function Icon({ name }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
  );
}

function Head({ kicker, title, lead, center }) {
  return (
    <div className={center ? "head center" : "head"}>
      <p className="kicker">{kicker}</p>
      <h2>{title}</h2>
      {lead && <p className="lead">{fox(lead)}</p>}
    </div>
  );
}

// Плавное появление блоков при прокрутке.
// Перезапускается при смене языка: карточки с key={заголовок} пересоздаются и без этого остались бы невидимыми.
function useReveal(lang) {
  useEffect(() => {
    const els = document.querySelectorAll(".reveal:not(.in)");
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      els.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [lang]);
}

function DaraLearnLanding() {
  const [lang, setLang] = useState(initialLang);
  const [scrolled, setScrolled] = useState(false);
  const t = (U ? TEXT_USTAZ : TEXT)[lang];
  const [titleA, ...titleB] = t.hero.title.split(". ");
  useReveal(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem("dl_lang", lang); } catch { /* ignore */ }
  }, [lang]);

  // DaraUstaz: вошедшего учителя сразу ведём в кабинет — лендинг только для гостей
  useEffect(() => {
    if (!U) return;
    fetch("/api/auth/me", { credentials: "include" }).then((r) => { if (r.ok) window.location.replace("/app/"); }).catch(() => {});
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header className={scrolled ? "top scrolled" : "top"}>
        <div className="wrap top-in">
          <a href="/" className="brand"><img src={LOGO} alt="" width="34" height="34" />{BRAND}</a>
          <nav className="top-nav" aria-label={t.nav.aria}>
            {U && <a href="/app/#/library">{t.nav.catalog}</a>}
            <a href="#how">{t.nav.how}</a>
            <a href={U ? "#plans" : "#pilot"}>{t.nav.schools}</a>
            <a href="#faq">{t.nav.faq}</a>
          </nav>
          <div className="top-act">
            <div className="lang" role="group" aria-label="Тіл / Язык">
              {["kk", "ru"].map((l) => (
                <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "kk" ? "ҚАЗ" : "РУС"}</button>
              ))}
            </div>
            <a href="/app" className="btn ghost sm">{t.nav.login}</a>
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-bg" aria-hidden="true" />
          <div className="wrap hero-in">
            <HeroCarousel label={t.inside.title} slides={HERO_SLIDES.map(([img, item, role]) => ({
              image: `/landing/slide-${img}.jpg`,
              title: t.inside.items[item][0],
              description: t.inside.items[item][1],
              badge: t.roles.items[role][0],
            }))} key={lang} />
            <div className="hero-title">
              <ArrowLoop className="doodle doodle-l" />
              <ArrowCurl className="doodle doodle-r" />
              <RevealText
                as="h1"
                key={`title-${lang}`}
                delay={0.15}
                duration={0.85}
                lines={[
                  { text: `${titleA}.` },
                  ...(titleB.length > 0 ? [{ text: titleB.join(". "), className: "accent" }] : []),
                ]}
              />
            </div>
            <p className="lead">{t.hero.lead}</p>
            <div className="cta">
              <div className="cta-pill">
                <a href="/app#register" className="btn lg">{t.hero.start}<span aria-hidden="true">→</span></a>
                <p>{t.hero.note}</p>
              </div>
              <a href={U ? "/app" : "#pilot"} className="btn ghost lg">{t.hero.pilot}</a>
            </div>
            <ul className="facts">
              {t.hero.facts.map(([b, s]) => <li key={b}><b>{b}</b><span>{s}</span></li>)}
            </ul>
          </div>
          <SpinBadge href="/app#register" text={t.hero.start} className="hero-badge" />
        </section>

        <div className="sheet">
        {!U && <section className="platform">
          <div className="wrap">
            <div className="stage reveal">
              <Head kicker="DaraLearn" title={t.platform.title} lead={t.platform.lead} center />
              <div className="laptop">
                <MacbookPro>
                  <div className="window">
                    <div className="window-bar" aria-hidden="true"><i /><i /><i /><span>daralearn.kz/app</span></div>
                    <HeroDemo t={t.demo} key={lang} />
                  </div>
                </MacbookPro>
                {CHIPS.map(([icon, i], n) => (
                  <div key={icon} className={`chip chip-${n}`} aria-hidden="true">
                    <span className="ico-sm"><Icon name={icon} /></span>{fox(t.inside.items[i][0])}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>}

        <section id="how" className="band">
          <div className="wrap">
            <Head kicker={t.loop.kicker} title={t.loop.title} lead={t.loop.lead} center />
            <ol className="loop">
              {t.loop.steps.map(([h, d], i) => (
                <li key={h} className="card reveal" style={{ "--d": `${i * 80}ms` }}>
                  <div className="card-top"><span className="ico-box"><Icon name={LOOP_ICONS[i]} /></span><span className="loop-n">0{i + 1}</span></div>
                  <h3>{fox(h)}</h3>
                  <p>{fox(d)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="book-sec">
          <div className="wrap">
            <Head kicker={t.inside.kicker} title={t.inside.title} center />
          </div>
          <FlipbookScrollGallery
            className="book"
            cover={`${t.inside.kicker} · ${BRAND}`}
            labels={t.inside.book}
            scrollDriven={false}
            autoplay
            interval={2200}
            items={t.inside.items.map(([h, d], i) => ({
              id: `feature-${i}`,
              title: h,
              caption: d,
              date: BRAND,
              image: UNSPLASH(BOOK_PHOTOS[i][0]),
              backImage: BOOK_PHOTOS[i][1] ? UNSPLASH(BOOK_PHOTOS[i][1]) : undefined,
            }))}
          />
        </section>

        <section className="cta-band">
          <ArrowFlick className="doodle doodle-band" />
          <div className="wrap cta-band-in">
            <div>
              <h2>{t.band.title}</h2>
              <p>{t.band.text}</p>
            </div>
            <a href={U ? "/app#register" : "#pilot"} className="btn yellow lg">{U ? t.hero.start : t.hero.pilot}<span aria-hidden="true">→</span></a>
          </div>
        </section>

        {!U && <section>
          <div className="wrap honest">
            <div className="reveal">
              <Head kicker={t.honest.kicker} title={t.honest.title} />
              <p className="lead">{t.honest.text}</p>
            </div>
            <div className="meter card reveal" aria-hidden="true">
              <p className="meter-cap">{t.honest.example}</p>
              <div className="meter-row"><span>{t.honest.practice}</span><b className="dim">92%</b><i style={{ "--w": "92%" }} className="soft" /></div>
              <div className="meter-row"><span>{t.honest.check}</span><b>58%</b><i style={{ "--w": "58%" }} /></div>            </div>
          </div>
        </section>}

        <section className="band" id={U ? "plans" : undefined}>
          <div className="wrap">
            <Head kicker={t.roles.kicker} title={t.roles.title} center />
            <div className="roles">
              {t.roles.items.map(([h, d], i) => (
                <div key={h} className="card reveal" style={{ "--d": `${i * 80}ms` }}>
                  <span className="ico-box"><Icon name={ROLE_ICONS[i]} /></span>
                  <h3>{fox(h)}</h3><p>{fox(d)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {!U && <section id="pilot" className="pilot">
          <div className="pilot-bg" aria-hidden="true" />
          <div className="wrap pilot-in">
            <div>
              <Head kicker={t.pilot.kicker} title={t.pilot.title} />
              <p className="lead">{t.pilot.lead}</p>
              <ul className="ticks">{t.pilot.points.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
            <PilotForm t={t.pilot} key={lang} />
          </div>
        </section>}

        <section id="faq">
          <div className="wrap faq">
            <div>
              <Head kicker={t.faq.kicker} title={t.faq.title} />
              <p className="muted">{t.faq.more}</p>
              <a href={U ? "/app" : "#pilot"} className="btn ghost sm faq-cta">{t.hero.pilot}</a>
            </div>
            <div>
              {t.faq.items.map(([q, a]) => (
                <details key={q}><summary>{fox(q)}</summary><p>{fox(a)}</p></details>
              ))}
            </div>
          </div>
        </section>
        </div>
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <div className="foot-brand">
            <a href="/" className="brand"><img src={LOGO} alt="" width="28" height="28" />{BRAND}</a>
            <p className="muted small">{t.footer.rights}</p>
          </div>
          <nav className="foot-nav" aria-label={t.footer.contact}>
            <a href="#how">{t.nav.how}</a>
            <a href={U ? "#plans" : "#pilot"}>{t.nav.schools}</a>
            <a href="#faq">{t.nav.faq}</a>
            <a href="/app">{t.nav.login}</a>
            {U && <>
              <a href="/app/#/library">{t.nav.catalog}</a>
              <a href="/app/#/legal/terms">{t.footer.terms}</a>
              <a href="/app/#/legal/offer">{t.footer.offer}</a>
              <a href="/app/#/legal/privacy">{t.footer.privacy}</a>
            </>}
          </nav>
          <span className="muted small foot-copy">© {new Date().getFullYear()} {BRAND}</span>
        </div>
      </footer>
    </>
  );
}

// ustaz.daralearn.kz — свой лендинг для учителей (UstazLanding.jsx)
export default U ? UstazLanding : DaraLearnLanding;
