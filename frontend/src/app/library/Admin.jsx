// Админка DaraUstaz в кабинете (админ платформы и модераторы библиотеки): #/ladmin/<вкладка>.
// Обзор · Оплаты Kaspi (подтвердить/отклонить) · Сбросы пароля по документу · Учителя (подписка, кредиты, модератор)
// · Битые материалы (перепроверка) · Шаблоны презентаций. Вместо прежней CRM /crm.
import { useEffect, useRef, useState } from "react";
import { api, sendForm } from "../api.js";
import { Box, Crumb, Icon, Loading, useApp } from "../ui.jsx";

const TABS = ["overview", "payments", "resets", "users", "materials", "templates"];
const fmtDate = (s, lang) => (s ? new Date(s).toLocaleDateString(lang === "kk" ? "kk-KZ" : "ru-RU") : "—");
const fmtDT = (s, lang) => (s ? new Date(s).toLocaleString(lang === "kk" ? "kk-KZ" : "ru-RU", { dateStyle: "short", timeStyle: "short" }) : "—");
const tenge = (n) => `${Number(n || 0).toLocaleString("ru-RU")} ₸`;
const PAY_COLOR = { paid: "green", awaiting_confirmation: "orange", pending: "gray", rejected: "red", cancelled: "gray" };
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

function Overview({ go }) {
  const { t } = useApp();
  const s = t.ul.adm.st;
  const [d, setD] = useState(null);
  useEffect(() => { api("/library/admin/stats").then(setD).catch(() => setD(false)); }, []);
  if (d === null) return <Loading />;
  if (d === false) return <p className="muted">{t.error}</p>;
  const top = [
    ["star", "orange", d.payments.awaiting, s.awaiting, "payments"],
    ["chart", "green", tenge(d.payments.paid_month_kzt), s.paidMonth, "payments"],
    ["user", "", d.subscriptions.active, s.active, "users"],
    ["clock", "purple", d.subscriptions.expiring_7d, s.expiring, "users"],
  ];
  const rest = [[s.teachers, d.teachers], [s.cards, d.cards], [s.broken, d.broken_cards], [s.kmzh, d.kmzh], [s.tests, d.tests],
    [s.pres, d.presentations], [s.aiCalls, d.ai_calls_30d], [s.aiUsers, d.ai_users_30d], [s.credits, d.credits_spent_month]];
  return (
    <>
      <div className="grid g-4" style={{ marginBottom: 16 }}>
        {top.map(([icon, c, v, l, tab]) => (
          <button key={l} className="card row adm-kpi" onClick={() => go(tab)}>
            <Box icon={icon} c={c} /><div><div className="adm-kpi-v">{v}</div><div className="muted small">{l}</div></div>
          </button>
        ))}
      </div>
      <div className="card adm-mini">
        {rest.map(([l, v]) => <div key={l}><b>{Number(v).toLocaleString("ru-RU")}</b><span className="muted small">{l}</span></div>)}
      </div>
    </>
  );
}

