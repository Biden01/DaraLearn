// Админка DaraUstaz в кабинете (админ платформы и модераторы библиотеки): #/ladmin/<вкладка>.
// Обзор · Сбросы пароля по документу · Учителя (менеджер начисляет подписку и токены после оплаты через WhatsApp, модераторы)
// · Битые материалы (перепроверка) · Шаблоны презентаций. Вместо прежней CRM /crm.
import { useEffect, useRef, useState } from "react";
import { api, sendForm } from "../api.js";
import { Box, Crumb, Icon, Loading, useApp } from "../ui.jsx";
import { MaterialBody } from "./Ai.jsx";
import { SUBJ } from "../i18n_library.js";

const TABS = ["calls", "overview", "users", "ai", "pubs", "resets", "materials", "templates"];
const fmtDate = (s, lang) => (s ? new Date(s).toLocaleDateString(lang === "kk" ? "kk-KZ" : "ru-RU") : "—");
// «Зарегистрирован 12.03.2024 · 2 г. назад» — менеджеру видно, свежий это учитель или давний из Ustaz
const daysAgo = (s) => (s ? Math.max(0, Math.floor((Date.now() - new Date(s)) / 864e5)) : null);
const fmtDT = (s, lang) => (s ? new Date(s).toLocaleString(lang === "kk" ? "kk-KZ" : "ru-RU", { dateStyle: "short", timeStyle: "short" }) : "—");
const tenge = (n) => `${Number(n || 0).toLocaleString("ru-RU")} ₸`;
const tel = (p) => `tel:+${String(p).replace(/\D/g, "").replace(/^8/, "7")}`;
const waLink = (p) => `https://wa.me/${String(p).replace(/\D/g, "").replace(/^8/, "7")}`;
const fmtPhone = (p) => {
  const d = String(p || "").replace(/\D/g, "").replace(/^8/, "7");
  return d.length === 11 ? `+${d[0]} ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}` : p;
};
const at = (h, m = 0, addDays = 0) => { const d = new Date(); d.setDate(d.getDate() + addDays); d.setHours(h, m, 0, 0); return d; };

// Текст для WhatsApp от менеджера: обращение по имени (имя + отчество, без фамилии; заглушки «Мұғалім» — без имени)
const STUB = /^(мұғалім|учитель|teacher|used user|user|куратор|ученик|другой|test)$/i;
const SURNAME = /(ова|ева|ёва|ов|ев|ин|ина|ая|ий|ко|бай|баев|баева|ұлы|улы|қызы|кызы)$/i;
const PATRON = /(овна|евна|ович|евич|қызы|кызы|ұлы|улы)$/i;
export function greetName(full) {
  const w = String(full || "").trim().split(/\s+/).filter(Boolean);
  if (!w.length || STUB.test(w.join(" ")) || /\d/.test(w[0])) return "";
  if (w.length >= 2 && PATRON.test(w[1])) return `${w[0]} ${w[1]}`;   // Мира Копбосыновна Сырманова
  if (w.length >= 3 && PATRON.test(w[2])) return `${w[1]} ${w[2]}`;   // Сырманова Мира Копбосыновна
  if (w.length >= 2 && SURNAME.test(w[0]) && !SURNAME.test(w[1])) return w[1]; // Айтказина Жәйнагүл
  return w[0];
}
const WA_TEXT = {
  kk: (n) => `Сәлеметсіз бе${n ? `, ${n}` : ""}! 👋
DaraUstaz командасынан жазып отырмын. Сіз біздің платформаға тіркелгенсіз.

Енді DaraUstaz-да жасанды интеллект *1 минутта* дайындап береді:
✅ ҚМЖ (ресми формамен, Word-қа жүктеледі)
✅ БЖБ / ТЖБ дескрипторларымен
✅ Тест — оқушылар телефоннан онлайн тапсырады
✅ Презентация, үй жұмысы, сынып сағаты
✅ Сабақтағы ойын (Kahoot сияқты)
📚 Сонымен қатар 26 000+ дайын материал

💳 *Жазылым — айына 2 990 ₸* (айына 300 токен + барлық материал шектеусіз).
3 айға −5%, 6 айға −10%, 1 жылға −20% жеңілдік.

Қосылғыңыз келе ме? Осы чатқа «Иә» деп жазыңыз — Kaspi арқылы төлеп, 5 минутта қосып береміз 🙌
🌐 https://ustaz.daralearn.kz`,
  ru: (n) => `Здравствуйте${n ? `, ${n}` : ""}! 👋
Пишу из команды DaraUstaz. Вы зарегистрированы на нашей платформе.

Теперь в DaraUstaz искусственный интеллект *за 1 минуту* готовит:
✅ ҚМЖ/КСП по официальной форме (скачивается в Word)
✅ БЖБ / ТЖБ (СОР / СОЧ) с дескрипторами
✅ Тесты — ученики проходят онлайн с телефона
✅ Презентации, домашние задания, классные часы
✅ Игру на уроке (как Kahoot)
📚 Плюс 26 000+ готовых материалов

💳 *Подписка — 2 990 ₸ в месяц* (300 токенов в месяц + все материалы без ограничений).
Скидки: 3 месяца −5%, 6 месяцев −10%, год −20%.

Хотите подключить? Напишите «Да» в этот чат — оплата через Kaspi, подключим за 5 минут 🙌
🌐 https://ustaz.daralearn.kz`,
};
const waMsg = (phone, name, lang) => `${waLink(phone)}?text=${encodeURIComponent(WA_TEXT[lang](greetName(name)))}`;

const RS_COLOR = { pending: "orange", approved: "green", rejected: "red", completed: "gray" };

function useDebounced(v, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const id = setTimeout(() => setD(v), ms); return () => clearTimeout(id); }, [v, ms]);
  return d;
}

