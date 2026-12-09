// Пікірлер DaraUstaz.
// FeedbackPrompt — ненавязчивое окошко в углу: всплывает через пару секунд после того, как учитель воспользовался
//   функцией (api.js шлёт «dl:used»), или само через полторы минуты в кабинете; но не сразу после ИИ-генерации
//   (там своя оценка «Қалай шықты?», api.js шлёт «dl:ai»). Не чаще раза за сессию, не поверх открытых окон; «Кейін» — молчит неделю,
//   после отзыва — месяц (это решает сервер: /library/feedback/state). Из меню («Пікір қалдыру») открывается всегда.
// FeedbackLink — пункт «Пікір қалдыру» внизу бокового меню. FeedbackAdmin — раздел «Пікірлер» в админке (#/lfeedback).
import { useCallback, useEffect, useRef, useState } from "react";
import { aiGenerating, api } from "../api.js";
import { Box, Crumb, Icon, Loading, useApp } from "../ui.jsx";

const LATER_KEY = "dl_fb_later";
const SHOWN_KEY = "dl_fb_shown"; // sessionStorage: уже показывали в этой вкладке
const LATER_DAYS = 7;
const DELAY = 2500; // даём увидеть результат функции, потом — окошко
const IDLE_DELAY = 90_000; // само всплывает через 1,5 минуты в кабинете, даже без действий
const AI_QUIET = 60_000; // после ИИ-генерации минуту не мешаем — учитель смотрит результат
const BUSY = ".pw-back, .drawer-bg, .dev-modal, .sheet-wrap, .modal-back, [aria-modal='true']";

const store = {
  get: (s, k) => { try { return s.getItem(k); } catch { return null; } },
  set: (s, k, v) => { try { s.setItem(k, v); } catch { /* приватный режим */ } },
};
const postponed = () => Date.now() - Number(store.get(localStorage, LATER_KEY) || 0) < LATER_DAYS * 864e5;
const openFeedback = () => window.dispatchEvent(new Event("dl:feedback"));

export function Stars({ value, onChange, labels, size = 28 }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="fb-stars" role="radiogroup" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={labels[n - 1]} title={labels[n - 1]}
          className={n <= shown ? "on" : ""} onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} onBlur={() => setHover(0)}
          onClick={() => onChange(n)}>
          <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.2 6L12 16.5l-5.4 3 1.2-6-4.4-4.2 6-.7z" />
          </svg>
        </button>
      ))}
    </div>
  );
}

