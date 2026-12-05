// «Подписка и кредиты»: план, баланс (месячные + докупленные), бесплатные открытия, цены, оплата через Kaspi.
// Оплата вручную: создаём платёж с кодом → учитель переводит в Kaspi с кодом в комментарии → «Я оплатил» → модератор подтверждает.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Crumb, Icon, Loading, useApp } from "../ui.jsx";

const OPEN = ["pending", "awaiting_confirmation"];
const dmy = (iso) => (iso ? iso.slice(0, 10).split("-").reverse().join(".") : "");

function PayBox({ p, kaspi, onChange }) {
  const { t, toast } = useApp();
  const b = t.ul.bill;
  const act = async (what) => {
    try { await api(`/library/billing/payments/${p.id}/${what}`, { method: "POST" }); if (what === "claim") toast(b.claimed); onChange(); }
    catch { toast(t.error); }
  };
  const copy = (v) => navigator.clipboard?.writeText(v).then(() => toast(b.copied));
  return (
    <div className="card bill-pay">
      <div className="row between"><b>{b.payTitle}</b><span className="badge orange">{b.status[p.status]}</span></div>
      <div className="muted small">{b.product(p)}</div>
      <ol className="bill-steps">
        <li>{b.payStep1(b.tenge(p.amount))}</li>
        <li>{b.payStep2("")}<button className="bill-code" onClick={() => copy(p.reference)} title={b.copy}>{p.reference} <Icon n="clip" s={14} /></button></li>
        <li>{b.payStep3}</li>
      </ol>
      {(kaspi.recipient || kaspi.phone) && (
        <div className="muted small">{kaspi.recipient && <>{b.recipient}: <b>{kaspi.recipient}</b> </>}{kaspi.phone && <>· {b.phone}: <b>{kaspi.phone}</b></>}</div>
      )}
      <div className="row" style={{ flexWrap: "wrap" }}>
        {kaspi.link && <a className="btn ghost sm" href={kaspi.link} target="_blank" rel="noopener noreferrer">{b.openKaspi}</a>}
        {p.status === "pending" && <button className="btn sm" onClick={() => act("claim")}>{b.claim}</button>}
        <button className="btn ghost sm" onClick={() => act("cancel")}>{b.cancel}</button>
      </div>
    </div>
  );
}

