// Шапка и первый экран лендинга DaraUstaz: плавающая белая панель меню (выпадающее «Құралдар», поиск ⌘K по библиотеке,
// мобильное меню) и полноэкранный герой — живая сцена из материалов DaraUstaz вверху, крупный заголовок внизу слева,
// текст и кнопки справа. Тексты — из text_ustaz.js, стили — ustaz-hero.css (всё с префиксом uh-).
import { useEffect, useRef, useState } from "react";
import "./ustaz-hero.css";

function Arrow() {
  return <span className="uh-arrow" aria-hidden="true"><i>→</i><i>→</i></span>;
}

function Search({ t, register, onClose }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState(null);
  const input = useRef(null);
  const k = t.tryit.lib;
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    const id = setTimeout(() => {
      const qs = new URLSearchParams({ limit: "6", sort: "popular", ...(q.trim() ? { q: q.trim() } : {}) });
      fetch(`/api/library/cards?${qs}`).then((r) => r.json()).then((d) => setItems(d.items || [])).catch(() => setItems([]));
    }, q ? 300 : 0);
    return () => clearTimeout(id);
  }, [q]);
  return (
    <div className="uh-search" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="uh-search-box" role="dialog" aria-label={k.search}>
        <label className="uh-search-top">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={k.search} aria-label={k.search} />
          <kbd>Esc</kbd>
        </label>
        <div className="uh-search-list">
          {items === null && Array.from({ length: 4 }, (_, i) => <div key={i} className="uh-search-sk" />)}
          {items && !items.length && <p className="uh-search-empty">{k.empty}</p>}
          {items && items.map((c) => (
            <a key={c.id} href={register} title={k.open}>
              <span className="uh-search-img">{c.image ? <img src={c.image} alt="" loading="lazy" /> : null}</span>
              <span><b>{c.name}</b><small>{[c.type, c.grade ? k.grade(c.grade) : ""].filter(Boolean).join(" · ")}</small></span>
            </a>
          ))}
        </div>
        <a className="uh-search-all" href="/katalog">{t.nav.catalog} →</a>
      </div>
    </div>
  );
}