function Payments() {
  const { t, lang, toast } = useApp();
  const p = t.ul.adm.pay;
  const [st, setSt] = useState("awaiting_confirmation");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [rows, setRows] = useState(null);
  const load = () => api(`/library/billing/admin/payments?${new URLSearchParams({ ...(st ? { status: st } : {}), ...(dq.trim() ? { q: dq.trim() } : {}) })}`)
    .then(setRows).catch(() => setRows(false));
  useEffect(() => { setRows(null); load(); }, [st, dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (id, kind) => {
    let body;
    if (kind === "reject") {
      const note = window.prompt(p.rejectAsk, "");
      if (note === null) return;
      body = { note: note || null };
    }
    try { await api(`/library/billing/admin/payments/${id}/${kind}`, { method: "POST", body }); toast(t.saved); load(); }
    catch { toast(t.error); }
  };
  const what = (x) => (x.product === "subscription" ? p.sub(x.months) : p.pack(String(x.product).replace(/\D/g, "")));
  return (
    <>
      <div className="adm-bar">
        <Chips value={st} onChange={setSt} options={[["awaiting_confirmation", p.status.awaiting_confirmation], ["pending", p.status.pending],
          ["paid", p.status.paid], ["rejected", p.status.rejected], ["", p.all]]} />
        <label className="lib-search adm-search"><Icon n="search" s={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={p.search} aria-label={p.search} /></label>
      </div>
      {rows === null ? <Loading /> : rows === false ? <p className="muted">{t.error}</p> : !rows.length ? (
        <div className="card empty"><p className="muted">{p.empty}</p></div>
      ) : (
        <div className="card x-scroll">
          <table className="tbl adm-tbl">
            <thead><tr><th>{p.code}</th><th>{p.who}</th><th>{p.what}</th><th>{p.sum}</th><th>{p.date}</th><th /><th /></tr></thead>
            <tbody>{rows.map((x) => (
              <tr key={x.id}>
                <td><code>{x.reference}</code></td>
                <td>{x.user.name}<div className="muted small">{x.user.phone || x.user.email || ""}</div></td>
                <td>{what(x)}{x.note && <div className="muted small">{x.note}</div>}</td>
                <td><b>{tenge(x.amount)}</b></td>
                <td className="small">{fmtDT(x.paid_at || x.created_at, lang)}</td>
                <td><span className={`badge ${PAY_COLOR[x.status] || "gray"}`}>{p.status[x.status] || x.status}</span></td>
                <td className="adm-act">
                  {(x.status === "awaiting_confirmation" || x.status === "pending") && <>
                    <button className="btn sm" onClick={() => act(x.id, "confirm")}>{p.confirm}</button>
                    <button className="btn ghost sm" onClick={() => act(x.id, "reject")}>{p.reject}</button>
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

function Grant({ u, onDone, onClose }) {
  const { t, toast } = useApp();
  const s = t.ul.adm.us;
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const months = Number(f.months || 0), credits = Number(f.credits || 0);
    if (!months && !credits) return;
    setBusy(true);
    try { await api("/library/billing/admin/grant", { method: "POST", body: { user_id: u.id, months, credits, note: f.note || null } }); toast(t.saved); onDone(); }
    catch { toast(t.error); } finally { setBusy(false); }
  };
  return (
    <tr className="adm-grant"><td colSpan={6}>
      <form className="row wrap" onSubmit={submit} style={{ gap: 10, alignItems: "flex-end" }}>
        <b style={{ flexBasis: "100%" }}>{s.grantTitle(u.name)}</b>
        <label className="field">{s.months}<input name="months" type="number" min={0} max={24} defaultValue={0} style={{ width: 90 }} /></label>
        <label className="field">{s.credits}<input name="credits" type="number" min={0} max={100000} defaultValue={0} style={{ width: 110 }} /></label>
        <label className="field grow">{s.note}<input name="note" maxLength={200} /></label>
        <button className="btn sm" disabled={busy}>{s.give}</button>
        <button type="button" className="btn ghost sm" onClick={onClose}>{t.ul.kmzh.form.cancel}</button>
      </form>
    </td></tr>
  );
}

function Users() {
  const { t, lang, toast, user } = useApp();
  const s = t.ul.adm.us;
  const [view, setView] = useState("all");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const [limit, setLimit] = useState(25);
  const load = () => {
    const qs = new URLSearchParams({ limit, ...(dq.trim() ? { q: dq.trim() } : {}) });
    const url = view === "all" || view === "mods" ? `/library/admin/users?${qs}${view === "mods" ? "&moderators=true" : ""}`
      : `/library/admin/subscriptions?state=${view}&${qs}`;
    return api(url).then(setD).catch(() => setD(false));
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
                <td />
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : (
        <div className="card x-scroll">
          <table className="tbl adm-tbl">
            <thead><tr><th>{t.ul.adm.pay.who}</th><th>{t.ul.auth.iin}</th><th>{s.sub}</th><th>{s.credits}</th><th>{s.mod}</th><th /></tr></thead>
            <tbody>{d.items.flatMap((u) => [
              <tr key={u.id}>
                <td>{u.name}<div className="muted small">{u.phone || t.roles?.[u.role] || u.role}</div></td>
                <td className="small"><code>{u.iin || "—"}</code></td>
                <td>{u.subscription_end
                  ? <span className={`badge ${u.subscribed ? "green" : "gray"}`}>{s.until(fmtDate(u.subscription_end, lang))}</span>
                  : <span className="muted small">{s.none}</span>}</td>
                <td><b>{u.credits?.total ?? u.credits ?? 0}</b></td>
                <td><input type="checkbox" checked={!!u.library_admin} disabled={user.role !== "admin" || u.id === user.id}
                  onChange={() => toggleMod(u)} aria-label={s.mod} /></td>
                <td className="adm-act"><button className="btn ghost sm" onClick={() => setOpen(open === u.id ? null : u.id)}><Icon n="star" s={14} /> {s.grant}</button></td>
              </tr>,
              open === u.id && <Grant key={`g${u.id}`} u={u} onClose={() => setOpen(null)} onDone={() => { setOpen(null); load(); }} />,
            ])}</tbody>
          </table>
        </div>
      )}
      {d && d.total > d.items.length && (
        <button className="btn ghost" style={{ marginTop: 12 }} onClick={() => setLimit((l) => Math.min(l + 25, 100))} disabled={limit >= 100}>
          {s.more} ({d.items.length}/{d.total})</button>
      )}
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

const VIEWS = { overview: Overview, payments: Payments, resets: Resets, users: Users, materials: Materials, templates: Templates };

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