function Chips({ value, options, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {options.map(([k, l]) => (
        <button key={k} role="tab" aria-selected={value === k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{l}</button>
      ))}
    </div>
  );
}

// Столбчатый график регистраций по дням (/library/admin/crm/signups): видно, когда и сколько
// учителей пришло — помогает обзвону планировать нагрузку и видеть всплески/затишья.
function SignupsChart() {
  const { t } = useApp();
  const s = t.ul.adm.cr;
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  useEffect(() => { setData(null); api(`/library/admin/crm/signups?days=${days}`).then(setData).catch(() => setData(false)); }, [days]);
  const total = data ? data.reduce((a, x) => a + x.count, 0) : 0;
  const W = 720, H = 120, pad = 2;
  const max = data ? Math.max(1, ...data.map((x) => x.count)) : 1;
  const bw = data ? (W - pad * 2) / data.length : 0;
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
        <h2 className="adm-h" style={{ margin: 0 }}>{s.signups}</h2>
        <Chips value={days} onChange={setDays} options={Object.entries(s.days).map(([k, l]) => [Number(k), l])} />
      </div>
      <div className="card" style={{ marginBottom: 24 }}>
        {data === null ? <Loading /> : data === false ? <p className="muted">{t.error}</p> : (
          <>
            <div className="muted small" style={{ marginBottom: 10 }}>{s.signupsTotal(total, days)}</div>
            <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="sg-chart" aria-hidden="true">
              {data.map((x, i) => {
                const h = x.count ? Math.max(3, (x.count / max) * (H - 4)) : 1.5;
                return (
                  <rect key={x.date} x={pad + i * bw + 1} y={H - h} width={Math.max(1, bw - (bw > 4 ? 2 : 0))} height={h} rx="1.5" className={x.count ? "sg-bar" : "sg-bar none"}>
                    <title>{`${x.date}: ${x.count}`}</title>
                  </rect>
                );
              })}
            </svg>
            <div className="sg-vals">
              {data.map((x) => <span key={x.date} title={x.date}>{x.count || ""}</span>)}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function Overview({ go }) {
  const { t } = useApp();
  const s = t.ul.adm.st;
  const [d, setD] = useState(null);
  const [c, setC] = useState(null);
  useEffect(() => {
    api("/library/admin/stats").then(setD).catch(() => setD(false));
    api("/library/admin/crm/stats").then(setC).catch(() => {});
  }, []);
  if (d === null) return <Loading />;
  if (d === false) return <p className="muted">{t.error}</p>;
  const num = (v) => Number(v || 0).toLocaleString("ru-RU");
  const sales = [
    ["star", "green", tenge(d.revenue_month), s.revenue, s.grantsN(d.grants_month), "users"],
    ["user", "", num(d.subscriptions.active), s.active, null, "users"],
    ["clock", "orange", num(d.subscriptions.expiring_7d), s.expiring, null, "users"],
    ["phone", "purple", c ? num(c.calls_today) : "—", s.calls, c ? s.boughtN(c.bought_today) : null, "calls"],
  ];
  const lib = [[s.teachers, d.teachers], [s.cards, d.cards], [s.broken, d.broken_cards, "materials"], [s.kmzh, d.kmzh],
    [s.tests, d.tests], [s.pres, d.presentations], [s.aiCalls, d.ai_calls_30d, "ai"], [s.aiUsers, d.ai_users_30d, "ai"], [s.pubs, d.publications_pending, "pubs"], [s.credits, d.credits_spent_month]];
  return (
    <>
      <h2 className="adm-h">{s.sales}</h2>
      <div className="adm-kpis">
        {sales.map(([icon, col, v, l, sub, tab]) => (
          <button key={l} className="card adm-kpi2" onClick={() => go(tab)}>
            <Box icon={icon} c={col} />
            <div className="adm-kpi-v">{v}</div>
            <div className="adm-kpi-l">{l}</div>
            {sub && <div className="muted small">{sub}</div>}
          </button>
        ))}
      </div>
      <SignupsChart />
      <h2 className="adm-h">{s.lib}</h2>
      <div className="card adm-stats">
        {lib.map(([l, v, tab]) => (
          <div key={l} className={(tab === "materials" || tab === "pubs") && v ? "warn" : ""}>
            <b>{num(v)}</b><span>{l}</span>
            {tab && v ? <button className="link-btn" onClick={() => go(tab)}>{tab === "materials" ? s.fix : s.more}</button> : null}
          </div>
        ))}
      </div>
    </>
  );
}

function Resets() {
  const { t, lang, toast } = useApp();
  const r = t.ul.adm.rs;
  const [st, setSt] = useState("pending");
  const [rows, setRows] = useState(null);
  const load = () => api(`/library/admin/password-resets${st ? `?status=${st}` : "?status="}`).then(setRows).catch(() => setRows(false));
  useEffect(() => { setRows(null); load(); }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  const decide = async (id, d) => {
    try { await api(`/library/admin/password-resets/${id}/${d}`, { method: "POST" }); toast(t.saved); load(); } catch { toast(t.error); }
  };
  return (
    <>
      <div className="adm-bar">
        <Chips value={st} onChange={setSt} options={[["pending", r.status.pending], ["approved", r.status.approved], ["rejected", r.status.rejected],
          ["completed", r.status.completed], ["", t.ul.adm.pay.all]]} />
      </div>
      {rows === null ? <Loading /> : rows === false ? <p className="muted">{t.error}</p> : !rows.length ? (
        <div className="card empty"><p className="muted">{r.empty}</p></div>
      ) : (
        <div className="card x-scroll">
          <table className="tbl adm-tbl">
            <thead><tr><th>{t.ul.auth.iin}</th><th>{t.ul.adm.pay.who}</th><th>{t.ul.adm.pay.date}</th><th>{r.doc}</th><th /><th /></tr></thead>
            <tbody>{rows.map((x) => (
              <tr key={x.id}>
                <td><code>{x.iin}</code></td>
                <td>{x.user ? <>{x.user.name}<div className="muted small">{x.user.phone || ""}</div></> : <span className="muted">{r.unknown}</span>}</td>
                <td className="small">{fmtDT(x.created_at, lang)}</td>
                <td><a href={`/api/library/admin/password-resets/${x.id}/document`} target="_blank" rel="noopener noreferrer"><Icon n="doc" s={16} /> PDF</a></td>
                <td><span className={`badge ${RS_COLOR[x.status] || "gray"}`}>{r.status[x.status] || x.status}</span>
                  {x.overdue && <span className="badge red" style={{ marginLeft: 6 }}>{r.overdue}</span>}</td>
                <td className="adm-act">
                  {x.status === "pending" && <>
                    <button className="btn sm" onClick={() => decide(x.id, "approve")}>{r.approve}</button>
                    <button className="btn ghost sm" onClick={() => decide(x.id, "reject")}>{r.reject}</button>
                  </>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}


// Панель клиента (как в Stripe/Square): статус, быстрые кнопки тарифов, способ оплаты, история, отключение
function ClientPanel({ id, onClose, onChanged }) {
  const { t, lang, toast } = useApp();
  const s = t.ul.adm.cl;
  const [u, setU] = useState(null);
  const [plans, setPlans] = useState(null);
  const [f, setF] = useState({ months: 1, credits: 0, paid: 0, method: "kaspi", note: "", pick: "" });
  const [busy, setBusy] = useState(false);
  const load = () => api(`/library/admin/users/${id}`).then(setU).catch(() => setU(false));
  useEffect(() => { setU(null); load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    api("/library/billing/plans").then((p) => {
      setPlans(p);
      setF((x) => ({ ...x, months: 1, credits: 0, paid: p.subscription[0].price, pick: "m1" }));
    }).catch(() => {});
  }, []);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value, pick: k === "note" ? x.pick : "" }));
  const pickSub = (p) => setF((x) => ({ ...x, months: p.months, credits: 0, paid: x.method === "free" ? 0 : p.price, pick: `m${p.months}` }));
  const pickPack = (p) => setF((x) => ({ ...x, months: 0, credits: p.credits, paid: x.method === "free" ? 0 : p.price, pick: p.code }));
  const method = (m) => setF((x) => ({ ...x, method: m, paid: m === "free" ? 0 : x.paid }));
  const give = async (e) => {
    e.preventDefault();
    const months = Number(f.months || 0), credits = Number(f.credits || 0);
    if (!months && !credits) return;
    setBusy(true);
    try {
      await api("/library/billing/admin/grant", { method: "POST", body: { user_id: id, months, credits, paid: Number(f.paid || 0), method: f.method, note: f.note || null } });
      toast(s.done); setF((x) => ({ ...x, note: "" })); load(); onChanged();
    } catch { toast(t.error); } finally { setBusy(false); }
  };
  const revoke = async () => {
    if (!window.confirm(s.revokeAsk)) return;
    try { await api("/library/billing/admin/revoke", { method: "POST", body: { user_id: id } }); toast(s.revoked); load(); onChanged(); }
    catch { toast(t.error); }
  };
  const wa = u?.phone ? `https://wa.me/${u.phone.replace(/\D/g, "")}` : null;
  const [pw, setPw] = useState(null);
  useEffect(() => setPw(null), [id]);
  const newPw = async () => {
    if (!window.confirm(s.pwAsk)) return;
    try { setPw(await api(`/library/admin/users/${id}/password`, { method: "POST" })); } catch { toast(t.error); }
  };
  return (
    <>
      <div className="drawer-bg" onClick={onClose} />
      <aside className="drawer crm" role="dialog" aria-label={u?.name || ""}>
        <button className="btn ghost sm crm-x" onClick={onClose} aria-label="×"><Icon n="x" s={16} /></button>
        {u === null ? <Loading /> : u === false ? <p className="muted">{t.error}</p> : (
          <>
            <div className="crm-head">
              <h2>{u.name}</h2>
              <div className="muted small">{[u.iin && `ЖСН ${u.iin}`, u.phone, u.email].filter(Boolean).join(" · ")}</div>
              {u.phone && <div className="row" style={{ gap: 8, marginTop: 10 }}>
                <a className="btn sm" href={tel(u.phone)}><Icon n="phone" s={15} /> {fmtPhone(u.phone)}</a>
                <a className="btn ghost sm wa-btn-o" href={wa} target="_blank" rel="noopener"><Icon n="wa" s={15} /> {s.wa}</a></div>}
            </div>
            <div className="crm-stats">
              <div><span className="muted small">{s.sub}</span>
                {u.unlimited ? <b>{s.unlimited}</b> : u.subscribed ? <b className="ok">{s.until(fmtDate(u.subscription_end, lang), u.days_left)}</b>
                  : u.subscription_end ? <b className="bad">{s.ended(fmtDate(u.subscription_end, lang))}</b> : <b className="bad">{s.noSub}</b>}</div>
              <div><span className="muted small">{s.tokens}</span><b>{u.credits.total}</b></div>
              <div><span className="muted small">{s.paid}</span><b>{tenge(u.paid_total)}</b></div>
            </div>

            <form className="crm-give" onSubmit={give}>
              <h3>{s.give}</h3>
              {plans && (
                <>
                  <span className="muted small">{s.plans}</span>
                  <div className="crm-opts">{plans.subscription.map((p) => (
                    <button type="button" key={p.months} className={f.pick === `m${p.months}` ? "on" : ""} onClick={() => pickSub(p)}>
                      <b>{s.month(p.months)}</b><span>{tenge(p.price)}</span></button>
                  ))}</div>
                  <span className="muted small">{s.packs}</span>
                  <div className="crm-opts">{plans.packs.map((p) => (
                    <button type="button" key={p.code} className={f.pick === p.code ? "on" : ""} onClick={() => pickPack(p)}>
                      <b>{s.pack(p.credits)}</b><span>{tenge(p.price)}</span></button>
                  ))}</div>
                </>
              )}
              <div className="crm-fields">
                <label className="field">{s.monthsF}<input type="number" min={0} max={24} value={f.months} onChange={set("months")} /></label>
                <label className="field">{s.tokensF}<input type="number" min={0} max={100000} value={f.credits} onChange={set("credits")} /></label>
                <label className="field">{s.paidF}<input type="number" min={0} value={f.paid} onChange={set("paid")} disabled={f.method === "free"} /></label>
              </div>
              <span className="muted small">{s.method}</span>
              <Chips value={f.method} onChange={method} options={Object.entries(s.methods)} />
              <label className="field">{s.note}<input maxLength={200} value={f.note} onChange={set("note")} /></label>
              <button className="btn" disabled={busy || (!Number(f.months) && !Number(f.credits))}>
                <Icon n="star" s={16} /> {s.confirm(f.method !== "free" && Number(f.paid) ? tenge(f.paid) : "")}</button>
            </form>

            <section className="crm-sec">
              <h3>{s.ai}</h3>
              {!u.ai_30d.length ? <p className="muted small">{s.noAi}</p> : (
                <div className="crm-tags">{u.ai_30d.map((x) => <span key={x.feature}>{t.ul.ai.kinds?.[x.feature] || x.feature} · {x.count}</span>)}</div>
              )}
            </section>
            <section className="crm-sec">
              <h3>{s.history}</h3>
              {!u.history.length ? <p className="muted small">{s.noHistory}</p> : u.history.map((h, i) => (
                <div key={i} className="crm-h">
                  <span className={`badge ${h.action === "grant" ? "green" : "red"}`}>{s.h[h.action]}</span>
                  <div className="grow">
                    <b>{[h.months ? s.month(h.months) : "", h.credits ? s.pack(h.credits) : ""].filter(Boolean).join(" + ") || "—"}</b>
                    {h.paid ? <> · {tenge(h.paid)}</> : null}{h.method ? <span className="muted small"> · {s.methods[h.method] || h.method}</span> : null}
                    <div className="muted small">{fmtDate(h.at, lang)} {h.by ? s.by(h.by) : ""}{h.note ? ` · ${h.note}` : ""}</div>
                  </div>
                </div>
              ))}
            </section>
            <section className="crm-sec">
              {pw ? (
                <div className="crm-pw">
                  <span className="muted small">{s.pwNew}</span>
                  <code>{pw.password}</code>
                  {u.phone && <a className="btn sm wa-btn" target="_blank" rel="noopener"
                    href={`${waLink(u.phone)}?text=${encodeURIComponent(s.pwText(pw.login, pw.password))}`}><Icon n="wa" s={15} /> {s.pwSend}</a>}
                </div>
              ) : u.role === "teacher" && <button className="btn ghost sm" style={{ alignSelf: "flex-start" }} onClick={newPw}>{s.pw}</button>}
            </section>
            {u.subscribed && <button className="btn ghost sm crm-revoke" onClick={revoke}>{s.revoke}</button>}
          </>
        )}
      </aside>
    </>
  );
}

function Users() {
  const { t, lang, toast, user } = useApp();
  const s = t.ul.adm.us;
  const [view, setView] = useState("all");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [data, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const [limit, setLimit] = useState(25);
  // ответ помнит, для какой вкладки загружен: «Барлығы» и «Подписки» отдают записи разной формы ({name} и {user: {name}}),
  // и после клика по вкладке первый рендер иначе брал старый список и падал на x.user.name
  const d = data && data.view !== view ? null : data;
  const seq = useRef(0);
  const load = () => {
    const qs = new URLSearchParams({ limit, ...(dq.trim() ? { q: dq.trim() } : {}) });
    const url = view === "all" || view === "mods" ? `/library/admin/users?${qs}${view === "mods" ? "&moderators=true" : ""}`
      : `/library/admin/subscriptions?state=${view}&${qs}`;
    const v = view;
    const n = ++seq.current; // устаревший ответ (успели переключить вкладку или поиск) не затирает новый
    return api(url).then((r) => n === seq.current && setD({ ...r, view: v })).catch(() => n === seq.current && setD(false));
  };
  useEffect(() => { setD(null); load(); }, [view, dq, limit]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleMod = async (u) => {
    try { await api(`/library/admin/users/${u.id}`, { method: "PATCH", body: { library_admin: !u.library_admin } }); load(); } catch { toast(t.error); }
  };
  const subsView = view !== "all" && view !== "mods";
  return (
    <>
      <div className="adm-bar">
        <Chips value={view} onChange={(v) => { setView(v); setLimit(25); }} options={[["all", t.all], ["mods", s.mods],
          ["active", s.subs.active], ["expiring", s.subs.expiring], ["expired", s.subs.expired]]} />
        <label className="lib-search adm-search"><Icon n="search" s={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={s.search} aria-label={s.search} /></label>
      </div>
      {d === null ? <Loading /> : d === false ? <p className="muted">{t.error}</p> : !d.items.length ? (
        <div className="card empty"><p className="muted">—</p></div>
      ) : subsView ? (
        <div className="card x-scroll">
          <table className="tbl adm-tbl">
            <thead><tr><th>{t.ul.adm.pay.who}</th><th>{s.sub}</th><th /></tr></thead>
            <tbody>{d.items.map((x) => (
              <tr key={x.user.id}>
                <td>{x.user.name}<div className="muted small">{x.user.phone || ""}</div></td>
                <td>{s.until(fmtDate(x.end_date, lang))} <span className={`badge ${x.days_left < 0 ? "red" : x.days_left <= 7 ? "orange" : "green"}`}>
                  {x.days_left < 0 ? s.subs.expired : s.daysLeft(x.days_left)}</span></td>
                <td className="adm-act"><button className="btn ghost sm" onClick={() => setOpen(x.user.id)}>{t.ul.adm.cl.open}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : (
        <div className="card x-scroll">
          <table className="tbl adm-tbl">
            <thead><tr><th>{t.ul.adm.pay.who}</th><th>{t.ul.auth.iin}</th><th>{s.sub}</th><th className="num">{s.credits}</th>
              {user.role === "admin" && <th className="ctr">{s.mod}</th>}<th /></tr></thead>
            <tbody>{d.items.map((u) => (
              <tr key={u.id} className="adm-row" onClick={() => setOpen(u.id)}>
                <td><b className="adm-name">{u.name}</b>{u.phone && <div className="muted small tnum">{fmtPhone(u.phone)}</div>}</td>
                <td className="muted small tnum">{u.iin || "—"}</td>
                <td>{u.subscription_end
                  ? <span className={`badge ${u.subscribed ? "green" : "gray"}`}>{s.until(fmtDate(u.subscription_end, lang))}</span>
                  : <span className="muted">—</span>}</td>
                <td className="num tnum">{u.credits?.total ?? u.credits ?? 0}</td>
                {user.role === "admin" && <td className="ctr" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" checked={!!u.library_admin} disabled={u.id === user.id} onChange={() => toggleMod(u)} aria-label={s.mod} /></td>}
                <td className="adm-act"><button className="btn ghost sm adm-give" onClick={(e) => { e.stopPropagation(); setOpen(u.id); }}>{t.ul.adm.cl.give}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {d && d.total > d.items.length && (
        <button className="btn ghost" style={{ marginTop: 12 }} onClick={() => setLimit((l) => Math.min(l + 25, 100))} disabled={limit >= 100}>
          {s.more} ({d.items.length}/{d.total})</button>
      )}
      {open && <ClientPanel id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </>
  );
}

function Materials() {
  const { t, lang, toast } = useApp();
  const m = t.ul.adm.mt;
  const [st, setSt] = useState(null);
  const [issue, setIssue] = useState("");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [rows, setRows] = useState(null);
  const [skip, setSkip] = useState(0);
  const [busy, setBusy] = useState(false);
  const loadStats = () => api("/library/admin/materials/stats").then(setSt).catch(() => setSt(false));
  const load = () => api(`/library/admin/materials/issues?${new URLSearchParams({ skip, limit: 25, ...(issue ? { issue } : {}), ...(dq.trim() ? { q: dq.trim() } : {}) })}`)
    .then(setRows).catch(() => setRows(false));
  useEffect(() => { loadStats(); }, []);
  useEffect(() => { setRows(null); load(); }, [issue, dq, skip]); // eslint-disable-line react-hooks/exhaustive-deps
  const rescan = async () => {
    setBusy(true);
    try { const r = await api("/library/admin/materials/rescan", { method: "POST" }); toast(m.rescanDone(r.total_issues)); loadStats(); load(); }
    catch { toast(t.error); } finally { setBusy(false); }
  };
  const recheck = async (id) => {
    try { const r = await api(`/library/admin/materials/issues/${id}/recheck`, { method: "POST" }); toast(r.healthy ? m.fixed : m.still); if (r.healthy) { loadStats(); load(); } }
    catch { toast(t.error); }
  };
  return (
    <>
      {st && (
        <div className="card adm-mini" style={{ marginBottom: 14 }}>
          <div><b>{st.total.toLocaleString("ru-RU")}</b><span className="muted small">{m.total}</span></div>
          <div><b style={{ color: "var(--green, #16a34a)" }}>{st.healthy.toLocaleString("ru-RU")}</b><span className="muted small">{m.healthy}</span></div>
          <div><b style={{ color: "var(--red, #dc2626)" }}>{st.broken.toLocaleString("ru-RU")}</b><span className="muted small">{m.broken}</span></div>
          <div><b className="small">{fmtDT(st.last_scan, lang)}</b><span className="muted small">{m.lastScan}</span></div>
          <div style={{ marginLeft: "auto", alignSelf: "center" }}><button className="btn ghost sm" onClick={rescan} disabled={busy}>{busy ? "…" : m.rescan}</button></div>
        </div>
      )}
      <div className="adm-bar">
        <Chips value={issue} onChange={(v) => { setIssue(v); setSkip(0); }} options={[["", t.all], ...Object.entries(m.issue).map(([k, l]) => [k, `${l}${st?.by_issue?.[k] ? ` · ${st.by_issue[k]}` : ""}`])]} />
        <label className="lib-search adm-search"><Icon n="search" s={18} />
          <input value={q} onChange={(e) => { setQ(e.target.value); setSkip(0); }} placeholder={t.ul.kmzh.search} aria-label={t.ul.kmzh.search} /></label>
      </div>
      {rows === null ? <Loading /> : rows === false ? <p className="muted">{t.error}</p> : !rows.items.length ? (
        <div className="card empty"><p className="muted">{m.empty}</p></div>
      ) : (
        <>
          <div className="card x-scroll">
            <table className="tbl adm-tbl">
              <thead><tr><th>ID</th><th>{t.ul.adm.tp.name}</th><th /><th /></tr></thead>
              <tbody>{rows.items.map((x) => (
                <tr key={x.card_id}>
                  <td className="muted small">{x.card_id}</td>
                  <td>{x.name}{x.detail && <div className="muted small adm-path">{x.detail}</div>}</td>
                  <td><span className={`badge ${x.issue === "no_content" ? "gray" : "red"}`}>{m.issue[x.issue] || x.issue}</span></td>
                  <td className="adm-act">
                    <a className="btn ghost sm" href={`#/material/${x.card_id}`}>{m.open}</a>
                    <button className="btn ghost sm" onClick={() => recheck(x.card_id)}>{m.recheck}</button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="row between" style={{ marginTop: 12 }}>
            <span className="muted small">{skip + 1}–{skip + rows.items.length} / {rows.total}</span>
            <span className="row" style={{ gap: 6 }}>
              <button className="btn ghost sm" disabled={!skip} onClick={() => setSkip(Math.max(0, skip - 25))}>‹</button>
              <button className="btn ghost sm" disabled={skip + 25 >= rows.total} onClick={() => setSkip(skip + 25)}>›</button>
            </span>
          </div>
        </>
      )}
    </>
  );
}

function Templates() {
  const { t, toast } = useApp();
  const p = t.ul.adm.tp;
  const [rows, setRows] = useState(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const repl = useRef(null);
  const target = useRef(null);
  const load = () => api("/library/present/admin/templates").then(setRows).catch(() => setRows(false));
  useEffect(() => { load(); }, []);
  // превью рисуется в фоне — пока у кого-то его нет, обновляем список
  useEffect(() => {
    if (!rows || !rows.some((x) => !x.preview)) return undefined;
    const id = setTimeout(load, 5000);
    return () => clearTimeout(id);
  }, [rows]);
  const errMsg = (ex) => p.err[ex.code] || t.error;
  const create = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await sendForm("/library/present/admin/templates", { name: f.get("name"), subject: f.get("subject"), description: f.get("description"), file: f.get("file") });
      setAdding(false); load();
    } catch (ex) { toast(errMsg(ex)); } finally { setBusy(false); }
  };
  const patch = async (id, body) => { try { await api(`/library/present/admin/templates/${id}`, { method: "PATCH", body }); load(); } catch { toast(t.error); } };
  const del = async (id) => {
    if (!window.confirm(p.delAsk)) return;
    try { await api(`/library/present/admin/templates/${id}`, { method: "DELETE" }); load(); } catch { toast(t.error); }
  };
  const replace = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !target.current) return;
    try { await sendForm(`/library/present/admin/templates/${target.current}/file`, { file: f }); load(); } catch (ex) { toast(errMsg(ex)); }
  };
  return (
    <>
      <div className="adm-bar"><span /><button className="btn" onClick={() => setAdding(true)}><Icon n="plus" s={16} /> {p.add}</button></div>
      {adding && (
        <form className="card stack" onSubmit={create} style={{ marginBottom: 14 }}>
          <div className="grid g-2">
            <label className="field">{p.name}<input name="name" required maxLength={150} /></label>
            <label className="field">{p.subject}<input name="subject" maxLength={100} /></label>
          </div>
          <label className="field">{p.desc}<textarea name="description" rows={2} maxLength={2000} /></label>
          <label className="field">{p.file}<input name="file" type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" required /></label>
          <div className="row"><button className="btn" disabled={busy}>{busy ? "…" : p.save}</button>
            <button type="button" className="btn ghost" onClick={() => setAdding(false)}>{t.ul.kmzh.form.cancel}</button></div>
        </form>
      )}
      <input ref={repl} type="file" hidden accept=".pptx" onChange={replace} />
      {rows === null ? <Loading /> : rows === false ? <p className="muted">{t.error}</p> : (
        <div className="pres-grid">
          {rows.map((x) => (
            <div key={x.id} className={`card adm-tpl ${x.is_active ? "" : "off"}`}>
              <div className="adm-tpl-img">{x.preview ? <img src={x.preview} alt="" loading="lazy" /> : <span className="muted small">{p.noPreview}</span>}</div>
              <b>{x.name}</b>
              <div className="muted small">{[x.subject, p.layouts(x.layout_count)].filter(Boolean).join(" · ")}</div>
              <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                <label className="row small" style={{ gap: 6 }}>
                  <input type="checkbox" checked={x.is_active} onChange={() => patch(x.id, { is_active: !x.is_active })} /> {x.is_active ? p.active : p.off}
                </label>
                <button className="btn ghost sm" onClick={() => { target.current = x.id; repl.current.click(); }}>{p.replace}</button>
                <button className="btn ghost sm" onClick={() => del(x.id)} aria-label={p.del} title={p.del}><Icon n="trash" s={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// Обзвон базы (дозвонщик как в Close/HubSpot): «Следующий звонок» → позвонить → итог → сразу следующий.
function CallCard({ lead, onDone, onSkip, onBought }) {
  const { t, lang, toast } = useApp();
  const s = t.ul.adm.cr;
  const [note, setNote] = useState("");
  const [cb, setCb] = useState(false);
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const [waSent, setWaSent] = useState(false);
  useEffect(() => { setNote(""); setCb(false); setWhen(""); setWaSent(false); }, [lead.user.id]);
  const send = async (outcome, callbackAt) => {
    setBusy(true);
    try {
      await api(`/library/admin/crm/lead/${lead.user.id}/call`, { method: "POST",
        body: { outcome, note: note.trim() || null, callback_at: callbackAt ? callbackAt.toISOString() : null } });
      toast(s.saved);
      if (outcome === "bought") onBought(lead.user.id); else onDone();
    } catch { toast(t.error); } finally { setBusy(false); }
  };
  const quick = [[s.in1h, new Date(Date.now() + 3600e3)], [s.eve, at(18)], [s.tmr, at(10, 0, 1)], [s.in3d, at(10, 0, 3)]]
    .filter(([, d]) => d > new Date());
  const u = lead.user;
  return (
    <div className="card cr-card">
      <div className="cr-who">
        <div>
          <span className={`badge ${lead.status === "new" ? "" : "orange"}`}>{s.st[lead.status] || lead.status}</span>
          <h2>{u.name}</h2>
          <div className="muted small">{u.iin ? `ЖСН ${u.iin} · ` : ""}{lead.calls ? s.calls(lead.calls) : s.firstCall}</div>
          {u.created_at && <div className="muted small cr-reg"><Icon n="user" s={13} /> {s.reg(fmtDate(u.created_at, lang), s.ago(daysAgo(u.created_at)))}</div>}
        </div>
        <a className="cr-phone" href={tel(u.phone)}>{fmtPhone(u.phone)}</a>
      </div>
      <div className="cr-dial">
        <a className="btn cr-call" href={tel(u.phone)}><Icon n="phone" s={18} /> {s.call}</a>
        <a className="btn wa-btn" href={waMsg(u.phone, u.name, "kk")} target="_blank" rel="noopener" onClick={() => setWaSent(true)}>
          <Icon n="wa" s={17} /> {s.waKk}</a>
        <a className="btn ghost wa-btn-o" href={waMsg(u.phone, u.name, "ru")} target="_blank" rel="noopener" onClick={() => setWaSent(true)}>
          <Icon n="wa" s={17} /> {s.waRu}</a>
        <button className="btn ghost" onClick={onSkip} disabled={busy}>{s.skip}</button>
      </div>
      <p className="cr-script">{s.script}</p>
      {lead.note && <p className="cr-last"><Icon n="clock" s={14} /> {lead.note}</p>}
      <textarea className="cr-note" rows={2} placeholder={s.note} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      <div className="cr-res"><span className="muted small">{s.result}</span>
        <div className="cr-outs">
          <button className="btn ghost" disabled={busy} onClick={() => send("no_answer")}>{s.o.no_answer}</button>
          <button className={`btn ghost ${cb ? "on" : ""}`} disabled={busy} onClick={() => setCb((x) => !x)}><Icon n="clock" s={15} /> {s.o.callback}</button>
          <button className="btn ghost" disabled={busy} onClick={() => send("thinking")}>{s.o.thinking}</button>
          <button className={`btn ${waSent ? "wa-btn" : "ghost"}`} disabled={busy} onClick={() => send("wa")}><Icon n="wa" s={15} /> {s.o.wa}</button>
          <button className="btn cr-buy" disabled={busy} onClick={() => send("bought")}><Icon n="star" s={15} /> {s.o.bought}</button>
          <button className="btn ghost cr-no" disabled={busy} onClick={() => send("refused")}>{s.o.refused}</button>
          <button className="btn ghost cr-no" disabled={busy} onClick={() => send("wrong")}>{s.o.wrong}</button>
        </div>
      </div>
      {cb && (
        <div className="cr-cb"><span className="muted small">{s.later}</span>
          <div className="cr-outs">{quick.map(([l, d]) => <button key={l} className="btn ghost sm" disabled={busy} onClick={() => send("callback", d)}>{l}</button>)}</div>
          <div className="row" style={{ gap: 8 }}>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label={s.pick} />
            <button className="btn sm" disabled={busy || !when} onClick={() => send("callback", new Date(when))}>{s.setCb}</button>
          </div>
        </div>
      )}
      {!!lead.log.length && (
        <div className="cr-log">{lead.log.map((c, i) => (
          <div key={i}><span className="badge gray">{s.st[c.outcome] || c.outcome}</span>
            <span className="muted small">{fmtDT(c.at, lang)} {c.by ? s.by(c.by) : ""}</span>{c.note ? <span> — {c.note}</span> : null}</div>
        ))}</div>
      )}
    </div>
  );
}

function Calls() {
  const { t, lang, toast } = useApp();
  const s = t.ul.adm.cr;
  const [st, setSt] = useState(null);
  const [lead, setLead] = useState(null);
  const [empty, setEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState("due");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [rows, setRows] = useState(null);
  const [panel, setPanel] = useState(null);
  const loadStats = () => api("/library/admin/crm/stats").then(setSt).catch(() => {});
  const loadList = () => {
    const qs = new URLSearchParams({ state: list, ...(dq.trim() ? { q: dq.trim() } : {}) });
    return api(`/library/admin/crm/leads?${qs}`).then(setRows).catch(() => setRows(false));
  };
  useEffect(() => { loadStats(); }, []);
  useEffect(() => { setRows(null); loadList(); }, [list, dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = async () => {
    setBusy(true); setEmpty(false);
    try { setLead(await api("/library/admin/crm/next", { method: "POST" })); }
    catch (e) { if (e.status === 404) { setLead(null); setEmpty(true); } else toast(t.error); }
    finally { setBusy(false); }
  };
  const refresh = () => { loadStats(); loadList(); };
  const done = () => { refresh(); next(); };
  const skip = async () => {
    await api(`/library/admin/crm/lead/${lead.user.id}/release`, { method: "POST" }).catch(() => {});
    done();
  };
  const openLead = (id) => api(`/library/admin/crm/lead/${id}`).then(setLead).then(() => window.scrollTo({ top: 0, behavior: "smooth" })).catch(() => toast(t.error));
  const kpis = st ? [["user", "", st.new, s.k.new], ["clock", "orange", st.due, s.k.due, "due"], ["spark", "purple", st.thinking, s.k.thinking, "thinking"],
    ["star", "green", st.bought_today, s.k.bought, "bought"], ["phone", "", st.calls_today, s.k.all, null, `${s.k.mine}: ${st.my_calls_today}`]] : [];
  return (
    <>
      <div className="adm-kpis cr-kpis">
        {kpis.map(([icon, c, v, l, to, sub]) => (
          <button key={l} className={`card adm-kpi2 ${to && to === list ? "on" : ""}`} onClick={() => to && setList(to)} disabled={!to}>
            <Box icon={icon} c={c} size={36} />
            <div className="adm-kpi-v">{Number(v).toLocaleString("ru-RU")}</div>
            <div className="adm-kpi-l">{l}</div>
            {sub && <div className="muted small">{sub}</div>}
          </button>
        ))}
      </div>
      {lead ? <CallCard lead={lead} onDone={done} onSkip={skip} onBought={(id) => { refresh(); setPanel(id); }} />
        : (
          <div className="card cr-start">
            {empty && <p className="muted">{s.empty}</p>}
            <button className="btn cr-go" onClick={next} disabled={busy}><Icon n="phone" s={18} /> {s.start}</button>
          </div>
        )}
      <div className="adm-bar" style={{ marginTop: 20 }}>
        <Chips value={list} onChange={setList} options={Object.entries(s.lists)} />
        <label className="lib-search adm-search"><Icon n="search" s={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={s.search} aria-label={s.search} /></label>
      </div>
      {rows === null ? <Loading /> : rows === false ? <p className="muted">{t.error}</p> : !rows.items.length ? (
        <div className="card empty"><p className="muted">{s.none}</p></div>
      ) : (
        <div className="card x-scroll">
          <table className="tbl adm-tbl">
            <tbody>{rows.items.map((x) => (
              <tr key={x.user.id}>
                <td>{x.user.name}<div className="muted small"><a href={tel(x.user.phone)}>{fmtPhone(x.user.phone)}</a>
                  {x.user.created_at ? ` · ${s.reg(fmtDate(x.user.created_at, lang), s.ago(daysAgo(x.user.created_at)))}` : ""}</div></td>
                <td className="small">{x.next_call_at ? <b>{s.at(fmtDT(x.next_call_at, lang))}</b> : <span className="badge gray">{s.st[x.status]}</span>}
                  {x.note ? <div className="muted">{x.note}</div> : null}</td>
                <td className="small muted">{s.calls(x.calls)} {x.manager ? s.by(x.manager) : ""}</td>
                <td className="adm-act">
                  <button className="btn ghost sm" onClick={() => openLead(x.user.id)}><Icon n="phone" s={14} /> {s.call}</button>
                  <a className="btn ghost sm wa-btn-o" href={waMsg(x.user.phone, x.user.name, lang)} target="_blank" rel="noopener" aria-label="WhatsApp"><Icon n="wa" s={14} /></a>
                  <button className="btn ghost sm" onClick={() => setPanel(x.user.id)}>{t.ul.adm.cl.open}</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {panel && <ClientPanel id={panel} onClose={() => { setPanel(null); if (lead && lead.user.id === panel) done(); }} onChanged={refresh} />}
    </>
  );
}

// ---------- ИИ: кто сколько потратил и что сгенерировал (как «Usage report» в Canva / «Usage by member» в Fabric)
const num = (v) => Number(v || 0).toLocaleString("ru-RU");
const PERIODS = [7, 30, 90, 0];

function MaterialPanel({ id, onBack, onClose, onAuthor }) {
  const { t, lang } = useApp();
  const s = t.ul.adm.ai;
  const [m, setM] = useState(null);
  useEffect(() => { setM(null); api(`/library/admin/ai/materials/${id}`).then(setM).catch(() => setM(false)); }, [id]);
  return (
    <>
      <div className="drawer-bg" onClick={onClose} />
      <aside className="drawer crm" style={{ width: "min(860px, 100vw)" }} role="dialog" aria-label={m?.title || ""}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          {onBack ? <button className="btn ghost sm" onClick={onBack}><Icon n="left" s={15} /> {s.back}</button> : <span />}
          <button className="btn ghost sm" onClick={onClose} aria-label="×"><Icon n="x" s={16} /></button>
        </div>
        {m === null ? <Loading /> : m === false ? <p className="muted">{t.error}</p> : (
          <>
            <div className="crm-head">
              <span className="badge">{t.ul.ai.kinds?.[m.kind] || m.kind}</span>
              <h2 style={{ marginTop: 6 }}>{m.content?.title || m.title}</h2>
              <div className="muted small">{[m.subject, m.grade, m.topic].filter(Boolean).join(" · ")}</div>
              <div className="muted small" style={{ marginTop: 4 }}>
                {s.author}: {onAuthor ? <button className="link-btn" onClick={() => onAuthor(m.author.id)}>{m.author.name || "—"}</button> : <b>{m.author.name || "—"}</b>}
                {" · "}{fmtDT(m.created_at, lang)}{m.model ? ` · ${m.model}` : ""}</div>
            </div>
            <MaterialBody m={m} />
          </>
        )}
      </aside>
    </>
  );
}

function MaterialsTable({ items, onOpen, showAuthor }) {
  const { t, lang } = useApp();
  const s = t.ul.adm.ai;
  return (
    <div className="card x-scroll">
      <table className="tbl adm-tbl">
        <thead><tr><th>{s.material}</th><th>{s.kind}</th>{showAuthor && <th>{s.author}</th>}<th className="ctr">{s.rating}</th><th>{s.date}</th></tr></thead>
        <tbody>{items.map((m) => (
          <tr key={m.id} className="adm-row" onClick={() => onOpen(m.id)}>
            <td><b className="adm-name">{m.title}</b><div className="muted small">{[t.ul.subj[m.subject] || m.subject, m.grade].filter(Boolean).join(" · ")}</div></td>
            <td><span className="badge">{t.ul.ai.kinds?.[m.kind] || m.kind}</span></td>
            {showAuthor && <td>{m.author.name}</td>}
            <td className={`ctr tnum ${m.rating && m.rating <= 3 ? "bad" : ""}`}>{m.rating ? `${m.rating}★` : <span className="muted">—</span>}</td>
            <td className="muted small tnum">{fmtDT(m.created_at, lang)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function TeacherAi({ id, days, onClose, onMaterial }) {
  const { t } = useApp();
  const s = t.ul.adm.ai;
  const [u, setU] = useState(null);
  const [mats, setMats] = useState(null);
  const [limit, setLimit] = useState(30);
  useEffect(() => { setU(null); api(`/library/admin/ai/usage/${id}?days=${days}`).then(setU).catch(() => setU(false)); }, [id, days]);
  useEffect(() => { api(`/library/admin/ai/materials?user_id=${id}&limit=${limit}`).then(setMats).catch(() => setMats(false)); }, [id, limit]);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const tot = (u?.by_feature || []).reduce((a, f) => ({ calls: a.calls + f.calls, tin: a.tin + f.input_tokens, tout: a.tout + f.output_tokens }), { calls: 0, tin: 0, tout: 0 });
  return (
    <>
      <div className="drawer-bg" onClick={onClose} />
      <aside className="drawer crm" style={{ width: "min(720px, 100vw)" }} role="dialog" aria-label={u?.user?.name || ""}>
        <button className="btn ghost sm crm-x" onClick={onClose} aria-label="×"><Icon n="x" s={16} /></button>
        {u === null ? <Loading /> : u === false ? <p className="muted">{t.error}</p> : (
          <>
            <div className="crm-head">
              <h2>{u.user.name}</h2>
              <div className="muted small">{[u.user.iin && `ЖСН ${u.user.iin}`, u.user.phone && fmtPhone(u.user.phone)].filter(Boolean).join(" · ")}</div>
            </div>
            <div className="crm-stats">
              <div><span className="muted small">{s.calls}</span><b>{num(tot.calls)}</b></div>
              <div><span className="muted small">{s.tin}</span><b>{num(tot.tin)}</b></div>
              <div><span className="muted small">{s.tout}</span><b>{num(tot.tout)}</b></div>
            </div>
            <section className="crm-sec">
              <h3>{s.byFeature} · {s.periods[days]}</h3>
              {!u.by_feature.length ? <p className="muted small">{s.none}</p> : (
                <table className="tbl adm-tbl">
                  <thead><tr><th>{s.feature}</th><th className="num">{s.calls}</th><th className="num">{s.tin}</th><th className="num">{s.tout}</th></tr></thead>
                  <tbody>{u.by_feature.map((f) => (
                    <tr key={`${f.feature}-${f.model}`}>
                      <td>{s.features[f.feature] || t.ul.ai.kinds?.[f.feature] || f.feature}<div className="muted small">{f.model}{f.failed ? ` · ${s.failed(f.failed)}` : ""}</div></td>
                      <td className="num tnum">{num(f.calls)}</td><td className="num tnum">{num(f.input_tokens)}</td><td className="num tnum">{num(f.output_tokens)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </section>
            <section className="crm-sec">
              <h3>{s.generated}{mats ? ` · ${mats.total}` : ""}</h3>
              {mats === null ? <Loading /> : mats === false ? <p className="muted small">{t.error}</p> : !mats.items.length
                ? <p className="muted small">{s.noMats}</p> : <MaterialsTable items={mats.items} onOpen={onMaterial} />}
              {mats && mats.total > mats.items.length && limit < 100 && (
                <button className="btn ghost sm" style={{ alignSelf: "flex-start" }} onClick={() => setLimit(100)}>{t.ul.adm.us.more} ({mats.items.length}/{mats.total})</button>)}
              <p className="muted small">{s.presNote}</p>
            </section>
          </>
        )}
      </aside>
    </>
  );
}

function AiUsage() {
  const { t, lang } = useApp();
  const s = t.ul.adm.ai;
  const [view, setView] = useState("teachers");
  const [days, setDays] = useState(30);
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [limit, setLimit] = useState(50);
  const [d, setD] = useState(null);
  const [teacher, setTeacher] = useState(null);
  const [mat, setMat] = useState(null);  // { id, from: teacherId | null }
  useEffect(() => {
    setD(null);
    const qs = new URLSearchParams({ limit, ...(dq.trim() ? { q: dq.trim() } : {}) });
    const url = view === "teachers" ? `/library/admin/ai/usage?days=${days}&${qs}` : `/library/admin/ai/materials?${qs}`;
    api(url).then(setD).catch(() => setD(false));
  }, [view, days, dq, limit]);
  const sum = d?.summary;
  return (
    <>
      <div className="adm-bar">
        <Chips value={view} onChange={(v) => { setView(v); setLimit(50); }} options={[["teachers", s.teachers], ["materials", s.allMats]]} />
        {view === "teachers" && <Chips value={String(days)} onChange={(v) => setDays(Number(v))} options={PERIODS.map((p) => [String(p), s.periods[p]])} />}
        <label className="lib-search adm-search"><Icon n="search" s={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={view === "teachers" ? t.ul.adm.us.search : s.searchMats} aria-label={s.search} /></label>
      </div>
      {sum && (
        <div className="card adm-stats" style={{ marginBottom: 14 }}>
          {[[s.calls, num(sum.calls)], [s.users, num(sum.users)], [s.tin, num(sum.input_tokens)], [s.tout, num(sum.output_tokens)], [s.mats, num(sum.materials)],
            [s.avg(sum.rated), sum.avg_rating ? `${sum.avg_rating.toFixed(1)}★` : "—"]].map(([l, v]) => (
            <div key={l}><b>{v}</b><span>{l}</span></div>))}
        </div>
      )}
      {sum && sum.rated > 0 && (
        <div className="card stack" style={{ marginBottom: 14, gap: 8 }}>
          <b>{s.quality}</b>
          <div className="crm-tags">{sum.by_kind.map((k) => <span key={k.kind}>{t.ul.ai.kinds?.[k.kind] || k.kind} · {k.avg.toFixed(1)}★ · {k.count}</span>)}</div>
          {sum.issues.length > 0 && <><span className="muted small">{s.issuesTop}</span>
            <div className="crm-tags">{sum.issues.map(([k, n]) => <span key={k}>{t.ul.ai.rate.issues[k] || k} · {n}</span>)}</div></>}
        </div>
      )}
      {d === null ? <Loading /> : d === false ? <p className="muted">{t.error}</p> : !d.items.length ? (
        <div className="card empty"><p className="muted">{s.none}</p></div>
      ) : view === "teachers" ? (
        <div className="card x-scroll">
          <table className="tbl adm-tbl">
            <thead><tr><th>{t.ul.adm.pay.who}</th><th className="num">{s.calls}</th><th className="num">{s.tokens}</th>
              <th className="num">{s.credits}</th><th className="num">{s.mats}</th><th>{s.last}</th></tr></thead>
            <tbody>{d.items.map((x) => (
              <tr key={x.user.id} className="adm-row" onClick={() => setTeacher(x.user.id)}>
                <td><b className="adm-name">{x.user.name}</b>{x.user.phone && <div className="muted small tnum">{fmtPhone(x.user.phone)}</div>}</td>
                <td className="num tnum">{num(x.calls)}{x.failed ? <div className="muted small">{s.failed(x.failed)}</div> : null}</td>
                <td className="num tnum"><b>{num(x.tokens)}</b><div className="muted small">{num(x.input_tokens)} / {num(x.output_tokens)}</div></td>
                <td className="num tnum">{num(x.credits)}</td>
                <td className="num tnum">{num(x.materials)}</td>
                <td className="muted small tnum">{fmtDT(x.last_at, lang)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <MaterialsTable items={d.items} onOpen={(id) => setMat({ id, from: null })} showAuthor />}
      {d && d.total > d.items.length && (
        <button className="btn ghost" style={{ marginTop: 12 }} onClick={() => setLimit((l) => Math.min(l + 50, view === "teachers" ? 200 : 100))}
          disabled={limit >= (view === "teachers" ? 200 : 100)}>{t.ul.adm.us.more} ({d.items.length}/{d.total})</button>
      )}
      {view === "teachers" && <p className="muted small" style={{ marginTop: 10 }}>{s.hint}</p>}
      {teacher && !mat && <TeacherAi id={teacher} days={days} onClose={() => setTeacher(null)} onMaterial={(id) => setMat({ id, from: teacher })} />}
      {mat && <MaterialPanel id={mat.id} onClose={() => { setMat(null); setTeacher(null); }}
        onBack={mat.from ? () => setMat(null) : null}
        onAuthor={mat.from ? null : (uid) => { setMat(null); setTeacher(uid); }} />}
    </>
  );
}

// ---------- модерация: учителя предлагают свои ИИ-материалы в общий каталог
const slugOf = (name) => {
  const v = String(name || "").trim().toLowerCase();
  return Object.keys(SUBJ.ru).find((k) => k === v || SUBJ.ru[k]?.toLowerCase() === v || SUBJ.kk[k]?.toLowerCase() === v) || "";
};

function PubPanel({ id, onClose, onDone }) {
  const { t, lang, toast } = useApp();
  const s = t.ul.adm.pb;
  const [p, setP] = useState(null);
  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setP(null);
    api(`/library/admin/publications/${id}`).then((x) => {
      setP(x); setSubject(slugOf(x.subject)); setGrade((String(x.grade || "").match(/\d+/) || [""])[0]); setReason(x.reason || "");
    }).catch(() => setP(false));
  }, [id]);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const act = async (what) => {
    if (what === "reject" && p.status === "approved" && !window.confirm(s.unpublishAsk)) return;
    setBusy(true);
    try {
      const body = what === "approve" ? { subject: subject || null, grade: grade === "" ? null : Number(grade) } : { reason: reason.trim() || null };
      await api(`/library/admin/publications/${id}/${what}`, { method: "POST", body });
      toast(what === "approve" ? s.approved : s.rejected); onDone();
    } catch { toast(t.error); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="drawer-bg" onClick={onClose} />
      <aside className="drawer crm" style={{ width: "min(860px, 100vw)" }} role="dialog" aria-label={p?.title || ""}>
        <button className="btn ghost sm crm-x" onClick={onClose} aria-label="×"><Icon n="x" s={16} /></button>
        {p === null ? <Loading /> : p === false ? <p className="muted">{t.error}</p> : (
          <>
            <div className="crm-head">
              <span className="badge">{t.ul.ai.kinds?.[p.kind] || p.kind}</span>
              <h2 style={{ marginTop: 6 }}>{p.content?.title || p.title}</h2>
              <div className="muted small">{t.ul.adm.ai.author}: <b>{p.author.name}</b> · {fmtDT(p.created_at, lang)}</div>
            </div>
            {p.status !== "rejected" && (
              <div className="card stack" style={{ gap: 10 }}>
                {p.status === "pending" && (
                  <div className="grid g-2">
                    <label className="field">{s.subject}
                      <select value={subject} onChange={(e) => setSubject(e.target.value)}>
                        <option value="">—</option>
                        {Object.entries(t.ul.subj).filter(([k]) => k !== "all").map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                      </select></label>
                    <label className="field">{s.grade}
                      <select value={grade} onChange={(e) => setGrade(e.target.value)}>
                        <option value="">—</option>
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((g) => <option key={g} value={g}>{g || s.preschool}</option>)}
                      </select></label>
                  </div>
                )}
                <label className="field">{s.reason}<input maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={s.reasonPh} /></label>
                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  {p.status === "pending" && <button className="btn" disabled={busy} onClick={() => act("approve")}><Icon n="check" s={16} /> {s.approve}</button>}
                  <button className="btn ghost" disabled={busy} onClick={() => act("reject")}>{p.status === "approved" ? s.unpublish : s.reject}</button>
                  {p.card_id && <a className="btn ghost" href={`#/material/${p.card_id}`}>{s.inCatalog}</a>}
                </div>
              </div>
            )}
            {p.status === "rejected" && p.reason && <p className="muted small">{s.why}: {p.reason}</p>}
            <MaterialBody m={p} />
          </>
        )}
      </aside>
    </>
  );
}

function Pubs() {
  const { t, lang } = useApp();
  const s = t.ul.adm.pb;
  const [state, setState] = useState("pending");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const load = () => api(`/library/admin/publications?${new URLSearchParams({ state, limit: 100, ...(dq.trim() ? { q: dq.trim() } : {}) })}`)
    .then(setD).catch(() => setD(false));
  useEffect(() => { setD(null); load(); }, [state, dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = (k) => (d?.counts?.[k] ? ` · ${d.counts[k]}` : "");
  return (
    <>
      <div className="adm-bar">
        <Chips value={state} onChange={setState} options={["pending", "approved", "rejected"].map((k) => [k, s.st[k] + n(k)])} />
        <label className="lib-search adm-search"><Icon n="search" s={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.ul.adm.ai.searchMats} aria-label={t.ul.adm.ai.search} /></label>
      </div>
      <p className="muted small" style={{ marginTop: 0 }}>{s.hint}</p>
      {d === null ? <Loading /> : d === false ? <p className="muted">{t.error}</p> : !d.items.length ? (
        <div className="card empty"><p className="muted">{s.empty}</p></div>
      ) : (
        <div className="card x-scroll">
          <table className="tbl adm-tbl">
            <thead><tr><th>{t.ul.adm.ai.material}</th><th>{t.ul.adm.ai.kind}</th><th>{t.ul.adm.ai.author}</th><th>{t.ul.adm.ai.date}</th></tr></thead>
            <tbody>{d.items.map((p) => (
              <tr key={p.id} className="adm-row" onClick={() => setOpen(p.id)}>
                <td><b className="adm-name">{p.title}</b><div className="muted small">{[p.subject, p.grade].filter(Boolean).join(" · ")}</div>
                  {p.reason && <div className="muted small">{s.why}: {p.reason}</div>}</td>
                <td><span className="badge">{t.ul.ai.kinds?.[p.kind] || p.kind}</span></td>
                <td>{p.author.name}</td>
                <td className="muted small tnum">{fmtDT(state === "pending" ? p.created_at : p.reviewed_at, lang)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {open && <PubPanel id={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); load(); }} />}
    </>
  );
}

const VIEWS = { calls: Calls, overview: Overview, resets: Resets, users: Users, ai: AiUsage, pubs: Pubs, materials: Materials, templates: Templates };

export default function LibAdmin() {
  const { t, route, user } = useApp();
  const a = t.ul.adm;
  const tab = TABS.includes(route.param) ? route.param : "overview";
  if (user.role !== "admin" && !user.library_admin) return <p className="muted">{a.noAccess}</p>;
  const go = (k) => { window.location.hash = `#/ladmin/${k}`; };
  const View = VIEWS[tab];
  return (
    <div className="adm-page">
      <Crumb items={[[a.title]]} />
      <div className="page-head"><div><h1>{a.title}</h1><p className="subtitle">{a.sub}</p></div></div>
      <nav className="adm-tabs" aria-label={a.title}>
        {TABS.map((k) => <a key={k} href={`#/ladmin/${k}`} className={k === tab ? "on" : ""} aria-current={k === tab ? "page" : undefined}>{a.tabs[k]}</a>)}
      </nav>
      <View go={go} />
    </div>
  );
}