export default function UstazHero({ t, lang, setLang, p, register, Ico, toolIcon }) {
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const timer = useRef();
  const scene = useRef(null);

  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") { setSearch(false); setMenu(false); setMobile(false); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch((s) => !s); }
    };
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("scroll", onScroll); };
  }, []);

  const open = () => { clearTimeout(timer.current); setMenu(true); };
  const leave = () => { timer.current = setTimeout(() => setMenu(false), 130); };
  // лёгкий параллакс сцены за курсором (CSS-переменные; при reduced-motion CSS его не применяет)
  const move = (e) => {
    const el = scene.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    el.style.setProperty("--my", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  };
  const close = () => { setMobile(false); setMenu(false); };

  const links = [["#try", t.nav.try], ["/katalog", t.nav.catalog], ["#plans", t.nav.plans], ["#faq", t.nav.faq]];

  return (
    <>
      <header className={`uh-head ${scrolled ? "scrolled" : ""}`} onMouseLeave={leave}>
        <nav className="uh-nav" aria-label={t.nav.aria} onMouseEnter={() => clearTimeout(timer.current)}>
          <a href="/" className="uh-brand"><img src="/du-logo.png" alt="" width="30" height="30" />DaraUstaz</a>
          <div className="uh-links">
            <button type="button" className={menu ? "active" : ""} aria-expanded={menu} onMouseEnter={open} onFocus={open} onClick={() => setMenu(!menu)}>
              {t.nav.tools}
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="m2 3.5 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
            </button>
            {links.map(([href, name]) => <a key={href} href={href} onMouseEnter={() => setMenu(false)}>{name}</a>)}
          </div>
          <div className="uh-actions">
            <button type="button" className="uh-kbd" onClick={() => { setSearch(true); setMenu(false); }} aria-label={t.tryit.lib.search}>
              <kbd>⌘</kbd><kbd>K</kbd>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" /></svg>
            </button>
            <div className="uh-lang" role="group" aria-label="Тіл / Язык">
              {["kk", "ru"].map((l) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "kk" ? "ҚАЗ" : "РУС"}</button>)}
            </div>
            <a href="/app" className="uh-login">{t.nav.login}</a>
            <a href={register} className="uh-cta small">{t.nav.start}</a>
            <button type="button" className="uh-burger" onClick={() => setMobile(!mobile)} aria-label={t.nav.aria} aria-expanded={mobile}>
              <span /><span />
            </button>
          </div>
        </nav>

        {menu && (
          <div className="uh-mega" onMouseEnter={() => clearTimeout(timer.current)}>
            <div className="uh-mega-links">
              {t.tools.groups.map(([g, items]) => (
                <div key={g} className="uh-col">
                  <h3>{g}</h3>
                  {items.map(([k, name, d]) => (
                    <a key={k} href="#tools" onClick={close}>
                      <span className="uh-mico"><Ico n={toolIcon[k]} s={18} /></span>
                      <span><b>{name}</b><small>{d}</small></span>
                      <em>{t.tools.cr(p.costs[k] ?? "—")}</em>
                    </a>
                  ))}
                </div>
              ))}
            </div>
            <a className="uh-mega-ad" href="#try" onClick={close}>
              <img src="/landing/slide-1.jpg" alt="" />
              <div><h3>{t.tryit.kicker}</h3><p>{t.tryit.title}</p></div>
            </a>
          </div>
        )}

        {mobile && (
          <div className="uh-mobile">
            <a href="#tools" onClick={close}>{t.nav.tools}</a>
            {links.map(([href, name]) => <a key={href} href={href} onClick={close}>{name}</a>)}
            <button type="button" onClick={() => { setSearch(true); close(); }}>{t.tryit.lib.search.split(":")[0]}</button>
            <a href="/app" onClick={close}>{t.nav.login}</a>
            <a href={register} className="uh-cta">{t.nav.start}<Arrow /></a>
          </div>
        )}
      </header>

      <section className="uh" onPointerMove={move}>
        <div className="uh-sky" aria-hidden="true">
          <i className="uh-hill a" /><i className="uh-hill b" />
        </div>

        <div className="uh-scene" ref={scene} aria-hidden="true">
          <div className="uh-layer l1">
            <div className="uh-doc uh-float">
              <p className="uh-doc-t">Қысқа мерзімді (сабақ) жоспары</p>
              <div className="uh-doc-kv">{["Бөлім", "Сынып", "Тақырып", "Мақсат"].map((x, i) => <span key={x}><b>{x}</b><i style={{ width: `${[70, 30, 85, 60][i]}%` }} /></span>)}</div>
              <div className="uh-doc-grid">{["Кезең", "Педагог", "Оқушы", "Бағалау", "Ресурс"].map((x) => <b key={x}>{x}</b>)}
                {Array.from({ length: 10 }, (_, i) => <i key={i} />)}</div>
              <span className="uh-word">W · Word</span>
              <span className="uh-typing" />
            </div>
          </div>
          <div className="uh-layer l2">
            <div className="uh-slide uh-float d2">
              <span className="uh-slide-k">Презентация · 7-сынып</span>
              <b>Фотосинтез</b>
              <div className="uh-slide-bars"><i /><i /><i /><i /></div>
              <span className="uh-slide-n">3 / 12</span>
            </div>
          </div>
          <div className="uh-layer l3">
            <div className="uh-phone uh-float d3">
              <span className="uh-phone-t">12</span>
              <b>3/8 + 2/8</b>
              {["5/16", "5/8", "6/8", "1/8"].map((o, j) => <span key={o} className={`q${j}`}>{o}</span>)}
            </div>
          </div>
          <div className="uh-layer l4">
            <span className="uh-chip uh-float d1"><Ico n="doc" s={16} /> ҚМЖ · {t.tools.cr(p.costs.lesson_plan)}</span>
            <span className="uh-chip b uh-float d4"><Ico n="scan" s={16} /> БЖБ · дескриптор</span>
            <span className="uh-chip c uh-float d2"><Ico n="game" s={16} /> Тест → ойын</span>
            <span className="uh-timer uh-float d3"><b>40</b>сек</span>
          </div>
        </div>

        <div className="uh-content">
          <div className="uh-left">
            <p className="uh-kicker">{t.hero.kicker}</p>
            <h1>{t.hero.title[0]}<span>{t.hero.title[1]}</span></h1>
          </div>
          <div className="uh-right">
            <p>{t.hero.lead}</p>
            <div className="uh-buttons">
              <a href={register} className="uh-cta">{t.hero.start(p.welcome_credits)}<Arrow /></a>
              <a href="#try" className="uh-cta lime">{t.hero.look}<Arrow /></a>
            </div>
            <p className="uh-note">{t.hero.note}</p>
          </div>
        </div>
      </section>

      {search && <Search t={t} register={register} onClose={() => setSearch(false)} />}
    </>
  );
}