export default function FeedbackPrompt() {
  const { t, user, route, toast } = useApp();
  const s = t.ufb;
  const [mode, setMode] = useState(null); // null | "popup" | "menu"
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [thanks, setThanks] = useState(false);
  const page = useRef(route.page);
  const feature = useRef(null);
  const timer = useRef();
  page.current = route.page;
  // само всплывает только у учителей и кураторов (не у админа и не в «Смотреть как»)
  const auto = ["teacher", "curator"].includes(user.role) && !user.impersonator;

  const open = useCallback((m) => { setRating(0); setText(""); setThanks(false); setMode(m); }, []);

  useEffect(() => {
    const onMenu = () => { feature.current = null; open("menu"); };
    window.addEventListener("dl:feedback", onMenu);
    return () => window.removeEventListener("dl:feedback", onMenu);
  }, [open]);

  useEffect(() => {
    if (!auto) return undefined;
    let tries = 0;
    let aiAt = 0;
    const show = async () => {
      if (store.get(sessionStorage, SHOWN_KEY) || postponed()) return;
      const sinceAi = Date.now() - aiAt;
      if (aiGenerating() || sinceAi < AI_QUIET) { // ИИ генерирует или только что сгенерировал — не мешаем
        timer.current = setTimeout(show, aiGenerating() ? 10_000 : AI_QUIET - sinceAi + 1000);
        return;
      }
      if (document.querySelector(BUSY)) { // открыто другое окно — подождём, не мешаем
        if (++tries < 8) timer.current = setTimeout(show, 8000);
        return;
      }
      try {
        const st = await api("/library/feedback/state");
        store.set(sessionStorage, SHOWN_KEY, "1");
        if (st.can_prompt) setMode((m) => m || "popup");
      } catch { /* нет связи — не страшно */ }
    };
    const onUsed = () => {
      if (store.get(sessionStorage, SHOWN_KEY) || postponed()) return;
      feature.current = page.current || null;
      tries = 0;
      clearTimeout(timer.current);
      timer.current = setTimeout(show, DELAY);
    };
    const onAi = () => { aiAt = Date.now(); };
    window.addEventListener("dl:used", onUsed);
    window.addEventListener("dl:ai", onAi);
    timer.current = setTimeout(show, IDLE_DELAY); // учитель ничего не сделал — спросим сами
    return () => {
      window.removeEventListener("dl:used", onUsed);
      window.removeEventListener("dl:ai", onAi);
      clearTimeout(timer.current);
    };
  }, [auto]);

  const later = useCallback(() => {
    if (mode === "popup") store.set(localStorage, LATER_KEY, String(Date.now()));
    setMode(null);
  }, [mode]);

  useEffect(() => {
    if (!mode) return undefined;
    const onKey = (e) => { if (e.key === "Escape") later(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mode, later]);

  if (!mode) return null;

  async function submit(e) {
    e.preventDefault();
    if (!rating && !text.trim()) return toast(s.need);
    setBusy(true);
    try {
      await api("/library/feedback", { method: "POST", body: {
        rating: rating || null, text: text.trim() || null, source: mode,
        page: `#/${route.page}${route.param ? `/${route.param}` : ""}`.slice(0, 200), feature: feature.current,
      } });
      setThanks(true);
      setTimeout(() => setMode(null), 2600);
    } catch (err) {
      toast(err.status === 429 ? s.tooMany : t.error);
    }
    setBusy(false);
  }

  const ask = rating ? (rating <= 2 ? s.ask.low : rating === 3 ? s.ask.mid : s.ask.high) : null;
  const expanded = mode === "menu" || rating > 0;
  return (
    <section className="fb-pop" aria-label={mode === "menu" ? s.menu : s.title} role="complementary">
      <button className="fb-x" type="button" onClick={later} aria-label={s.close} title={s.close}><Icon n="x" s={18} /></button>
      {thanks ? (
        <p className="fb-thanks"><Icon n="checkc" s={22} /> {s.thanks}</p>
      ) : (
        <form onSubmit={submit}>
          <h2 className="fb-title">{mode === "menu" ? s.menu : s.title}</h2>
          <p className="fb-sub">{mode === "menu" ? s.menuSub : s.sub}</p>
          <Stars value={rating} onChange={setRating} labels={s.stars} />
          {rating > 0 && <p className="fb-star-label">{s.stars[rating - 1]}</p>}
          {expanded && (
            <>
              {ask && <label className="fb-ask" htmlFor="fb-text">{ask}</label>}
              <textarea id="fb-text" className="fb-text" rows={3} maxLength={3000} value={text}
                autoFocus={mode === "menu" || undefined} onChange={(e) => setText(e.target.value)}
                placeholder={rating ? s.placeholder : s.textOnly} />
              <div className="fb-actions">
                {mode === "popup" && <button type="button" className="tlink gray" onClick={later}>{s.later}</button>}
                <button className="btn sm" disabled={busy || (!rating && !text.trim())}>
                  <Icon n="send" s={15} /> {s.send}
                </button>
              </div>
            </>
          )}
          {!expanded && <button type="button" className="tlink gray fb-later" onClick={later}>{s.later}</button>}
        </form>
      )}
    </section>
  );
}

// Пункт меню «Пікір қалдыру» (рядом с профилем и помощью)
export function FeedbackLink({ collapsed }) {
  const { t } = useApp();
  return (
    <a href="#" onClick={(e) => { e.preventDefault(); openFeedback(); }} title={collapsed ? t.ufb.menu : undefined}>
      <i className="nav-ico"><Icon n="msg" /></i><span>{t.ufb.menu}</span>
    </a>
  );
}

// Сколько новых пікірлер — бейдж у пункта меню админки. Обновляется при переходах и после разбора.
export function useFeedbackNew(enabled, routeKey) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    const load = () => api("/library/admin/feedback/summary").then((d) => setN(d.new)).catch(() => {});
    load();
    window.addEventListener("dl:feedback-admin", load);
    return () => window.removeEventListener("dl:feedback-admin", load);
  }, [enabled, routeKey]);
  return n;
}

const fmtDT = (s, lang) => new Date(s).toLocaleString(lang === "kk" ? "kk-KZ" : "ru-RU", { dateStyle: "short", timeStyle: "short" });
const waLink = (p) => `https://wa.me/${String(p).replace(/\D/g, "").replace(/^8/, "7")}`;
const PAGE = 20;
const changed = () => window.dispatchEvent(new Event("dl:feedback-admin"));