export default function Billing() {
  const { t, toast } = useApp();
  const b = t.ul.bill;
  const [me, setMe] = useState(null);
  const [pays, setPays] = useState([]);
  const [months, setMonths] = useState(1);

  const load = () => {
    api("/library/billing/me").then(setMe).catch(() => setMe(false));
    api("/library/billing/payments").then(setPays).catch(() => {});
  };
  useEffect(load, []);
  if (me === null) return <Loading />;
  if (me === false) return <p className="muted">{t.error}</p>;

  const buy = async (body) => {
    try { await api("/library/billing/payments", { method: "POST", body }); load(); }
    catch (e) { toast(e.code === "subscription_first" ? b.subFirst : t.error); }
  };
  const sub = me.subscription;
  const open = pays.filter((p) => OPEN.includes(p.status));
  const price = me.prices.subscription.find((x) => x.months === months);
  const c = me.credits;

  return (
    <div className="bill-page">
      <Crumb items={[[b.title]]} />
      <h1>{b.title}</h1>
      <p className="subtitle">{b.sub}</p>
      {!me.paywall && <div className="card soft bill-note"><Icon n="info" s={18} /> {b.paywallOff}</div>}

      {open.map((p) => <PayBox key={p.id} p={p} kaspi={me.kaspi} onChange={load} />)}

      <div className="grid g-2 bill-top">
        <div className="card">
          <div className="muted small">{b.plan}</div>
          <div className="bill-plan">{me.unlimited ? b.unlimited : sub.active ? b.pro : b.free}</div>
          <div className="muted small">
            {sub.active ? b.until(dmy(sub.end_date)) : sub.end_date ? b.expired(dmy(sub.end_date)) : null}
          </div>
          <div className="bill-views">
            <span className="muted small">{b.views}</span>
            <b>{me.views.unlimited ? b.viewsAll : b.viewsFree(me.views.used, me.views.limit)}</b>
          </div>
        </div>
        <div className="card">
          <div className="row between"><span className="muted small">{b.credits}</span><Icon n="spark" s={18} /></div>
          <div className="bill-big">{c.total}</div>
          <div className="bill-split">
            <div><span className="muted small">{b.month}</span><b>{c.month}</b></div>
            <div><span className="muted small">{b.extra}</span><b>{c.extra}</b></div>
          </div>
          <div className="muted small">{b.monthNote(me.prices.month_credits)}</div>
        </div>
      </div>

      {!me.unlimited && (
        <div className="grid g-2">
          <div className="card">
            <h3>{sub.active ? b.extend : b.buySub}</h3>
            <div className="tabs bill-months" role="radiogroup">
              {me.prices.subscription.map((x) => (
                <button key={x.months} role="radio" aria-checked={months === x.months} className={months === x.months ? "on" : ""}
                  onClick={() => setMonths(x.months)}>
                  {b.months(x.months)}{x.discount > 0 && <em className="bill-save">{b.save(x.discount)}</em>}
                </button>
              ))}
            </div>
            <div className="bill-price">{b.tenge(price.amount)}</div>
            <div className="muted small">{b.perMonth(Math.round(price.amount / months))} · {b.credits_n(me.prices.month_credits)} / {b.months(1)}</div>
            <button className="btn block" style={{ marginTop: 14 }} onClick={() => buy({ product: "subscription", months })}>
              {sub.active ? b.extend : b.buySub}
            </button>
          </div>
          <div className="card">
            <h3>{b.buyCredits}</h3>
            {!sub.active && <p className="muted small">{b.subFirst}</p>}
            <div className="bill-packs">
              {me.prices.packs.map((p) => (
                <button key={p.product} className="bill-pack" disabled={!sub.active} onClick={() => buy({ product: p.product })}>
                  <b>{b.credits_n(p.credits)}</b><span>{b.tenge(p.amount)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid g-2">
        <div className="card">
          <h3>{b.costs}</h3>
          <table className="bill-costs"><tbody>
            {Object.entries(me.costs).map(([k, v]) => (
              <tr key={k}><td>{b.costNames[k] || k}</td><td>{v} <Icon n="spark" s={14} /></td></tr>
            ))}
          </tbody></table>
        </div>
        <div className="card">
          <h3>{b.payments}</h3>
          {pays.length ? (
            <table className="bill-costs"><tbody>
              {pays.map((p) => (
                <tr key={p.id}><td>{b.product(p)}<div className="muted small">{dmy(p.created_at)} · {p.reference}</div></td>
                  <td>{b.tenge(p.amount)}<div><span className={`badge ${p.status === "paid" ? "green" : OPEN.includes(p.status) ? "orange" : "gray"}`}>{b.status[p.status]}</span></div></td></tr>
              ))}
            </tbody></table>
          ) : <p className="muted">{b.noPayments}</p>}
        </div>
      </div>
    </div>
  );
}

// Счётчик кредитов в шапке (как у Higgsfield/Bloom): число + переход к пополнению. Обновляется после действий в библиотеке.
export function CreditsChip() {
  const { t } = useApp();
  const [c, setC] = useState(null);
  useEffect(() => {
    const load = () => api("/library/billing/me").then((m) => setC(m.unlimited ? null : m.credits.total)).catch(() => {});
    load();
    window.addEventListener("dl:credits", load);
    return () => window.removeEventListener("dl:credits", load);
  }, []);
  if (c == null) return null;
  return (
    <a href="#/billing" className={`credits-chip ${c === 0 ? "zero" : ""}`} title={t.ul.bill.title} aria-label={t.ul.chip(c)}>
      <Icon n="spark" s={16} /><b>{c}</b>
    </a>
  );
}

// Окно «Кредиты закончились / лимит материалов» — на любой 402 из библиотеки.
export function PaywallModal() {
  const { t } = useApp();
  const p = t.ul.pay;
  const [d, setD] = useState(null);
  useEffect(() => {
    const on = (e) => setD(e.detail || {});
    window.addEventListener("dl:paywall", on);
    return () => window.removeEventListener("dl:paywall", on);
  }, []);
  useEffect(() => {
    if (!d) return;
    const onKey = (e) => e.key === "Escape" && setD(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [d]);
  if (!d) return null;
  const views = d.code === "views_limit";
  return (
    <div className="pw-back" onClick={() => setD(null)}>
      <div className="card pw-modal" role="dialog" aria-modal="true" aria-labelledby="pw-t" onClick={(e) => e.stopPropagation()}>
        <div className="icon-box orange"><Icon n={views ? "lock" : "spark"} /></div>
        <h2 id="pw-t">{views ? p.viewsLimit : p.noCredits}</h2>
        <p className="muted">{views ? p.viewsLimitSub(d.limit) : p.noCreditsSub(d.need ?? "?", d.balance ?? 0)}</p>
        <div className="row">
          <a className="btn" href="#/billing" onClick={() => setD(null)}>{p.toBilling}</a>
          <button className="btn ghost" onClick={() => setD(null)}>{p.close}</button>
        </div>
      </div>
    </div>
  );
}