function StarsRow({ n, size = 16 }) {
  return (
    <span className="fb-row-stars" aria-label={`${n}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" className={i <= n ? "on" : ""} aria-hidden="true">
          <path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.2 6L12 16.5l-5.4 3 1.2-6-4.4-4.2 6-.7z" />
        </svg>
      ))}
    </span>
  );
}

function Item({ x, onChange, onDelete }) {
  const { t, lang, toast } = useApp();
  const a = t.ufba;
  const [note, setNote] = useState(x.admin_note || "");
  const [noteOpen, setNoteOpen] = useState(!!x.admin_note);
  const patch = async (body) => {
    try { onChange(await api(`/library/admin/feedback/${x.id}`, { method: "PATCH", body })); changed(); } catch { toast(t.error); }
  };
  const del = async () => {
    if (!window.confirm(a.delAsk)) return;
    try { await api(`/library/admin/feedback/${x.id}`, { method: "DELETE" }); onDelete(x.id); changed(); } catch { toast(t.error); }
  };
  const where = x.feature || (x.page || "").replace(/^#\/?/, "").split("/")[0];
  const tone = x.rating ? (x.rating <= 2 ? "low" : x.rating === 3 ? "mid" : "high") : "none";
  return (
    <article className={`card fb-item ${x.status === "new" ? "is-new" : ""} tone-${tone}`}>
      <div className="fb-item-head">
        {x.rating ? <StarsRow n={x.rating} /> : null}
        {x.status === "new" && <span className="badge">{a.st.new}</span>}
        {x.status === "archived" && <span className="badge gray">{a.st.archived}</span>}
        <span className="muted small fb-when">{fmtDT(x.created_at, lang)}</span>
      </div>
      {x.text ? <p className="fb-item-text">{x.text}</p> : <p className="muted small">{a.noText}</p>}
      <div className="fb-item-meta small muted">
        {x.user ? (
          <>
            <b className="fb-user">{x.user.name}</b>
            {x.user.phone && <> · <a href={waLink(x.user.phone)} target="_blank" rel="noopener">{x.user.phone}</a></>}
            {!x.user.phone && x.user.email && <> · {x.user.email}</>}
          </>
        ) : "—"}
        {where && <> · {a.where[where] || where}</>}
        {` · ${a.src[x.source] || x.source}`}
      </div>
      {noteOpen && (
        <div className="fb-note">
          <input value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} placeholder={a.note} aria-label={a.note} />
          <button className="btn ghost sm" onClick={() => patch({ admin_note: note })} disabled={note === (x.admin_note || "")}>{a.saveNote}</button>
        </div>
      )}
      <div className="fb-item-act">
        {x.status === "new" && <button className="btn sm" onClick={() => patch({ status: "read" })}><Icon n="check" s={14} /> {a.read}</button>}
        {x.status === "read" && <button className="btn ghost sm" onClick={() => patch({ status: "new" })}>{a.unread}</button>}
        {x.status !== "archived"
          ? <button className="btn ghost sm" onClick={() => patch({ status: "archived" })}>{a.archive}</button>
          : <button className="btn ghost sm" onClick={() => patch({ status: "read" })}>{a.restore}</button>}
        {!noteOpen && <button className="btn ghost sm" onClick={() => setNoteOpen(true)}><Icon n="doc" s={14} /> {a.note.split(" (")[0]}</button>}
        <button className="btn ghost sm fb-del" onClick={del} aria-label={a.del} title={a.del}><Icon n="trash" s={14} /></button>
      </div>
    </article>
  );
}

export function FeedbackAdmin() {
  const { t, user, toast } = useApp();
  const a = t.ufba;
  const [sum, setSum] = useState(null);
  const [list, setList] = useState("new");
  const [star, setStar] = useState("");
  const [textOnly, setTextOnly] = useState(false);
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [rows, setRows] = useState(null);
  const seq = useRef(0);

  useEffect(() => { const id = setTimeout(() => setDq(q.trim()), 300); return () => clearTimeout(id); }, [q]);

  const loadSum = useCallback(() => api("/library/admin/feedback/summary").then(setSum).catch(() => setSum(false)), []);
  useEffect(() => {
    loadSum();
    window.addEventListener("dl:feedback-admin", loadSum);
    return () => window.removeEventListener("dl:feedback-admin", loadSum);
  }, [loadSum]);

  const load = useCallback((skip = 0) => {
    const n = ++seq.current;
    const p = new URLSearchParams({ status: list, skip: String(skip), limit: String(PAGE) });
    if (star) p.set("rating", star);
    if (textOnly) p.set("text_only", "true");
    if (dq) p.set("q", dq);
    return api(`/library/admin/feedback?${p}`).then((d) => {
      if (n !== seq.current) return;
      setRows((r) => (skip && r ? { ...d, items: [...r.items, ...d.items] } : d));
    }).catch(() => n === seq.current && setRows(false));
  }, [list, star, textOnly, dq]);
  useEffect(() => { setRows(null); load(0); }, [load]);

  if (user.role !== "admin" && !user.library_admin) return <p className="muted">{t.ul.adm.noAccess}</p>;

  const readAll = async () => {
    try { await api("/library/admin/feedback/read-all", { method: "POST" }); changed(); load(0); } catch { toast(t.error); }
  };
  // карточка, которая больше не подходит под текущий список (прочитали в «Жаңа», вернули из архива), — уходит из него
  const fits = (x) => list === "active" ? x.status !== "archived" : x.status === list;
  const onChange = (x) => setRows((r) => ({ ...r, items: fits(x) ? r.items.map((y) => (y.id === x.id ? x : y)) : r.items.filter((y) => y.id !== x.id),
    total: fits(x) ? r.total : r.total - 1 }));
  const onDelete = (id) => setRows((r) => ({ ...r, items: r.items.filter((y) => y.id !== id), total: r.total - 1 }));

  const kpis = sum ? [
    ["star", "orange", sum.avg != null ? sum.avg.toLocaleString("ru-RU") : "—", a.kpi.avg, sum.rated ? a.ofRated(sum.rated) : null],
    ["bell", "", sum.new, a.kpi.new, null, "new"],
    ["clock", "purple", sum.week, a.kpi.week],
    ["msg", "green", sum.total, a.kpi.total, null, "active"],
  ] : [];
  const maxStar = sum ? Math.max(1, ...Object.values(sum.stars)) : 1;

  return (
    <div className="adm-page">
      <Crumb items={[[a.title]]} />
      <div className="page-head"><div><h1>{a.title}</h1><p className="subtitle">{a.sub}</p></div>
        {sum && sum.new > 0 && <button className="btn ghost sm" onClick={readAll}><Icon n="checks" s={16} /> {a.readAll}</button>}
      </div>
      {sum === null ? <Loading /> : sum === false ? <p className="muted">{t.error}</p> : (
        <div className="fb-top">
          <div className="adm-kpis fb-kpis">
            {kpis.map(([icon, c, v, l, sub, to]) => (
              <button key={l} className={`card adm-kpi2 ${to && to === list ? "on" : ""}`} onClick={() => to && setList(to)} disabled={!to}>
                <Box icon={icon} c={c} size={36} />
                <div className="adm-kpi-v">{typeof v === "number" ? v.toLocaleString("ru-RU") : v}</div>
                <div className="adm-kpi-l">{l}</div>
                {sub && <div className="muted small">{sub}</div>}
              </button>
            ))}
          </div>
          <div className="card fb-dist" aria-label={a.kpi.avg}>
            {[5, 4, 3, 2, 1].map((n) => (
              <button key={n} className={`fb-dist-row ${String(n) === star ? "on" : ""}`} onClick={() => setStar(String(n) === star ? "" : String(n))}>
                <span className="fb-dist-n">{n}<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.2 6L12 16.5l-5.4 3 1.2-6-4.4-4.2 6-.7z" /></svg></span>
                <span className="fb-dist-bar"><i style={{ width: `${(sum.stars[n] / maxStar) * 100}%` }} /></span>
                <span className="fb-dist-c">{sum.stars[n]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="adm-bar">
        <div className="tabs" role="tablist">
          {Object.entries(a.lists).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={list === k} className={list === k ? "on" : ""} onClick={() => setList(k)}>{l}</button>
          ))}
        </div>
        <div className="fb-filters">
          <select value={star} onChange={(e) => setStar(e.target.value)} aria-label={a.anyStar}>
            <option value="">{a.anyStar}</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}
          </select>
          <label className="fb-check"><input type="checkbox" checked={textOnly} onChange={(e) => setTextOnly(e.target.checked)} /> {a.textOnly}</label>
          <label className="lib-search adm-search"><Icon n="search" s={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={a.search} aria-label={a.search} /></label>
        </div>
      </div>
      {rows === null ? <Loading /> : rows === false ? <p className="muted">{t.error}</p> : !rows.items.length ? (
        <div className="card empty"><p className="muted">{a.none}</p></div>
      ) : (
        <div className="fb-list">
          {rows.items.map((x) => <Item key={x.id} x={x} onChange={onChange} onDelete={onDelete} />)}
          {rows.items.length < rows.total && (
            <button className="btn ghost fb-more" onClick={() => load(rows.items.length)}>{a.more} ({rows.total - rows.items.length})</button>
          )}
        </div>
      )}
    </div>
  );
}
